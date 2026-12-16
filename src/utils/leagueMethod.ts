import { Match, MatchItem } from '../types';
import { normalizeTeamName } from '../data/favoriteClubs';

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
  dateKey: string;
  roundWeight: number;
  teamGoals: number;
  opponentGoals: number;
  opponentName: string;
}

export interface TeamMethodStatus {
  streakFire: number;
  emojis: string[];
  lastGoals?: number;
  lastOpponent?: string;
  lastScoreText?: string;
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
  const d = (date || '').trim();
  const t = (time || '00:00').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return `${d} ${t}`;
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(d)) {
    const [dd, mm, yyyy] = d.split('/');
    return `${yyyy}-${mm}-${dd} ${t}`;
  }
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

/**
 * Evaluates the League Sidebar "Jogos no Método" rule for all matches in a league:
 * A team enters a match "in the method" (🔥) when it individually did NOT score 2 goals
 * (< 2 goals scored: 0 or 1 goal) in its most recent finished match(es) prior to that fixture.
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

  // First round with at least one scheduled or live match
  const currentActiveRound =
    roundsList.find((r) => groupedMatches[r].some((m) => m.status === 'live' || m.status === 'scheduled')) || null;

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
    pushEntry(m.team1Id, m.team1, {
      matchId: m.id,
      dateKey: item.dateKey,
      roundWeight: item.roundWeight,
      teamGoals: hs,
      opponentGoals: as,
      opponentName: m.team2,
    });
    pushEntry(m.team2Id, m.team2, {
      matchId: m.id,
      dateKey: item.dateKey,
      roundWeight: item.roundWeight,
      teamGoals: as,
      opponentGoals: hs,
      opponentName: m.team1,
    });
  }

  const getTeamStatusBeforeMatch = (
    teamName: string,
    teamId: number | undefined,
    targetMatch: Match,
    targetDateKey: string,
    targetRoundWeight: number
  ): TeamMethodStatus => {
    const norm = normalizeTeamName(teamName);
    const leagueHistory =
      (teamId ? historyById.get(teamId) : undefined) || (norm ? historyByNorm.get(norm) : undefined) || [];

    // Strictly prior finished league matches
    const prior = leagueHistory.filter((h) => {
      if (h.matchId === targetMatch.id) return false;
      if (h.dateKey !== targetDateKey) {
        return h.dateKey < targetDateKey;
      }
      return h.roundWeight < targetRoundWeight;
    });

    if (prior.length > 0) {
      const recentFirst = [...prior].reverse().slice(0, windowSize);
      const emojis = recentFirst.map((p) => toEmojiFromIndividualMatch(p.teamGoals, p.opponentGoals));
      const latest = recentFirst[0];
      return {
        streakFire: countFireStreak(emojis),
        emojis,
        lastGoals: latest.teamGoals,
        lastOpponent: latest.opponentName,
        lastScoreText: `${latest.teamGoals}-${latest.opponentGoals}`,
      };
    }

    // Fallback to teamRawMatches only if this team has 0 prior matches in the current league (e.g. Rodada 1 or Cup)
    if (teamRawMatches) {
      const lower = (teamName || '').toLowerCase().trim();
      const raw =
        (teamId && teamRawMatches[teamId]) ||
        (norm && teamRawMatches[norm]) ||
        (lower && teamRawMatches[lower]) ||
        [];

      if (raw.length > 0) {
        const priorRaw = raw
          .filter((rm) => {
            if (typeof rm.homeScore !== 'number' || typeof rm.awayScore !== 'number') return false;
            const rmKey = buildDateTimeSortKey(rm.date, rm.time);
            return rmKey < targetDateKey;
          })
          .slice(0, windowSize);

        if (priorRaw.length > 0) {
          const emojis = priorRaw.map((rm) => {
            const isHome =
              (teamId && rm.homeId === teamId) ||
              (rm.isHome !== undefined ? rm.isHome : normalizeTeamName(rm.homeTeam) === norm);
            const tg = isHome ? rm.homeScore! : rm.awayScore!;
            const og = isHome ? rm.awayScore! : rm.homeScore!;
            return toEmojiFromIndividualMatch(tg, og);
          });
          const latest = priorRaw[0];
          const latestIsHome =
            (teamId && latest.homeId === teamId) ||
            (latest.isHome !== undefined ? latest.isHome : normalizeTeamName(latest.homeTeam) === norm);
          const tg = latestIsHome ? latest.homeScore! : latest.awayScore!;
          const og = latestIsHome ? latest.awayScore! : latest.homeScore!;
          return {
            streakFire: countFireStreak(emojis),
            emojis,
            lastGoals: tg,
            lastOpponent: latestIsHome ? latest.awayTeam : latest.homeTeam,
            lastScoreText: `${tg}-${og}`,
          };
        }
      }
    }

    return { streakFire: 0, emojis: [] };
  };

  const allEntries: LeagueMethodEntry[] = [];
  for (const r of roundsList) {
    const rWeight = getRoundSortWeight(r, appearanceIdx[r] ?? 0);
    for (const m of groupedMatches[r]) {
      const targetDateKey = buildDateTimeSortKey(m.date, m.time);
      const t1 = getTeamStatusBeforeMatch(m.team1, m.team1Id, m, targetDateKey, rWeight);
      const t2 = getTeamStatusBeforeMatch(m.team2, m.team2Id, m, targetDateKey, rWeight);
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
