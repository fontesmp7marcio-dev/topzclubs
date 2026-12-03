import { BetItem, Match, MatchItem } from '../src/types';
import { syncBetWithMatches } from '../src/utils/betSync';
import { getBrasiliaTodayStr, addDaysToDateStr } from '../src/utils/dateUtils';
import { normalizeTeamName } from '../src/data/favoriteClubs';
import { getTeamId } from '../src/utils/teamCrests';
import {
  scrapeFotMobMatchById,
  scrapeFotMobMatchesByDate,
  scrapeFotMobTeamFixtures,
} from './fotmobScraper';
import { fetchUserBets, saveUserBet } from './supabase';

let activeSyncPromise: Promise<{
  updatedCount: number;
  settledBets: BetItem[];
  bets: BetItem[];
}> | null = null;

/**
 * Background & On-Demand GREEN / RED / VOID settlement synchronizer.
 * Evaluates all pending bets and unfinished-leg bets in `user_bets`
 * against official FotMob daily feeds AND direct FotMob matchDetails API,
 * and persists status/score updates to Supabase.
 */
export async function syncPendingBetsInBackground(options?: {
  forceRefresh?: boolean;
}): Promise<{
  updatedCount: number;
  settledBets: BetItem[];
  bets: BetItem[];
}> {
  if (activeSyncPromise && !options?.forceRefresh) {
    return activeSyncPromise;
  }

  const runPromise = (async () => {
    const allBets = await fetchUserBets();
    if (!allBets || allBets.length === 0) {
      return { updatedCount: 0, settledBets: [], bets: allBets || [] };
    }

    const todayStr = getBrasiliaTodayStr();
    const maxSyncDate = addDaysToDateStr(todayStr, 1);

    // Collect bets that are pending, have pending legs, or have settled legs whose matchStatus is incomplete
    const betsToCheck = allBets.filter(
      (b) =>
        b.status === 'Pendente' ||
        (Array.isArray(b.legs) &&
          b.legs.some(
            (l) =>
              l.status === 'pending' ||
              (l.status !== 'void' &&
                l.matchStatus !== 'finished' &&
                l.matchStatus !== 'cancelled')
          ))
    );

    if (betsToCheck.length === 0) {
      return { updatedCount: 0, settledBets: [], bets: allBets };
    }

    const datesToFetch = new Set<string>();
    for (const bet of betsToCheck) {
      if (bet.date && bet.date <= maxSyncDate) {
        datesToFetch.add(bet.date);
      }
      if (Array.isArray(bet.legs)) {
        for (const leg of bet.legs) {
          const d = leg.date || bet.date;
          if (d && d <= maxSyncDate) {
            datesToFetch.add(d);
          }
        }
      }
    }

    if (datesToFetch.size === 0) {
      datesToFetch.add(todayStr);
    }

    const allMatchesPool: Match[] = [];
    await Promise.all(
      Array.from(datesToFetch).map(async (d) => {
        try {
          const dayMatches = await scrapeFotMobMatchesByDate(d, Boolean(options?.forceRefresh));
          if (Array.isArray(dayMatches)) {
            allMatchesPool.push(...dayMatches);
          }
        } catch {
          // Ignore transient date scrape failures
        }
      })
    );

    const terminalById = new Map<string, any>();
    for (const m of allMatchesPool) {
      if (m && m.id && (m.status === 'finished' || m.status === 'cancelled')) {
        terminalById.set(String(m.id), m);
      }
    }

    // Collect ALL pending/unfinished leg matchIds
    const matchIdsToQuery = new Map<string, { origDate: string; leg: any }>();
    const legsNeedingTeamFallback: Array<{
      team1?: string;
      team2?: string;
      team1Id?: number;
      team2Id?: number;
    }> = [];

    for (const bet of betsToCheck) {
      if (!Array.isArray(bet.legs)) continue;
      for (const leg of bet.legs) {
        const legDate = leg.date || bet.date || '';

        const mId = leg.matchId
          ? String(leg.matchId).trim()
          : leg.id
          ? String(leg.id).trim()
          : '';
        const needsDetailLookup =
          leg.status === 'pending' ||
          (leg.status !== 'void' &&
            leg.matchStatus !== 'finished' &&
            leg.matchStatus !== 'cancelled');

        if (!needsDetailLookup) continue;

        if (/^\d+$/.test(mId)) {
          if (!terminalById.has(mId) && !matchIdsToQuery.has(mId)) {
            matchIdsToQuery.set(mId, { origDate: legDate, leg });
          }
        } else {
          legsNeedingTeamFallback.push(leg);
        }
      }
    }

    // Query FotMob /api/data/matchDetails?matchId=... directly for authoritative status & score
    const detailMatches: Match[] = [];
    const missingDetailTeams: Array<{ id: number; name: string }> = [];
    const matchIdEntries = Array.from(matchIdsToQuery.entries());
    const batchSize = 8;

    for (let i = 0; i < matchIdEntries.length; i += batchSize) {
      const batch = matchIdEntries.slice(i, i + batchSize);
      await Promise.all(
        batch.map(async ([mId, { origDate, leg }]) => {
          const detail = await scrapeFotMobMatchById(mId, Boolean(options?.forceRefresh));
          if (detail) {
            if (
              detail.status === 'scheduled' &&
              origDate &&
              origDate <= todayStr &&
              detail.date &&
              detail.date > addDaysToDateStr(origDate, 3)
            ) {
              detailMatches.push({
                ...detail,
                status: 'postponed',
                isVoided: true,
              });
            } else {
              detailMatches.push(detail);
            }
          } else {
            legsNeedingTeamFallback.push(leg);
          }
        })
      );
    }

    if (detailMatches.length > 0) {
      allMatchesPool.push(...detailMatches);
    }

    // Fallback: query team fixtures for any leg without numeric ID or missing matchDetails
    const teamRawMatchesPool: Record<string | number, MatchItem[]> = {};
    for (const leg of legsNeedingTeamFallback) {
      const tId =
        leg.team1Id ||
        (leg.team1 ? getTeamId(leg.team1) : 0) ||
        leg.team2Id ||
        (leg.team2 ? getTeamId(leg.team2) : 0) ||
        0;
      const tName = leg.team1 || leg.team2 || '';
      if (tId > 0 && !missingDetailTeams.some((t) => t.id === tId)) {
        missingDetailTeams.push({ id: tId, name: tName });
      }
    }

    if (missingDetailTeams.length > 0) {
      await Promise.all(
        missingDetailTeams.map(async (t) => {
          try {
            const data = await scrapeFotMobTeamFixtures(
              t.id,
              'team',
              Boolean(options?.forceRefresh),
              t.name
            );
            if (data && Array.isArray(data.pastMatches) && data.pastMatches.length > 0) {
              teamRawMatchesPool[t.id] = data.pastMatches;
              teamRawMatchesPool[String(t.id)] = data.pastMatches;
              if (t.name) {
                teamRawMatchesPool[normalizeTeamName(t.name)] = data.pastMatches;
              }
            }
          } catch {
            // Ignore team fallback failure
          }
        })
      );
    }

    let updatedCount = 0;
    const settledBets: BetItem[] = [];
    const updatedBetMap = new Map<string, BetItem>();

    for (const bet of betsToCheck) {
      const { updatedBet, changed } = syncBetWithMatches(bet, allMatchesPool, teamRawMatchesPool);
      if (changed) {
        const saved = await saveUserBet(updatedBet);
        if (saved) {
          updatedCount++;
          updatedBetMap.set(updatedBet.id, updatedBet);
          if (
            bet.status === 'Pendente' &&
            (updatedBet.status === 'Ganha' ||
              updatedBet.status === 'Perdida' ||
              updatedBet.status === 'Reembolsada')
          ) {
            settledBets.push(updatedBet);
          }
        }
      }
    }

    const finalBets = allBets.map((b) => updatedBetMap.get(b.id) || b);

    if (updatedCount > 0) {
      console.log(`[Bet Sync] Synchronized and persisted ${updatedCount} bet(s) from FotMob.`);
    }

    return { updatedCount, settledBets, bets: finalBets };
  })();

  if (!options?.forceRefresh) {
    activeSyncPromise = runPromise;
  }

  try {
    return await runPromise;
  } finally {
    if (activeSyncPromise === runPromise) {
      activeSyncPromise = null;
    }
  }
}
