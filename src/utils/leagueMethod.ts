import { Match, MatchItem } from '../types';
import { normalizeTeamName } from '../data/favoriteClubs';
import { getBrasiliaTodayStr, normalizeDateStr } from './dateUtils';
import { getTeamId } from './teamCrests';

export const KNOCKOUT_ROUND_ORDER: Record<string, number> = {
  '1/128': 1001,
  '1/64': 1002,
  '1/32': 1003,
  '1/16': 1004,
  '16 avos de final': 1004,
  'fase de grupos': 1005,
  'group stage': 1005,
  'playoffs': 1006,
  'oitavas de final': 1007,
  'round of 16': 1007,
  'quartas de final': 1008,
  'quarter-finals': 1008,
  'semifinal': 1009,
  'semi-finals': 1009,
  'disputa de 3º lugar': 1010,
  'final': 1011,
};

export function getRoundSortWeight(roundLabel: string, firstAppearanceIdx = 0): number {
  const m = roundLabel.match(/^rodada\s+(\d+)$/i);
  if (m) return parseInt(m[1], 10);
  const numOnly = roundLabel.match(/^(\d+)$/);
  if (numOnly) return parseInt(numOnly[1], 10);
  const lower = roundLabel.toLowerCase().trim();
  if (KNOCKOUT_ROUND_ORDER[lower] !== undefined) return KNOCKOUT_ROUND_ORDER[lower];
  return 2000 + firstAppearanceIdx;
}

export interface TeamIndividualHistoryEntry {
  matchId: string;
  isoDate: string;
  dateKey: string;
  roundWeight: number;
  teamGoals: number;
  opponentGoals: number;
  opponentName: string;
  competition?: string;
}

export interface TeamMethodStatus {
  streakFire: number;
  emojis: string[];
  lastGoals?: number;
  lastOpponent?: string;
  lastScoreText?: string;
  lastCompetition?: string;
}

export interface LeagueMethodEntry {
  match: Match;
  team1Status: TeamMethodStatus;
  team2Status: TeamMethodStatus;
  maxStreak: number;
}

export interface LeagueMethodSummary {
  currentActiveRound: string | null;
  latestFinishedRound: string | null;
  activeRoundCount: number;
  activeRoundEntries: LeagueMethodEntry[];
  allEntries: LeagueMethodEntry[];
  roundsList: string[];
  groupedMatches: Record<string, Match[]>;
}

function buildDateTimeSortKey(date?: string, time?: string): string {
  const norm = normalizeDateStr(date);
  const t = (time || '00:00').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(norm)) return `${norm} ${t}`;
  return `9999-99-99 ${t}`;
}

function toEmojiFromIndividualMatch(teamGoals: number, opponentGoals: number): string {
  // Individual Under 1.5 goals scored rule: team failed to score 2 goals (0 or 1 goal scored)
  if (teamGoals < 2) return '🔥';
  if (teamGoals > opponentGoals) return '✅';
  if (teamGoals === opponentGoals) return '🛡️';
  return '🔻';
}

function countFireStreak(emojis: string[]): number {
  let streak = 0;
  for (let i = 0; i < emojis.length; i++) {
    if (emojis[i] === '🔥') streak++;
    else break;
  }
  return streak;
}

function selectCurrentActiveRound(
  roundsList: string[],
  groupedMatches: Record<string, Match[]>,
  appearanceIdx: Record<string, number>
): string | null {
  // 1. If any round currently has a live match, prioritize it
  const liveRound = roundsList.find((r) => groupedMatches[r].some((m) => m.status === 'live'));
  if (liveRound) return liveRound;

  const todayIso = getBrasiliaTodayStr();

  // 2. Among rounds with scheduled matches, prefer upcoming dates (>= today) and pick
  // the round whose earliest scheduled match happens soonest. This prevents a single
  // postponed match from an older round (rescheduled weeks/months later) from masking
  // the true upcoming round of the league.
  const collectCandidates = (onlyTodayOrFuture: boolean) => {
    const candidates: Array<{
      round: string;
      earliestKey: string;
      weight: number;
      schedCount: number;
      totalCount: number;
      finishedCount: number;
    }> = [];

    for (const r of roundsList) {
      const ms = groupedMatches[r] || [];
      const sched = ms.filter((m) => {
        if (m.status !== 'scheduled') return false;
        if (!onlyTodayOrFuture) return true;
        const iso = normalizeDateStr(m.date);
        return !iso || iso >= todayIso;
      });
      if (sched.length === 0) continue;

      let earliestKey = '9999-99-99 99:99';
      for (const m of sched) {
        const k = buildDateTimeSortKey(m.date, m.time);
        if (k < earliestKey) earliestKey = k;
      }

      candidates.push({
        round: r,
        earliestKey,
        weight: getRoundSortWeight(r, appearanceIdx[r] ?? 0),
        schedCount: sched.length,
        totalCount: ms.length,
        finishedCount: ms.filter((m) => m.status === 'finished').length,
      });
    }
    return candidates;
  };

  let candidates = collectCandidates(true);
  if (candidates.length === 0) {
    candidates = collectCandidates(false);
  }
  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    const cmp = a.earliestKey.localeCompare(b.earliestKey);
    return cmp !== 0 ? cmp : a.weight - b.weight;
  });

  return candidates[0].round;
}

/**
 * Evaluates the League Sidebar "Jogos no Método" rule for all matches in a league:
 * A team enters a match "in the method" (🔥) when it individually did NOT score 2 goals
 * (< 2 goals scored: 0 or 1 goal) in its most recent official finished match(es) prior
 * to that fixture across ALL competitions (league + cups + continental).
 * Consecutive < 2 goal matches from most recent backwards build 1, 2, 3+ foguinhos.
 * A match qualifies if at least ONE of the two teams has streakFire >= 1.
 */
export function evaluateLeagueIndividualMethod(
  matches: Match[],
  teamRawMatches?: Record<string | number, MatchItem[]>,
  windowSize = 5
): LeagueMethodSummary {
  const groupedMatches: Record<string, Match[]> = {};
  const appearanceIdx: Record<string, number> = {};
  let roundCounter = 0;

  (matches || []).forEach((m) => {
    const r = m.round || 'Outras';
    if (!groupedMatches[r]) {
      groupedMatches[r] = [];
      appearanceIdx[r] = roundCounter++;
    }
    groupedMatches[r].push(m);
  });

  const roundsList = Object.keys(groupedMatches).sort(
    (a, b) => getRoundSortWeight(a, appearanceIdx[a]) - getRoundSortWeight(b, appearanceIdx[b])
  );

  roundsList.forEach((r) => {
    groupedMatches[r].sort((a, b) =>
      buildDateTimeSortKey(a.date, a.time).localeCompare(buildDateTimeSortKey(b.date, b.time))
    );
  });

  const currentActiveRound = selectCurrentActiveRound(roundsList, groupedMatches, appearanceIdx);

  // Latest round with at least one finished match (fallback when season has ended)
  const latestFinishedRound =
    [...roundsList].reverse().find((r) => groupedMatches[r].some((m) => m.status === 'finished' && m.score?.ft)) ||
    null;

  // Build chronological history of all finished matches inside this league per team
  const finishedLeagueMatches = (matches || [])
    .filter((m) => m.status === 'finished' && m.score?.ft && m.score.ft.length === 2)
    .map((m) => {
      const r = m.round || 'Outras';
      return {
        match: m,
        isoDate: normalizeDateStr(m.date),
        dateKey: buildDateTimeSortKey(m.date, m.time),
        roundWeight: getRoundSortWeight(r, appearanceIdx[r] ?? 0),
      };
    })
    .sort((a, b) => {
      const cmp = a.dateKey.localeCompare(b.dateKey);
      return cmp !== 0 ? cmp : a.roundWeight - b.roundWeight;
    });

  const historyById = new Map<number, TeamIndividualHistoryEntry[]>();
  const historyByNorm = new Map<string, TeamIndividualHistoryEntry[]>();

  const pushEntry = (teamId: number | undefined, teamName: string, entry: TeamIndividualHistoryEntry) => {
    if (teamId) {
      const arr = historyById.get(teamId) || [];
      arr.push(entry);
      historyById.set(teamId, arr);
    }
    const norm = normalizeTeamName(teamName);
    if (norm) {
      const arr = historyByNorm.get(norm) || [];
      arr.push(entry);
      historyByNorm.set(norm, arr);
    }
  };

  for (const item of finishedLeagueMatches) {
    const m = item.match;
    const [hs, as] = m.score!.ft!;
    const comp = m.leagueName || 'Liga';
    pushEntry(m.team1Id, m.team1, {
      matchId: String(m.id),
      isoDate: item.isoDate,
      dateKey: item.dateKey,
      roundWeight: item.roundWeight,
      teamGoals: hs,
      opponentGoals: as,
      opponentName: m.team2,
      competition: comp,
    });
    pushEntry(m.team2Id, m.team2, {
      matchId: String(m.id),
      isoDate: item.isoDate,
      dateKey: item.dateKey,
      roundWeight: item.roundWeight,
      teamGoals: as,
      opponentGoals: hs,
      opponentName: m.team1,
      competition: comp,
    });
  }

  const lookupTeamRaw = (teamName: string, teamId?: number): MatchItem[] => {
    if (!teamRawMatches) return [];
    const dictId = getTeamId(teamName);
    const norm = normalizeTeamName(teamName);
    const lower = (teamName || '').toLowerCase().trim();

    if (teamId && teamRawMatches[teamId]?.length) return teamRawMatches[teamId];
    if (teamId && teamRawMatches[String(teamId)]?.length) return teamRawMatches[String(teamId)];
    if (dictId && teamRawMatches[dictId]?.length) return teamRawMatches[dictId];
    if (dictId && teamRawMatches[String(dictId)]?.length) return teamRawMatches[String(dictId)];
    if (norm && teamRawMatches[norm]?.length) return teamRawMatches[norm];
    if (lower && teamRawMatches[lower]?.length) return teamRawMatches[lower];
    return [];
  };

  const getTeamStatusBeforeMatch = (
    teamName: string,
    teamId: number | undefined,
    targetMatch: Match,
    targetIsoDate: string,
    targetDateKey: string,
    targetRoundWeight: number
  ): TeamMethodStatus => {
    const norm = normalizeTeamName(teamName);
    const dictId = getTeamId(teamName);
    const resolvedId = teamId || dictId;
    const hasValidTargetDate = /^\d{4}-\d{2}-\d{2}$/.test(targetIsoDate);

    const leagueHistory =
      (teamId ? historyById.get(teamId) : undefined) ||
      (resolvedId ? historyById.get(resolvedId) : undefined) ||
      (norm ? historyByNorm.get(norm) : undefined) ||
      [];

    // 1. Strictly prior finished matches inside this league
    const priorLeague = leagueHistory.filter((h) => {
      if (h.matchId === String(targetMatch.id)) return false;
      if (hasValidTargetDate && h.isoDate) {
        if (h.dateKey !== targetDateKey) {
          return h.dateKey < targetDateKey;
        }
        return h.roundWeight < targetRoundWeight;
      }
      return h.roundWeight < targetRoundWeight;
    });

    // 2. Strictly prior finished matches across ALL official competitions (Liga + Copa + Continental)
    const raw = lookupTeamRaw(teamName, resolvedId);
    const priorRaw: TeamIndividualHistoryEntry[] = [];

    if (raw.length > 0 && hasValidTargetDate) {
      const effectiveIds = new Set<number>();
      if (teamId && teamId > 0) effectiveIds.add(Number(teamId));
      if (dictId && dictId > 0) effectiveIds.add(Number(dictId));

      for (const rm of raw) {
        if (typeof rm.homeScore !== 'number' || typeof rm.awayScore !== 'number') continue;
        if (rm.id && String(rm.id) === String(targetMatch.id)) continue;

        const rmIsoDate = normalizeDateStr(rm.date);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(rmIsoDate)) continue;

        const rmDateKey = buildDateTimeSortKey(rm.date, rm.time);
        const isStrictlyPrior =
          rmIsoDate < targetIsoDate ||
          (rmIsoDate === targetIsoDate && Boolean(rm.time) && Boolean(targetMatch.time) && rmDateKey < targetDateKey);

        if (!isStrictlyPrior) continue;

        const rmHomeNorm = normalizeTeamName(rm.homeTeam);
        const rmAwayNorm = normalizeTeamName(rm.awayTeam);

        let isHome: boolean;
        if (rm.homeId && effectiveIds.has(Number(rm.homeId))) {
          isHome = true;
        } else if (rm.awayId && effectiveIds.has(Number(rm.awayId))) {
          isHome = false;
        } else if (norm && rmHomeNorm && rmHomeNorm === norm) {
          isHome = true;
        } else if (norm && rmAwayNorm && rmAwayNorm === norm) {
          isHome = false;
        } else {
          isHome = Boolean(rm.isHome);
        }

        const teamGoals = isHome ? rm.homeScore : rm.awayScore;
        const opponentGoals = isHome ? rm.awayScore : rm.homeScore;
        const opponentName = isHome ? rm.awayTeam : rm.homeTeam;

        priorRaw.push({
          matchId: rm.id ? String(rm.id) : `${rmIsoDate}-${rm.homeTeam}-${rm.awayTeam}`,
          isoDate: rmIsoDate,
          dateKey: rmDateKey,
          roundWeight: targetRoundWeight,
          teamGoals,
          opponentGoals,
          opponentName,
          competition: rm.competition || undefined,
        });
      }
    }

    // 3. Merge & deduplicate by FotMob match ID and date+score key, keeping chronological order
    const mergedMap = new Map<string, TeamIndividualHistoryEntry>();
    const seenIds = new Set<string>();
    const seenDateScores = new Set<string>();

    const registerMerged = (entry: TeamIndividualHistoryEntry, preferCompetitionIfExists: boolean) => {
      const idKey = /^\d+$/.test(entry.matchId) ? `id:${entry.matchId}` : '';
      const dateScoreKey = entry.isoDate ? `${entry.isoDate}|${entry.teamGoals}-${entry.opponentGoals}` : '';

      if (idKey && seenIds.has(idKey)) {
        if (preferCompetitionIfExists && entry.competition) {
          const existing = mergedMap.get(idKey);
          if (existing) existing.competition = entry.competition;
        }
        return;
      }
      if (dateScoreKey && seenDateScores.has(dateScoreKey)) {
        if (preferCompetitionIfExists && entry.competition) {
          const existing = mergedMap.get(dateScoreKey);
          if (existing) existing.competition = entry.competition;
        }
        return;
      }

      if (idKey) {
        seenIds.add(idKey);
        mergedMap.set(idKey, entry);
      }
      if (dateScoreKey) {
        seenDateScores.add(dateScoreKey);
        mergedMap.set(dateScoreKey, entry);
      }
      if (!idKey && !dateScoreKey) {
        mergedMap.set(`fallback:${mergedMap.size}`, entry);
      }
    };

    for (const entry of priorLeague) {
      registerMerged({ ...entry }, false);
    }
    for (const entry of priorRaw) {
      registerMerged(entry, true);
    }

    const uniqueMerged = Array.from(new Set(mergedMap.values()));
    if (uniqueMerged.length === 0) {
      return { streakFire: 0, emojis: [] };
    }

    // Sort strictly most-recent-first
    uniqueMerged.sort((a, b) => {
      const cmp = b.dateKey.localeCompare(a.dateKey);
      return cmp !== 0 ? cmp : b.roundWeight - a.roundWeight;
    });

    const recentFirst = uniqueMerged.slice(0, windowSize);
    const emojis = recentFirst.map((p) => toEmojiFromIndividualMatch(p.teamGoals, p.opponentGoals));
    const latest = recentFirst[0];

    return {
      streakFire: countFireStreak(emojis),
      emojis,
      lastGoals: latest.teamGoals,
      lastOpponent: latest.opponentName,
      lastScoreText: `${latest.teamGoals}-${latest.opponentGoals}`,
      lastCompetition: latest.competition,
    };
  };

  const allEntries: LeagueMethodEntry[] = [];
  for (const r of roundsList) {
    const rWeight = getRoundSortWeight(r, appearanceIdx[r] ?? 0);
    for (const m of groupedMatches[r]) {
      const targetIsoDate = normalizeDateStr(m.date);
      const targetDateKey = buildDateTimeSortKey(m.date, m.time);
      const t1 = getTeamStatusBeforeMatch(m.team1, m.team1Id, m, targetIsoDate, targetDateKey, rWeight);
      const t2 = getTeamStatusBeforeMatch(m.team2, m.team2Id, m, targetIsoDate, targetDateKey, rWeight);
      if (t1.streakFire >= 1 || t2.streakFire >= 1) {
        allEntries.push({
          match: m,
          team1Status: t1,
          team2Status: t2,
          maxStreak: Math.max(t1.streakFire, t2.streakFire),
        });
      }
    }
  }

  const activeRoundEntries = currentActiveRound
    ? allEntries
        .filter((e) => (e.match.round || 'Outras') === currentActiveRound)
        .sort((a, b) =>
          buildDateTimeSortKey(a.match.date, a.match.time).localeCompare(
            buildDateTimeSortKey(b.match.date, b.match.time)
          )
        )
    : [];

  return {
    currentActiveRound,
    latestFinishedRound,
    activeRoundCount: activeRoundEntries.length,
    activeRoundEntries,
    allEntries,
    roundsList,
    groupedMatches,
  };
}

