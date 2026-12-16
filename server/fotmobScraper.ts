// FotMob Real-Time Live Scraper / Web Scraping Engine
// Crawls official Opta & FotMob data directly from https://www.fotmob.com/pt-BR

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { formatUtcToBrasiliaDateTime, getBrasiliaTodayStr, normalizeDateStr } from '../src/utils/dateUtils';
import { USER_FAVORITE_CLUBS_DATA } from '../src/data/favoriteClubs';
import { fetchSharedFavorites } from './supabase';
import { evaluateLeagueIndividualMethod } from '../src/utils/leagueMethod';

export function extractFotMobStatus(
  st: any
): 'scheduled' | 'live' | 'finished' | 'postponed' | 'cancelled' {
  const shortReason = String(st?.reason?.short || '').toLowerCase().trim();
  const shortKey = String(st?.reason?.shortKey || '').toLowerCase().trim();
  const longKey = String(st?.reason?.longKey || '').toLowerCase().trim();

  // IMPORTANT: Check postponed BEFORE st.cancelled because FotMob sets cancelled=true for PP (Postponed) games
  if (
    ['pp', 'postp', 'adia', 'adiado', 'susp', 'delayed', 'int'].includes(shortReason) ||
    shortKey.includes('postponed') ||
    longKey.includes('postponed') ||
    shortKey.includes('suspended') ||
    longKey.includes('suspended')
  ) {
    return 'postponed';
  }

  if (
    st?.cancelled ||
    ['canc', 'can', 'aband', 'wo', 'awd'].includes(shortReason) ||
    shortKey.includes('cancel') ||
    longKey.includes('cancel') ||
    shortKey.includes('abandon') ||
    longKey.includes('abandon')
  ) {
    return 'cancelled';
  }

  if (st?.finished || ['ft', 'pen', 'aet'].includes(shortReason)) {
    return 'finished';
  }

  if (st?.started && !st?.finished) {
    return 'live';
  }

  return 'scheduled';
}

function isNonMaleProMatch(leagueName?: string, team1?: string, team2?: string): boolean {
  const hasFemaleOrYouthOrFriendlyLeague = (str?: string): boolean => {
    if (!str) return false;
    const lower = str.toLowerCase().trim();

    if (
      lower.includes('women') ||
      lower.includes('feminin') ||
      lower.includes('femina') ||
      lower.includes('damen') ||
      lower.includes('wsl') ||
      lower.includes('nwsl') ||
      lower.includes('liga f') ||
      lower.includes('damallsvenskan') ||
      lower.includes('frauen') ||
      lower.includes('vrouwen') ||
      lower.includes('kvinne') ||
      lower.includes('(w)') ||
      lower.includes('(fem)') ||
      lower.includes('(f)') ||
      lower.includes('mulheres') ||
      lower.includes('ladies') ||
      lower.includes('femenil') ||
      lower.includes('femenino') ||
      lower.includes('feminina') ||
      /\b(wfc|wfd|fem|women|womens)\b/i.test(lower)
    ) {
      return true;
    }

    if (
      /\b(sub[- ]?\d{1,2}|u[- ]?\d{1,2}|sub\d{1,2}|u\d{1,2})\b/i.test(lower) ||
      /\b(youth|juniores|júnior|junior|juvenil|reserves|reserve|reservas|reserva|primavera|espoirs|mls next pro|premier league 2|copinha)\b/i.test(lower)
    ) {
      return true;
    }

    if (
      lower.includes('friendly') ||
      lower.includes('friendlies') ||
      lower.includes('amistoso') ||
      lower.includes('amistosos') ||
      lower.includes('amigavel') ||
      lower.includes('amigaveis') ||
      lower.includes('amigável') ||
      lower.includes('amigáveis') ||
      lower.includes('pre-season') ||
      lower.includes('preseason') ||
      lower.includes('exhibition')
    ) {
      return true;
    }

    return false;
  };

  const hasFemaleOrYouthOrReserveTeam = (str?: string): boolean => {
    if (!str) return false;
    // Protect legitimate top-flight clubs with Roman numerals (e.g. Willem II) while still checking suffixes like U21/Women
    const lower = str.toLowerCase().trim().replace(/\bwillem\s+ii\b/gi, 'willem');

    if (
      lower.includes('women') ||
      lower.includes('feminin') ||
      lower.includes('femina') ||
      lower.includes('damen') ||
      lower.includes('frauen') ||
      lower.includes('vrouwen') ||
      lower.includes('kvinne') ||
      lower.includes('(w)') ||
      lower.includes('(fem)') ||
      lower.includes('(f)') ||
      lower.includes('mulheres') ||
      lower.includes('ladies') ||
      lower.includes('femenil') ||
      lower.includes('femenino') ||
      lower.includes('feminina') ||
      /\b(wfc|wfd|fem|women|womens)\b/i.test(lower)
    ) {
      return true;
    }

    if (
      /\b(sub[- ]?\d{1,2}|u[- ]?\d{1,2}|sub\d{1,2}|u\d{1,2})\b/i.test(lower) ||
      /\b(youth|juniores|júnior|junior|juvenil|reserves|reserve|reservas|reserva|jong|primavera|espoirs|b team|equipe b|time b)\b/i.test(lower)
    ) {
      return true;
    }

    if (
      /\b(castilla|atlètic|atletic|mls next pro|premier league 2)\b/i.test(lower) ||
      /\b(cf ii|cf 2|fc ii|fc 2|sc ii|sc 2)\b/i.test(lower) ||
      /\s+(ii|2|b|\(r\))($|\s|\)|\()/i.test(lower) ||
      /\b(ii|2)\b$/i.test(lower)
    ) {
      return true;
    }

    return false;
  };

  return (
    hasFemaleOrYouthOrFriendlyLeague(leagueName) ||
    hasFemaleOrYouthOrReserveTeam(team1) ||
    hasFemaleOrYouthOrReserveTeam(team2)
  );
}

export function isCupCompetition(competitionName?: string, leagueId?: number): boolean {
  if (!competitionName) return false;
  const lower = competitionName.toLowerCase().trim();

  // Continental & International Cups
  if (
    lower.includes('champions league') ||
    lower.includes('europa league') ||
    lower.includes('conference league') ||
    lower.includes('libertadores') ||
    lower.includes('sudamericana') ||
    lower.includes('recopa') ||
    lower.includes('nations league') ||
    lower.includes('world cup') ||
    lower.includes('mundial') ||
    lower.includes('club world cup') ||
    lower.includes('copa américa') ||
    lower.includes('copa america') ||
    lower.includes('euro') ||
    lower.includes('gold cup') ||
    lower.includes('leagues cup')
  ) {
    return true;
  }

  // Common Cup keywords
  if (
    /\b(copa|cup|coppa|coupe|pokal|taça|taca|beker|trophy|shield)\b/i.test(lower) ||
    lower.includes('supercup') ||
    lower.includes('supercopa') ||
    lower.includes('supercoppa') ||
    lower.includes('super coupe') ||
    lower.includes('super taça') ||
    lower.includes('super cup')
  ) {
    return true;
  }

  // Friendlies
  if (lower.includes('friendly') || lower.includes('amistoso') || lower.includes('friendlies')) {
    return true;
  }

  return false;
}

export interface FotMobLeagueResult {
  name: string;
  season: string;
  source: 'fotmob';
  scrapedAt: string;
  table: Array<{
    rank: number;
    team: string;
    teamId?: number;
    played: number;
    won: number;
    drawn: number;
    lost: number;
    goalsFor: number;
    goalsAgainst: number;
    goalDiff: number;
    points: number;
    form: ('W' | 'D' | 'L')[];
    home?: any;
    away?: any;
  }>;
  subTables?: Array<{
    groupName: string;
    standings: Array<{
      rank: number;
      team: string;
      teamId?: number;
      played: number;
      won: number;
      drawn: number;
      lost: number;
      goalsFor: number;
      goalsAgainst: number;
      goalDiff: number;
      points: number;
      form: ('W' | 'D' | 'L')[];
      home?: any;
      away?: any;
    }>;
  }>;
  matches: Array<{
    id: string;
    round: string;
    date: string;
    time: string;
    team1: string;
    team2: string;
    team1Id?: number;
    team2Id?: number;
    score: { ft?: [number, number]; ht?: [number, number] } | null;
    status: 'finished' | 'live' | 'scheduled' | 'postponed' | 'cancelled' | 'halftime';
    liveMinute?: string;
    fotmobPageUrl?: string;
    stadium?: string;
  }>;
  topPlayers?: any;
}

const memoryCache = new Map<string, { data: any; timestamp: number }>();
const inFlightRequests = new Map<string, Promise<any>>();
const CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes cache for fast response and gentle crawling

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
  'Sec-Fetch-User': '?1',
  'Upgrade-Insecure-Requests': '1',
};

const API_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
  'Accept': 'application/json, text/plain, */*',
  'Referer': 'https://www.fotmob.com/pt-BR',
};

let fotmobXmasConfig = {
  foo: 'production:4d0d3431cd6758edebf91a72ebc86bc66deda357',
  buildTime: '1796216129904',
  secret: '265750306caa34dde94e11247550bf63c5bb4b9e79c5b90be00e1feb190f0356',
  fetchedAt: 0,
};
let fotmobTimeOffsetMs = 0;
let xmasRefreshPromise: Promise<void> | null = null;

// Resilient HTTP fetch with strict timeout to avoid blocking Render and Node event loop
async function fetchWithTimeout(url: string, options: any = {}, timeoutMs = 6000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

async function refreshFotMobXmasConfig(force = false): Promise<void> {
  if (!force && fotmobXmasConfig.fetchedAt > 0 && Date.now() - fotmobXmasConfig.fetchedAt < 30 * 60 * 1000) {
    return;
  }
  if (xmasRefreshPromise) {
    return xmasRefreshPromise;
  }

  xmasRefreshPromise = (async () => {
    try {
      const pageRes = await fetchWithTimeout('https://www.fotmob.com/pt-BR', { headers: HEADERS }, 6000);
      if (!pageRes.ok) return;
      const serverDateStr = pageRes.headers.get('date');
      if (serverDateStr) {
        const parsedServerDate = Date.parse(serverDateStr);
        if (!Number.isNaN(parsedServerDate)) {
          const diff = parsedServerDate - Date.now();
          if (Math.abs(diff) > 60_000) {
            fotmobTimeOffsetMs = diff;
          }
        }
      }
      const html = await pageRes.text();
      const appMatch = html.match(/(\/_next\/static\/chunks\/pages\/_app-[^"'\s]+\.js)/);
      if (!appMatch?.[1]) return;

      const jsRes = await fetchWithTimeout(`https://www.fotmob.com${appMatch[1]}`, { headers: HEADERS }, 6000);
      if (!jsRes.ok) return;
      const js = await jsRes.text();
      const match = js.match(/foo:["']([^"']+)["']\s*,\s*buildTime:["']([^"']+)["'].{0,120}?JSON\.stringify\([^)]+\)\}\s*([a-f0-9]{32,128})/i);
      if (match) {
        fotmobXmasConfig = {
          foo: match[1],
          buildTime: match[2],
          secret: match[3],
          fetchedAt: Date.now(),
        };
      }
    } catch (err) {
      console.warn('[FotMob Scraper] Failed to refresh x-mas config:', err);
    } finally {
      xmasRefreshPromise = null;
    }
  })();

  return xmasRefreshPromise;
}

function buildFotMobXmasHeader(pathAndQuery: string): string {
  const body = {
    url: pathAndQuery,
    code: Date.now() + fotmobTimeOffsetMs,
    foo: fotmobXmasConfig.foo,
    buildTime: fotmobXmasConfig.buildTime,
  };
  const signature = crypto
    .createHash('md5')
    .update(`${JSON.stringify(body)}${fotmobXmasConfig.secret}`)
    .digest('hex')
    .toUpperCase();
  return Buffer.from(JSON.stringify({ body, signature })).toString('base64');
}

const turnstileBlockedEndpoints = new Map<string, number>();
const TURNSTILE_COOLDOWN_MS = 5 * 60 * 1000;

function getApiRoutePrefix(normalizedPath: string): string {
  const qIdx = normalizedPath.indexOf('?');
  return qIdx >= 0 ? normalizedPath.slice(0, qIdx) : normalizedPath;
}

async function fetchFotMobApi(pathAndQuery: string, timeoutMs = 6000): Promise<Response> {
  const normalizedPath = pathAndQuery.startsWith('/') ? pathAndQuery : `/${pathAndQuery}`;
  const routePrefix = getApiRoutePrefix(normalizedPath);
  const blockedUntil = turnstileBlockedEndpoints.get(routePrefix) || 0;
  if (blockedUntil > Date.now()) {
    return new Response(JSON.stringify({ code: 'TURNSTILE_SILENT' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  if (fotmobXmasConfig.fetchedAt === 0) {
    await refreshFotMobXmasConfig(false);
  }
  const fullUrl = `https://www.fotmob.com${normalizedPath}`;

  let res = await fetchWithTimeout(
    fullUrl,
    {
      headers: {
        ...API_HEADERS,
        'x-mas': buildFotMobXmasHeader(normalizedPath),
      },
    },
    timeoutMs
  );

  if (res.status === 401 || res.status === 403) {
    const rejected = res.headers.get('x-mas-rejected');
    if (res.status === 403 && !rejected) {
      const bodyText = await res.text().catch(() => '');
      if (bodyText.includes('TURNSTILE')) {
        turnstileBlockedEndpoints.set(routePrefix, Date.now() + TURNSTILE_COOLDOWN_MS);
        return new Response(bodyText, { status: 403, headers: { 'Content-Type': 'application/json' } });
      }
    }

    if (rejected === 'code-expired') {
      const serverDateStr = res.headers.get('date');
      if (serverDateStr) {
        const parsedServerDate = Date.parse(serverDateStr);
        if (!Number.isNaN(parsedServerDate)) {
          fotmobTimeOffsetMs = parsedServerDate - Date.now();
        }
      }
    } else {
      await refreshFotMobXmasConfig(true);
    }

    res = await fetchWithTimeout(
      fullUrl,
      {
        headers: {
          ...API_HEADERS,
          'x-mas': buildFotMobXmasHeader(normalizedPath),
        },
      },
      timeoutMs
    );
  }

  return res;
}

export async function scrapeFotMobAllLeagues(locale = 'pt-BR', forceRefresh = false) {
  const cacheKey = `fotmob:all-leagues:${locale}`;
  const cached = memoryCache.get(cacheKey);
  if (!forceRefresh) {
    if (cached && Date.now() - cached.timestamp < 15 * 60 * 1000) { // 15 min cache for league directory
      return cached.data;
    }
  }

  if (inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey)!;
  }

  const fetchPromise = (async () => {
    const apiPath = `/api/data/allLeagues?locale=${encodeURIComponent(locale)}`;
    try {
      const response = await fetchFotMobApi(apiPath, 7000);
      if (!response.ok) {
        console.warn(`[FotMob Scraper] Failed to fetch allLeagues: ${response.status}`);
        return cached?.data || null;
      }

      const data = await response.json();
      memoryCache.set(cacheKey, { data, timestamp: Date.now() });
      return data;
    } catch (err) {
      console.error('[FotMob Scraper] Error scraping allLeagues:', err);
      return cached?.data || null;
    }
  })();

  inFlightRequests.set(cacheKey, fetchPromise);
  try {
    return await fetchPromise;
  } finally {
    inFlightRequests.delete(cacheKey);
  }
}

export async function scrapeFotMobLeague(leagueId: number, slug: string, forceRefresh = false): Promise<FotMobLeagueResult | null> {
  const cacheKey = `fotmob:league:${leagueId}:${slug}`;
  if (!forceRefresh) {
    const cached = memoryCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return cached.data;
    }
  }

  const cleanSlug = slug && slug.startsWith('/leagues/') ? slug : `/leagues/${leagueId}/overview/${slug || 'overview'}`;
  const candidateUrls = [
    `https://www.fotmob.com/pt-BR${cleanSlug}`,
    `https://www.fotmob.com${cleanSlug}`,
    `https://www.fotmob.com/pt-BR/leagues/${leagueId}/overview`,
    `https://www.fotmob.com/leagues/${leagueId}/overview`,
  ];

  for (const url of candidateUrls) {
    try {
      const response = await fetchWithTimeout(url, { headers: HEADERS }, 6000);
      if (!response.ok) {
        continue;
      }

      const html = await response.text();
      const nextDataMatch = html.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/);
      if (!nextDataMatch || !nextDataMatch[1]) {
        continue;
      }

      const nextData = JSON.parse(nextDataMatch[1]);
      const pp = nextData.props?.pageProps;
      if (!pp) {
        continue;
      }

      // Resolve fallback object if needed
      const fallbackObj = pp.fallback ? Object.values(pp.fallback)[0] as any : null;

      const leagueName = pp.details?.name || pp.details?.shortName || fallbackObj?.details?.name || pp.overview?.leagueName || (slug ? slug.replace(/-/g, ' ').replace(/\b\w/g, (l: string) => l.toUpperCase()) : `Liga ${leagueId}`);
      const season = pp.details?.selectedSeason || pp.details?.latestSeason || fallbackObj?.details?.selectedSeason || '2026';

      const parseTableRow = (t: any, index: number) => {
        const scores = (t.scoresStr || '').split('-');
        const gf = parseInt(scores[0], 10) || (typeof t.gf === 'number' ? t.gf : (typeof t.goalsScored === 'number' ? t.goalsScored : 0));
        const ga = parseInt(scores[1], 10) || (typeof t.ga === 'number' ? t.ga : 0);

        const ongoingForm: ('W' | 'D' | 'L')[] = Array.isArray(t.ongoing) && t.ongoing.length > 0
          ? t.ongoing.map((f: any) => (f.result === 'win' || f.result === 'W' ? 'W' : f.result === 'draw' || f.result === 'D' ? 'D' : 'L'))
          : [];

        return {
          rank: t.idx || index + 1,
          team: t.name || `Time ${index + 1}`,
          teamId: t.id ? Number(t.id) : undefined,
          played: t.played || 0,
          won: t.wins || 0,
          drawn: t.draws || 0,
          lost: t.losses || 0,
          goalsFor: gf,
          goalsAgainst: ga,
          goalDiff: typeof t.goalConDiff === 'number' ? t.goalConDiff : (typeof t.gd === 'number' ? t.gd : gf - ga),
          points: typeof t.pts === 'number' ? t.pts : 0,
          form: ongoingForm.slice(-5),
        };
      };

      const buildSplitLookup = (rows: any[]) => {
        const byId = new Map<number, any>();
        const byName = new Map<string, any>();
        if (!Array.isArray(rows)) return { byId, byName };
        rows.forEach((r: any, idx: number) => {
          const parsed = parseTableRow(r, idx);
          if (parsed.teamId) byId.set(parsed.teamId, parsed);
          if (parsed.team) byName.set(parsed.team.toLowerCase().trim(), parsed);
        });
        return { byId, byName };
      };

      const mergeTableWithSplits = (allRows: any[], homeRows: any[], awayRows: any[]) => {
        const homeLookup = buildSplitLookup(homeRows);
        const awayLookup = buildSplitLookup(awayRows);

        return allRows.map((t: any, index: number) => {
          const base = parseTableRow(t, index);
          const nameKey = base.team.toLowerCase().trim();
          const h = (base.teamId && homeLookup.byId.get(base.teamId)) || homeLookup.byName.get(nameKey);
          const a = (base.teamId && awayLookup.byId.get(base.teamId)) || awayLookup.byName.get(nameKey);

          return {
            ...base,
            home: h
              ? {
                  played: h.played,
                  won: h.won,
                  drawn: h.drawn,
                  lost: h.lost,
                  goalsFor: h.goalsFor,
                  goalsAgainst: h.goalsAgainst,
                  points: h.points,
                }
              : {
                  played: 0,
                  won: 0,
                  drawn: 0,
                  lost: 0,
                  goalsFor: 0,
                  goalsAgainst: 0,
                  points: 0,
                },
            away: a
              ? {
                  played: a.played,
                  won: a.won,
                  drawn: a.drawn,
                  lost: a.lost,
                  goalsFor: a.goalsFor,
                  goalsAgainst: a.goalsAgainst,
                  points: a.points,
                }
              : {
                  played: 0,
                  won: 0,
                  drawn: 0,
                  lost: 0,
                  goalsFor: 0,
                  goalsAgainst: 0,
                  points: 0,
                },
          };
        });
      };

      // Standings Extraction (real Total, Home, Away tables)
      const tableDataObj = pp.table?.[0]?.data || pp.overview?.table?.[0]?.data || fallbackObj?.table?.[0]?.data;
      const rawTable = tableDataObj?.table?.all || [];
      const rawHomeTable = tableDataObj?.table?.home || [];
      const rawAwayTable = tableDataObj?.table?.away || [];

      // SubTables extraction for group-based or multi-table leagues (Argentina, MLS, Colombia, etc.)
      const subTables: Array<{ groupName: string; standings: any[] }> = [];
      const tablesContainer = tableDataObj?.tables;
      if (Array.isArray(tablesContainer) && tablesContainer.length > 0) {
        for (const group of tablesContainer) {
          const groupName = group.leagueName || group.tableName || group.header || 'Grupo';
          const groupRows = group.table?.all || group.all || [];
          const groupHomeRows = group.table?.home || [];
          const groupAwayRows = group.table?.away || [];
          if (Array.isArray(groupRows) && groupRows.length > 0) {
            subTables.push({
              groupName,
              standings: mergeTableWithSplits(groupRows, groupHomeRows, groupAwayRows),
            });
          }
        }
      }

      let table = rawTable.length > 0
        ? mergeTableWithSplits(rawTable, rawHomeTable, rawAwayTable)
        : (subTables.length > 0 ? subTables[0].standings : []);

      // Fixtures / Matches Extraction
      let rawMatches = pp.fixtures?.allMatches || 
                       pp.overview?.leagueOverviewMatches || 
                       pp.matches?.allMatches || 
                       fallbackObj?.fixtures?.allMatches ||
                       [];

      if (rawMatches.length === 0 && slug) {
        try {
          const matchesUrl = `https://www.fotmob.com/pt-BR/leagues/${leagueId}/matches/${slug.startsWith('/') ? slug.split('/').pop() : slug}`;
          const mResp = await fetch(matchesUrl, { headers: HEADERS });
          if (mResp.ok) {
            const mHtml = await mResp.text();
            const matchNd = mHtml.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/);
            if (matchNd && matchNd[1]) {
              const mJson = JSON.parse(matchNd[1]);
              const mPp = mJson.props?.pageProps;
              if (mPp?.fixtures?.allMatches && Array.isArray(mPp.fixtures.allMatches)) {
                rawMatches = mPp.fixtures.allMatches;
              }
            }
          }
        } catch (err) {
          console.warn(`[FotMob Scraper] Failed to fetch fixtures subpage for league ${leagueId}:`, err);
        }
      }

      const formatRoundLabel = (rawRound: any, rawRoundName: any, idx: number): string => {
        const candidate = rawRoundName ?? rawRound;
        if (typeof candidate === 'number' && !Number.isNaN(candidate)) {
          return `Rodada ${candidate}`;
        }
        const str = String(candidate || '').trim();
        if (!str) return `Rodada ${Math.floor(idx / 10) + 1}`;
        if (/^\d+$/.test(str)) return `Rodada ${str}`;
        const lower = str.toLowerCase();
        if (lower === 'final') return 'Final';
        if (lower.includes('semi-final') || lower.includes('semifinal')) return 'Semifinal';
        if (lower.includes('quarter-final') || lower.includes('quarterfinal')) return 'Quartas de Final';
        if (lower.includes('round of 16') || lower === '1/8') return 'Oitavas de Final';
        if (lower.includes('round of 32') || lower === '1/16') return '16 avos de Final';
        const numMatch = str.match(/^(\d+)(?:st|nd|rd|th)?\s+round$/i);
        if (numMatch) return `Rodada ${numMatch[1]}`;
        return str;
      };

      const matches = rawMatches.map((m: any, idx: number) => {
        const status: 'finished' | 'live' | 'scheduled' | 'postponed' | 'cancelled' | 'halftime' =
          extractFotMobStatus(m.status);

        let score: { ft?: [number, number]; ht?: [number, number] } | null = null;
        if (status !== 'scheduled' && status !== 'cancelled' && status !== 'postponed') {
          if (m.status?.scoreStr) {
            const parts = m.status.scoreStr.split(/\s*[-:×x]\s*/);
            if (parts.length === 2) {
              const h = parseInt(parts[0].trim(), 10);
              const a = parseInt(parts[1].trim(), 10);
              if (!isNaN(h) && !isNaN(a)) {
                score = { ft: [h, a] };
              }
            }
          } else if (typeof m.home?.score === 'number' && typeof m.away?.score === 'number') {
            score = { ft: [m.home.score, m.away.score] };
          }
        }

        const utcTime = m.status?.utcTime || '';
        const brDateTime = formatUtcToBrasiliaDateTime(utcTime);
        const date = brDateTime?.date || (utcTime ? utcTime.split('T')[0] : '2026');
        const time = brDateTime?.time || (utcTime ? utcTime.split('T')[1]?.slice(0, 5) : '16:00');

        return {
          id: m.id ? String(m.id) : `fotmob-${leagueId}-${idx}`,
          round: formatRoundLabel(m.round, m.roundName, idx),
          date,
          time,
          team1: m.home?.name || m.home?.shortName || 'Time Mandante',
          team2: m.away?.name || m.away?.shortName || 'Time Visitante',
          team1Id: m.home?.id ? Number(m.home.id) : undefined,
          team2Id: m.away?.id ? Number(m.away.id) : undefined,
          score,
          status,
          liveMinute: m.status?.liveTime?.short || m.status?.reason?.short || undefined,
          fotmobPageUrl: m.pageUrl || undefined,
          stadium: m.status?.stadium || undefined,
        };
      });

      // Populate real last-5 W/D/L form for each standings row from finished matches when FotMob ongoing is empty
      const finishedChrono = matches
        .filter((m: any) => m.status === 'finished' && m.score?.ft)
        .sort((a: any, b: any) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

      const formById = new Map<number, ('W' | 'D' | 'L')[]>();
      const formByName = new Map<string, ('W' | 'D' | 'L')[]>();
      const pushFormResult = (id: number | undefined, name: string, res: 'W' | 'D' | 'L') => {
        if (id) {
          const arr = formById.get(id) || [];
          arr.push(res);
          formById.set(id, arr);
        }
        const key = name.toLowerCase().trim();
        if (key) {
          const arr = formByName.get(key) || [];
          arr.push(res);
          formByName.set(key, arr);
        }
      };

      for (const fm of finishedChrono) {
        const [s1, s2] = fm.score.ft;
        if (s1 > s2) {
          pushFormResult(fm.team1Id, fm.team1, 'W');
          pushFormResult(fm.team2Id, fm.team2, 'L');
        } else if (s1 < s2) {
          pushFormResult(fm.team1Id, fm.team1, 'L');
          pushFormResult(fm.team2Id, fm.team2, 'W');
        } else {
          pushFormResult(fm.team1Id, fm.team1, 'D');
          pushFormResult(fm.team2Id, fm.team2, 'D');
        }
      }

      const applyRealForm = (rows: any[]) =>
        rows.map((row) => {
          if (row.form && row.form.length > 0) return row;
          const computed =
            (row.teamId && formById.get(row.teamId)) ||
            formByName.get(row.team.toLowerCase().trim()) ||
            [];
          return {
            ...row,
            form: computed.slice(-5),
          };
        });

      table = applyRealForm(table);
      for (let i = 0; i < subTables.length; i++) {
        subTables[i] = {
          ...subTables[i],
          standings: applyRealForm(subTables[i].standings),
        };
      }

      const result: FotMobLeagueResult = {
        name: leagueName,
        season,
        source: 'fotmob',
        scrapedAt: new Date().toISOString(),
        table,
        subTables: subTables.length > 0 ? subTables : undefined,
        matches,
        topPlayers: pp.overview?.topPlayers || pp.stats?.topPlayers,
      };

      memoryCache.set(cacheKey, { data: result, timestamp: Date.now() });
      recordLeagueMethodStatus(leagueId, leagueName, matches);
      return result;
    } catch (err) {
      console.warn(`[FotMob Scraper] Attempt failed for ${url}:`, err);
    }
  }

  return null;
}

export async function scrapeFotMobMatchDetails(pageUrl: string, forceRefresh = false) {
  const cleanPath = pageUrl.startsWith('/') ? pageUrl : `/${pageUrl}`;
  const cacheKey = `fotmob:match:${cleanPath}`;

  if (!forceRefresh) {
    const cached = memoryCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return cached.data;
    }
  }

  const url = `https://www.fotmob.com/pt-BR${cleanPath}`;
  try {
    const response = await fetchWithTimeout(url, { headers: HEADERS }, 6000);
    if (!response.ok) {
      return null;
    }

    const html = await response.text();
    const nextDataMatch = html.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/);
    if (!nextDataMatch || !nextDataMatch[1]) {
      return null;
    }

    const nextData = JSON.parse(nextDataMatch[1]);
    const pp = nextData.props?.pageProps;
    if (!pp) return null;

    const content = pp.content || {};
    const header = pp.header || {};
    const general = pp.general || {};
    const statsGroups = content.stats?.Periods?.All?.stats || [];

    // Flatten stats
    const statsMap: Record<string, any> = {};
    for (const group of statsGroups) {
      if (group.stats && Array.isArray(group.stats)) {
        for (const item of group.stats) {
          if (item.key && item.stats) {
            statsMap[item.key] = item.stats;
          }
        }
      }
    }

    const parseNum = (val: any, fallback = 0) => {
      if (typeof val === 'number') return val;
      if (typeof val === 'string') {
        const parsed = parseFloat(val);
        return isNaN(parsed) ? fallback : parsed;
      }
      return fallback;
    };

    const parsePercent = (val: any, fallback = 50) => {
      if (Array.isArray(val) && val.length === 2) {
        return {
          team1: parseNum(val[0], 50),
          team2: parseNum(val[1], 50),
        };
      }
      return { team1: fallback, team2: 100 - fallback };
    };

    const possession = parsePercent(statsMap.BallPossesion || statsMap.possession, 50);
    const xgRaw = statsMap.expected_goals;
    const expectedGoals = {
      team1: parseNum(xgRaw?.[0], 1.4),
      team2: parseNum(xgRaw?.[1], 1.1),
    };

    const shotsTotal = {
      team1: parseNum(statsMap.total_shots?.[0], 12),
      team2: parseNum(statsMap.total_shots?.[1], 8),
    };

    const shotsOnTarget = {
      team1: parseNum(statsMap.ShotsOnTarget?.[0], 5),
      team2: parseNum(statsMap.ShotsOnTarget?.[1], 3),
    };

    const corners = {
      team1: parseNum(statsMap.corners?.[0], 6),
      team2: parseNum(statsMap.corners?.[1], 4),
    };

    const fouls = {
      team1: parseNum(statsMap.fouls?.[0], 11),
      team2: parseNum(statsMap.fouls?.[1], 13),
    };

    const yellowCards = {
      team1: parseNum(statsMap.yellow_cards?.[0], 2),
      team2: parseNum(statsMap.yellow_cards?.[1], 2),
    };

    const redCards = {
      team1: parseNum(statsMap.red_cards?.[0], 0),
      team2: parseNum(statsMap.red_cards?.[1], 0),
    };

    const bigChances = {
      team1: parseNum(statsMap.big_chance?.[0], 2),
      team2: parseNum(statsMap.big_chance?.[1], 1),
    };

    const passesRaw = statsMap.accurate_passes;
    const passesAccuracy = {
      team1: parseNum(passesRaw?.[0]?.match?.(/\((\d+)%\)/)?.[1], 84),
      team2: parseNum(passesRaw?.[1]?.match?.(/\((\d+)%\)/)?.[1], 78),
    };

    // Lineups
    const lineup = content.lineup || {};
    const team1Starters = (lineup.homeTeam?.starters || []).map((p: any) => ({
      name: p.name || 'Jogador',
      position: p.position || 'M',
      rating: typeof p.performance?.rating === 'number' ? p.performance.rating : 6.8,
      number: p.shirt || 10,
    }));

    const team2Starters = (lineup.awayTeam?.starters || []).map((p: any) => ({
      name: p.name || 'Jogador',
      position: p.position || 'M',
      rating: typeof p.performance?.rating === 'number' ? p.performance.rating : 6.7,
      number: p.shirt || 10,
    }));

    // Events
    const rawEvents = content.matchFacts?.events?.events || [];
    const events = rawEvents.map((ev: any) => ({
      minute: ev.time || 0,
      type: ev.type === 'Goal' ? 'goal' : ev.type === 'Card' ? (ev.card === 'Yellow' ? 'yellow' : 'red') : ev.type === 'Substitution' ? 'sub' : 'var',
      team: ev.isHome ? 'team1' : 'team2',
      player: ev.player?.name || ev.name || 'Jogador',
      detail: ev.assistStr || ev.card || ev.description || '',
    }));

    const infoBox = content.matchFacts?.infoBox || {};
    const result = {
      matchId: header.teams?.[0]?.name ? `${header.teams[0].name}-vs-${header.teams[1]?.name}` : 'fotmob-match',
      tournament: general.leagueName || header.tournament?.name || 'Competição',
      venue: infoBox.Stadium?.name || undefined,
      referee: infoBox.Referee?.text || undefined,
      status: header.status?.reason?.long || 'Encerrado',
      possession,
      expectedGoals,
      shotsTotal,
      shotsOnTarget,
      shotsOffTarget: {
        team1: parseNum(statsMap.ShotsOffTarget?.[0], 4),
        team2: parseNum(statsMap.ShotsOffTarget?.[1], 3),
      },
      blockedShots: {
        team1: parseNum(statsMap.blocked_shots?.[0], 3),
        team2: parseNum(statsMap.blocked_shots?.[1], 2),
      },
      corners,
      fouls,
      yellowCards,
      redCards,
      bigChances,
      passesAccuracy,
      offsides: {
        team1: parseNum(statsMap.Offsides?.[0], 1),
        team2: parseNum(statsMap.Offsides?.[1], 1),
      },
      team1Formation: lineup.homeTeam?.formation || '4-3-3',
      team2Formation: lineup.awayTeam?.formation || '4-2-3-1',
      lineupTeam1: team1Starters,
      lineupTeam2: team2Starters,
      events,
    };

    memoryCache.set(cacheKey, { data: result, timestamp: Date.now() });
    return result;
  } catch (err) {
    console.error(`[FotMob Scraper] Match Details Error for ${pageUrl}:`, err);
    return null;
  }
}

export async function searchFotMobTeam(term: string) {
  if (!term || !term.trim()) return null;
  const cacheKey = `fotmob:search-team:${term.trim().toLowerCase()}`;
  const cached = memoryCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < 10 * 60 * 1000) {
    return cached.data;
  }

  const apiPath = `/api/data/search/suggest?term=${encodeURIComponent(term.trim())}&lang=pt-BR&hits=8`;
  try {
    const res = await fetchFotMobApi(apiPath, 4500);
    if (res.ok) {
      const data = await res.json();
      let teamObj: any = null;
      const teamsList: any[] = [];
      const matchesList: any[] = [];

      if (Array.isArray(data)) {
        for (const section of data) {
          const suggestions = section.suggestions || [];
          for (const s of suggestions) {
            if (s.type === 'team') {
              if (!isNonMaleProMatch(s.leagueName, s.name)) {
                // Additional check for team names containing 'women' or 'u21' etc.
                const nameLower = s.name.toLowerCase();
                if (!nameLower.includes('women') && !nameLower.includes(' feminino') && !/\bu\d+\b/.test(nameLower) && !/\bsub-\d+\b/.test(nameLower) && !nameLower.includes('youth')) {
                   if (!teamObj) teamObj = s;
                   teamsList.push({
                     id: parseInt(s.id, 10),
                     name: s.name,
                     leagueId: s.leagueId,
                     leagueName: s.leagueName,
                     country: s.country || '',
                     imageUrl: s.imageUrl || '',
                   });
                }
              }
            }
            if (s.type === 'match') {
              if (!isNonMaleProMatch(s.leagueName, s.homeName || s.home, s.awayName || s.away)) {
                matchesList.push(s);
              }
            }
          }
        }
      }

      const result = {
        team: teamObj
          ? {
              id: parseInt(teamObj.id, 10),
              name: teamObj.name,
              leagueId: teamObj.leagueId,
              leagueName: teamObj.leagueName,
              country: teamObj.country,
              imageUrl: teamObj.imageUrl,
            }
          : null,
        teams: teamsList,
        matches: matchesList,
      };

      memoryCache.set(cacheKey, { data: result, timestamp: Date.now() });
      return result;
    }
  } catch (err) {
    console.warn(`[FotMob Scraper] Search failed for team "${term}":`, err);
  }

  // Fallback: Search local catalog (scraped_teams.json + USER_FAVORITE_CLUBS_DATA + cached clubs)
  try {
    const q = term.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const candidates: Array<{ id: number; name: string; country: string; leagueName: string }> = [];
    const seenIds = new Set<number>();

    for (const c of USER_FAVORITE_CLUBS_DATA) {
      if (c.id && !seenIds.has(c.id)) {
        seenIds.add(c.id);
        candidates.push({ id: c.id, name: c.name, country: c.country || '', leagueName: c.league || '' });
      }
    }

    const scrapedPath = path.join(process.cwd(), 'scraped_teams.json');
    if (fs.existsSync(scrapedPath)) {
      const scrapedMap = JSON.parse(fs.readFileSync(scrapedPath, 'utf-8')) as Record<string, number>;
      for (const [name, id] of Object.entries(scrapedMap)) {
        const numId = Number(id);
        if (numId > 0 && !seenIds.has(numId)) {
          seenIds.add(numId);
          candidates.push({ id: numId, name, country: '', leagueName: '' });
        }
      }
    }

    const matched = candidates
      .filter((c) => {
        const norm = c.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        return norm.includes(q);
      })
      .slice(0, 12)
      .map((c) => ({
        id: c.id,
        name: c.name,
        leagueId: undefined,
        leagueName: c.leagueName,
        country: c.country,
        imageUrl: `https://images.fotmob.com/image_resources/logo/teamlogo/${c.id}.png`,
      }));

    if (matched.length > 0) {
      const fallbackRes = { team: matched[0], teams: matched, matches: [] };
      memoryCache.set(cacheKey, { data: fallbackRes, timestamp: Date.now() });
      return fallbackRes;
    }
  } catch {
    // Ignore local search fallback errors
  }

  return null;
}

function normalizeMatchTeamName(name?: string): string {
  return String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseFixturesPayload(teamData: any, teamId: number, teamNameHint?: string) {
  const detailsTeamId = teamData?.details?.id ? Number(teamData.details.id) : teamId;
  const resolvedTeamId = detailsTeamId > 0 ? detailsTeamId : teamId;
  const teamName = teamData?.details?.name || teamNameHint || 'Time';
  const rawFixtures =
    teamData?.fixtures?.allFixtures?.fixtures ||
    teamData?.fixtures?.allFixtures ||
    teamData?.fixtures?.fixtures ||
    teamData?.fixtures ||
    [];

  const past: Array<{ _ts: number; item: any }> = [];
  const next: Array<{ _ts: number; item: any }> = [];
  const seenIds = new Set<string>();
  const seenCompositeKeys = new Set<string>();
  const nowMs = Date.now();

  const normTeamName = normalizeMatchTeamName(teamName);
  const normHint = normalizeMatchTeamName(teamNameHint);

  if (Array.isArray(rawFixtures) && rawFixtures.length > 0) {
    for (const f of rawFixtures) {
      if (!f) continue;

      const parsedStatus = extractFotMobStatus(f.status);
      if (parsedStatus === 'cancelled' || parsedStatus === 'postponed') continue;

      const isFinished = parsedStatus === 'finished' || Boolean(f.status?.finished);
      const isStarted = parsedStatus === 'live' || Boolean(f.status?.started);
      const utcTime = f.status?.utcTime;
      const brDateTime = formatUtcToBrasiliaDateTime(utcTime);
      if (!brDateTime) continue;

      const utcTs = brDateTime.timestampMs;
      const date = brDateTime.date.split('-').reverse().join('/');
      const time = brDateTime.time;

      const homeTeam = f.home?.name || teamName;
      const homeId = f.home?.id ? Number(f.home.id) : undefined;
      const awayTeam = f.away?.name || f.opponent?.name || 'Adversário';
      const awayId = f.away?.id ? Number(f.away.id) : f.opponent?.id ? Number(f.opponent.id) : undefined;
      const competition = f.tournament?.name || 'Competição';

      // Strictly exclude Sub-20, Sub-17, youth, reserve/II/B, women's and friendly fixtures
      if (isNonMaleProMatch(competition, homeTeam, awayTeam)) {
        continue;
      }

      // Parse score reliably
      let homeScore =
        typeof f.home?.score === 'number' && Number.isFinite(f.home.score)
          ? f.home.score
          : undefined;
      let awayScore =
        typeof f.away?.score === 'number' && Number.isFinite(f.away.score)
          ? f.away.score
          : undefined;

      if ((homeScore === undefined || awayScore === undefined) && typeof f.status?.scoreStr === 'string') {
        const parts = f.status.scoreStr.split(/\s*[-:×x]\s*/);
        if (parts.length === 2) {
          const h = parseInt(parts[0], 10);
          const a = parseInt(parts[1], 10);
          if (!Number.isNaN(h) && !Number.isNaN(a)) {
            homeScore = h;
            awayScore = a;
          }
        }
      }

      // Guard against unfinished or future-dated fixtures wrongly tagged as finished
      if (isFinished) {
        if (utcTs > nowMs + 5 * 60 * 1000) continue;
        if (typeof homeScore !== 'number' || typeof awayScore !== 'number' || homeScore < 0 || awayScore < 0) {
          continue;
        }
      } else if (!isStarted) {
        if (utcTs < nowMs - 2 * 60 * 60 * 1000) continue;
      } else {
        // Skip in-progress live games from past/next finished history
        continue;
      }

      const normHome = normalizeMatchTeamName(homeTeam);
      const normAway = normalizeMatchTeamName(awayTeam);

      const isTeamHome = Boolean(
        (homeId && ((resolvedTeamId && homeId === resolvedTeamId) || (teamId && homeId === teamId))) ||
          (normHome && (normHome === normTeamName || (normHint && normHome === normHint)))
      );
      const isTeamAway = Boolean(
        (awayId && ((resolvedTeamId && awayId === resolvedTeamId) || (teamId && awayId === teamId))) ||
          (normAway && (normAway === normTeamName || (normHint && normAway === normHint)))
      );

      // Deduplicate by FotMob match ID and by date+teams composite key
      const matchIdStr = f.id ? String(f.id) : `${date}-${homeTeam}-${awayTeam}`;
      if (f.id && seenIds.has(matchIdStr)) continue;
      const sortedPair = [normHome, normAway].sort().join('|');
      const compositeKey = `${date}|${sortedPair}`;
      if (seenCompositeKeys.has(compositeKey)) continue;

      if (f.id) seenIds.add(matchIdStr);
      seenCompositeKeys.add(compositeKey);

      let result: 'V' | 'E' | 'D' | undefined = undefined;
      if (isFinished && typeof homeScore === 'number' && typeof awayScore === 'number') {
        if (homeScore === awayScore) {
          result = 'E';
        } else if (isTeamHome || !isTeamAway) {
          result = homeScore > awayScore ? 'V' : 'D';
        } else {
          result = awayScore > homeScore ? 'V' : 'D';
        }
      }

      const isCup = isCupCompetition(competition, f.tournament?.leagueId);
      const matchItem = {
        id: matchIdStr,
        date,
        time,
        homeTeam,
        homeId,
        awayTeam,
        awayId,
        homeScore,
        awayScore,
        competition,
        result,
        isCup,
        isHome: isTeamHome,
      };

      if (isFinished) {
        past.push({ _ts: utcTs, item: matchItem });
      } else {
        next.push({ _ts: utcTs, item: matchItem });
      }
    }
  }

  past.sort((a, b) => b._ts - a._ts);
  next.sort((a, b) => a._ts - b._ts);

  if (past.length > 0 || next.length > 0) {
    return {
      teamName,
      teamId: resolvedTeamId,
      country: teamData?.details?.country,
      pastMatches: past.slice(0, 30).map((entry) => entry.item),
      futureMatches: next.slice(0, 10).map((entry) => entry.item),
    };
  }
  return null;
}

export async function scrapeFotMobTeamFixtures(teamId: number, teamSlug = 'team', forceRefresh = false, teamNameHint?: string) {
  const normHint = (teamNameHint || '').toLowerCase().trim();
  const cacheKey = teamId > 0 ? `fotmob:team-fixtures:${teamId}` : `fotmob:team-fixtures:hint:${normHint}`;
  const TEAM_CACHE_TTL = 20 * 60 * 1000; // 20 min cache for fast repeat loads
  if (!forceRefresh) {
    const cached = memoryCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < TEAM_CACHE_TTL) {
      return cached.data;
    }
  }

  if (inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey)!;
  }

  const fetchPromise = (async () => {
  const setInCache = (data: any) => {
    if (!data) return;
    if (teamId > 0) memoryCache.set(`fotmob:team-fixtures:${teamId}`, { data, timestamp: Date.now() });
    if (data.teamId && data.teamId > 0) memoryCache.set(`fotmob:team-fixtures:${data.teamId}`, { data, timestamp: Date.now() });
    if (normHint) memoryCache.set(`fotmob:team-fixtures:hint:${normHint}`, { data, timestamp: Date.now() });
    if (data.teamName) memoryCache.set(`fotmob:team-fixtures:hint:${data.teamName.toLowerCase().trim()}`, { data, timestamp: Date.now() });
  };

  // 1. Ultra-fast direct JSON API path (~200ms vs multi-second HTML scraping)
  if (teamId > 0) {
    try {
      const apiRes = await fetchFotMobApi(`/api/data/teams?id=${teamId}`, 3500);
      if (apiRes.ok) {
        const apiJson = await apiRes.json();
        const parsed = parseFixturesPayload(apiJson, teamId, teamNameHint);
        if (parsed) {
          setInCache(parsed);
          return parsed;
        }
      }
    } catch (apiErr) {
      // Proceed to candidate HTML URLs
    }
  }

  // 2. Candidate HTML URLs fallback
  if (teamId > 0) {
    const candidateUrls = [
      `https://www.fotmob.com/pt-BR/teams/${teamId}/fixtures/${teamSlug}`,
      `https://www.fotmob.com/teams/${teamId}/fixtures/${teamSlug}`,
      `https://www.fotmob.com/pt-BR/teams/${teamId}/overview`,
      `https://www.fotmob.com/teams/${teamId}/overview`,
    ];

    for (const url of candidateUrls) {
      try {
        const res = await fetchWithTimeout(url, { headers: HEADERS }, 5000);
        if (!res.ok) continue;

        const html = await res.text();
        const nextMatch = html.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/);
        if (!nextMatch || !nextMatch[1]) continue;

        const nextData = JSON.parse(nextMatch[1]);
        const pp = nextData.props?.pageProps;
        if (!pp) continue;

        const teamData = pp?.fallback ? Object.values(pp.fallback)[0] as any : pp;
        const parsed = parseFixturesPayload(teamData, teamId, teamNameHint);
        if (parsed) {
          setInCache(parsed);
          return parsed;
        }
      } catch (err) {
        console.warn(`[FotMob Scraper] Failed to fetch team fixtures from ${url}:`, err);
      }
    }
  }

  // Fallback: If not found via direct page URL, try FotMob search suggestions for the team name
  if (teamNameHint) {
    try {
      const searchRes = await searchFotMobTeam(teamNameHint);
      if (searchRes?.team && searchRes.team.id && searchRes.team.id !== teamId) {
        // Recursive call with the resolved FotMob ID
        const recursiveResult = await scrapeFotMobTeamFixtures(searchRes.team.id, 'team', forceRefresh, teamNameHint);
        if (recursiveResult) {
          setInCache(recursiveResult);
          return recursiveResult;
        }
      }
    } catch (sErr) {
      console.warn(`[FotMob Scraper] Team search fallback failed for ${teamNameHint}:`, sErr);
    }
  }

    return null;
  })();

  inFlightRequests.set(cacheKey, fetchPromise);
  try {
    return await fetchPromise;
  } finally {
    inFlightRequests.delete(cacheKey);
  }
}

// ==========================================
// FAVORITE CLUBS SCHEDULE CACHE & AGGREGATOR
// ==========================================

interface CachedScheduleFixture {
  id: string;
  round: string;
  date: string; // YYYY-MM-DD (Brasilia)
  time: string; // HH:mm (Brasilia)
  utcTime?: string;
  utcTs: number;
  team1: string;
  team2: string;
  team1Id?: number;
  team2Id?: number;
  score: { ft: [number, number] } | null;
  status: 'scheduled' | 'live' | 'finished' | 'postponed' | 'cancelled';
  liveMinute?: string;
  stadium?: string;
  leagueId?: number;
  leagueName: string;
  countryCcode?: string;
  fotmobPageUrl?: string;
  isCup: boolean;
}

interface TeamScheduleCacheEntry {
  fetchedAt: number;
  teamId: number;
  teamName: string;
  country?: string;
  fixtures: CachedScheduleFixture[];
}

const COUNTRY_NAME_TO_CCODE: Record<string, string> = {
  brasil: 'BRA',
  brazil: 'BRA',
  bra: 'BRA',
  inglaterra: 'ENG',
  england: 'ENG',
  eng: 'ENG',
  espanha: 'ESP',
  spain: 'ESP',
  esp: 'ESP',
  alemanha: 'GER',
  germany: 'GER',
  ger: 'GER',
  italia: 'ITA',
  italy: 'ITA',
  ita: 'ITA',
  franca: 'FRA',
  france: 'FRA',
  fra: 'FRA',
  portugal: 'POR',
  por: 'POR',
  holanda: 'NED',
  netherlands: 'NED',
  ned: 'NED',
  argentina: 'ARG',
  arg: 'ARG',
  uruguai: 'URU',
  uruguay: 'URU',
  uru: 'URU',
  chile: 'CHI',
  chi: 'CHI',
  colombia: 'COL',
  col: 'COL',
  paraguai: 'PAR',
  paraguay: 'PAR',
  par: 'PAR',
  peru: 'PER',
  per: 'PER',
  equador: 'ECU',
  ecuador: 'ECU',
  ecu: 'ECU',
  bolivia: 'BOL',
  bol: 'BOL',
  'estados unidos': 'USA',
  usa: 'USA',
  mls: 'USA',
  mexico: 'MEX',
  mex: 'MEX',
  canada: 'CAN',
  can: 'CAN',
  'arabia saudita': 'SAU',
  'saudi arabia': 'SAU',
  sau: 'SAU',
  ksa: 'SAU',
  catar: 'QAT',
  qatar: 'QAT',
  qat: 'QAT',
  uae: 'UAE',
  turquia: 'TUR',
  turkey: 'TUR',
  tur: 'TUR',
  russia: 'RUS',
  rus: 'RUS',
  ucrania: 'UKR',
  ukraine: 'UKR',
  ukr: 'UKR',
  escocia: 'SCO',
  scotland: 'SCO',
  sco: 'SCO',
  irlanda: 'IRL',
  ireland: 'IRL',
  irl: 'IRL',
  dinamarca: 'DEN',
  denmark: 'DEN',
  den: 'DEN',
  suecia: 'SWE',
  sweden: 'SWE',
  swe: 'SWE',
  noruega: 'NOR',
  norway: 'NOR',
  nor: 'NOR',
  finlandia: 'FIN',
  finland: 'FIN',
  fin: 'FIN',
  islandia: 'ISL',
  iceland: 'ISL',
  isl: 'ISL',
  polonia: 'POL',
  poland: 'POL',
  pol: 'POL',
  hungria: 'HUN',
  hungary: 'HUN',
  hun: 'HUN',
  eslovaquia: 'SVK',
  slovakia: 'SVK',
  svk: 'SVK',
  'republica tcheca': 'CZE',
  czechia: 'CZE',
  cze: 'CZE',
  croacia: 'CRO',
  croatia: 'CRO',
  cro: 'CRO',
  servia: 'SRB',
  serbia: 'SRB',
  srb: 'SRB',
  romenia: 'ROU',
  romania: 'ROU',
  rou: 'ROU',
  bulgaria: 'BUL',
  bul: 'BUL',
  'macedonia do norte': 'MKD',
  mkd: 'MKD',
  suica: 'SUI',
  switzerland: 'SUI',
  sui: 'SUI',
  belgica: 'BEL',
  belgium: 'BEL',
  bel: 'BEL',
  austria: 'AUT',
  aut: 'AUT',
  grecia: 'GRE',
  greece: 'GRE',
  gre: 'GRE',
  chipre: 'CYP',
  cyprus: 'CYP',
  cyp: 'CYP',
  egito: 'EGY',
  egypt: 'EGY',
  egy: 'EGY',
  marrocos: 'MAR',
  morocco: 'MAR',
  mar: 'MAR',
  'africa do sul': 'RSA',
  'south africa': 'RSA',
  rsa: 'RSA',
  zaf: 'RSA',
  china: 'CHN',
  chn: 'CHN',
  japao: 'JPN',
  japan: 'JPN',
  jpn: 'JPN',
  'coreia do sul': 'KOR',
  'south korea': 'KOR',
  kor: 'KOR',
  australia: 'AUS',
  aus: 'AUS',
  bangladesh: 'BAN',
  ban: 'BAN',
  iraque: 'IRQ',
  iraq: 'IRQ',
  irq: 'IRQ',
};

function resolveCountryCcodeFromName(countryName?: string): string | undefined {
  if (!countryName) return undefined;
  const norm = countryName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  if (COUNTRY_NAME_TO_CCODE[norm]) return COUNTRY_NAME_TO_CCODE[norm];
  if (/^[a-z]{3}$/i.test(countryName.trim())) {
    const up = countryName.trim().toUpperCase();
    if (up === 'KSA') return 'SAU';
    if (up === 'ZAF') return 'RSA';
    return up;
  }
  return undefined;
}

function disambiguateLeagueName(rawName: string, ccode: string): string {
  if (rawName === 'Premier League' && ccode !== 'ENG') {
    if (ccode === 'RUS') return 'Russian Premier League';
    if (ccode === 'EGY') return 'Egyptian Premier League';
    if (ccode === 'RSA' || ccode === 'ZAF') return 'Premier Soccer League';
    if (ccode === 'CAN') return 'Canadian Premier League';
    if (ccode && ccode !== 'INT') return `Premier League (${ccode})`;
  }
  return rawName;
}

const scheduleCachePath = path.join(process.cwd(), 'server', 'favoriteScheduleCache.json');
const favoriteScheduleCache = new Map<number, TeamScheduleCacheEntry>();
const scheduleMatchIndexById = new Map<string, CachedScheduleFixture>();
let leagueCcodeMapCache: { map: Map<number, string>; loadedAt: number } | null = null;
let scheduleSaveTimer: NodeJS.Timeout | null = null;
let backgroundRefreshRunning = false;

function indexFixturesInLookup(fixtures: CachedScheduleFixture[]) {
  for (const fx of fixtures) {
    if (fx.id) {
      scheduleMatchIndexById.set(String(fx.id), fx);
    }
  }
}

try {
  if (fs.existsSync(scheduleCachePath)) {
    const raw = JSON.parse(fs.readFileSync(scheduleCachePath, 'utf-8'));
    if (raw && typeof raw === 'object') {
      for (const [k, entry] of Object.entries(raw)) {
        const teamId = Number(k);
        const e = entry as TeamScheduleCacheEntry;
        if (teamId > 0 && e && Array.isArray(e.fixtures)) {
          favoriteScheduleCache.set(teamId, e);
          indexFixturesInLookup(e.fixtures);
        }
      }
      console.log(`[FotMob Schedule Cache] Loaded ${favoriteScheduleCache.size} favorite clubs from disk`);
    }
  }
} catch (err) {
  console.warn('[FotMob Schedule Cache] Could not load disk cache:', err);
}

function saveScheduleCacheDebounced() {
  if (scheduleSaveTimer) clearTimeout(scheduleSaveTimer);
  scheduleSaveTimer = setTimeout(() => {
    try {
      const obj: Record<string, TeamScheduleCacheEntry> = {};
      for (const [k, v] of favoriteScheduleCache.entries()) {
        obj[String(k)] = v;
      }
      fs.writeFileSync(scheduleCachePath, JSON.stringify(obj), 'utf-8');
    } catch (err) {
      console.warn('[FotMob Schedule Cache] Could not write disk cache:', err);
    }
  }, 1500);
}

async function getLeagueCcodeMap(): Promise<Map<number, string>> {
  if (leagueCcodeMapCache && Date.now() - leagueCcodeMapCache.loadedAt < 30 * 60 * 1000) {
    return leagueCcodeMapCache.map;
  }
  const map = new Map<number, string>();
  try {
    const allLeagues = await scrapeFotMobAllLeagues('pt-BR');
    if (allLeagues) {
      for (const pop of allLeagues.popular || []) {
        if (pop.id && pop.ccode) map.set(Number(pop.id), String(pop.ccode).toUpperCase());
      }
      for (const intGrp of allLeagues.international || []) {
        const ccode = String(intGrp.ccode || 'INT').toUpperCase();
        for (const l of intGrp.leagues || []) {
          if (l.id) map.set(Number(l.id), ccode);
        }
      }
      for (const c of allLeagues.countries || []) {
        const ccode = String(c.ccode || 'INT').toUpperCase();
        for (const l of c.leagues || []) {
          if (l.id) map.set(Number(l.id), ccode);
        }
      }
    }
  } catch {
    // Non-blocking
  }
  leagueCcodeMapCache = { map, loadedAt: Date.now() };
  return map;
}

function parseAllScheduleFixturesFromTeamPayload(
  teamData: any,
  club: { id: number; name?: string; country?: string },
  leagueCcodeMap: Map<number, string>
): CachedScheduleFixture[] {
  const rawFixtures =
    teamData?.fixtures?.allFixtures?.fixtures ||
    teamData?.fixtures?.allFixtures ||
    teamData?.fixtures?.fixtures ||
    teamData?.fixtures ||
    [];

  if (!Array.isArray(rawFixtures) || rawFixtures.length === 0) return [];

  const clubCcode =
    resolveCountryCcodeFromName(club.country) ||
    resolveCountryCcodeFromName(teamData?.details?.country) ||
    'INT';

  const mapped: CachedScheduleFixture[] = [];

  for (const f of rawFixtures) {
    if (!f) continue;
    const utcTime = f.status?.utcTime;
    const brDateTime = formatUtcToBrasiliaDateTime(utcTime);
    if (!brDateTime) continue;

    const status = extractFotMobStatus(f.status);
    const team1Name = f.home?.longName || f.home?.name || 'Time Mandante';
    const team2Name = f.away?.longName || f.away?.name || f.opponent?.name || 'Time Visitante';
    const rawLeagueName = f.tournament?.name || 'Liga';

    if (isNonMaleProMatch(rawLeagueName, team1Name, team2Name)) {
      continue;
    }

    const leagueId = f.tournament?.leagueId ? Number(f.tournament.leagueId) : undefined;
    const isContinentalCup =
      /champions league|europa league|conference league|libertadores|sudamericana|recopa|nations league|world cup|mundial|afc|caf|concacaf|copa america/i.test(
        rawLeagueName
      );
    const ccode =
      (leagueId && leagueCcodeMap.get(leagueId)) ||
      (isContinentalCup ? 'INT' : clubCcode) ||
      'INT';

    const leagueName = disambiguateLeagueName(rawLeagueName, ccode);

    let score: { ft: [number, number] } | null = null;
    if (status !== 'scheduled' && status !== 'cancelled' && status !== 'postponed') {
      if (typeof f.status?.scoreStr === 'string') {
        const parts = f.status.scoreStr.split(/\s*[-:×x]\s*/);
        if (parts.length === 2) {
          const h = parseInt(parts[0], 10);
          const a = parseInt(parts[1], 10);
          if (!isNaN(h) && !isNaN(a)) {
            score = { ft: [h, a] };
          }
        }
      }
      if (!score && typeof f.home?.score === 'number' && typeof f.away?.score === 'number') {
        score = { ft: [Number(f.home.score), Number(f.away.score)] };
      }
    }

    const matchIdStr = f.id ? String(f.id) : `${brDateTime.date}-${team1Name}-${team2Name}`;
    const shortReason = f.status?.reason?.short;

    mapped.push({
      id: matchIdStr,
      round: f.roundName || f.tournamentStage || shortReason || 'Rodada',
      date: brDateTime.date,
      time: brDateTime.time,
      utcTime: utcTime || undefined,
      utcTs: brDateTime.timestampMs,
      team1: team1Name,
      team2: team2Name,
      team1Id: f.home?.id ? Number(f.home.id) : undefined,
      team2Id: f.away?.id ? Number(f.away.id) : f.opponent?.id ? Number(f.opponent.id) : undefined,
      score,
      status,
      liveMinute: f.status?.liveTime?.short || (shortReason && shortReason !== 'FT' ? shortReason : undefined),
      stadium: f.status?.stadium || undefined,
      leagueId,
      leagueName,
      countryCcode: ccode,
      fotmobPageUrl: f.pageUrl || undefined,
      isCup: isCupCompetition(leagueName, leagueId),
    });
  }

  return mapped;
}

async function fetchSingleTeamSchedule(
  club: { id: number; name?: string; country?: string },
  leagueCcodeMap: Map<number, string>
): Promise<TeamScheduleCacheEntry | null> {
  const teamId = Number(club.id);
  if (!teamId || teamId <= 0) return null;

  const candidateUrls = [
    `https://www.fotmob.com/pt-BR/teams/${teamId}/fixtures/team`,
    `https://www.fotmob.com/pt-BR/teams/${teamId}/overview`,
  ];

  for (const url of candidateUrls) {
    try {
      const res = await fetchWithTimeout(url, { headers: HEADERS }, 6500);
      if (!res.ok) continue;

      const html = await res.text();
      const nextMatch = html.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/);
      if (!nextMatch || !nextMatch[1]) continue;

      const nextData = JSON.parse(nextMatch[1]);
      const pp = nextData.props?.pageProps;
      if (!pp) continue;

      const teamData = pp?.fallback ? (Object.values(pp.fallback)[0] as any) : pp;
      const fixtures = parseAllScheduleFixturesFromTeamPayload(teamData, club, leagueCcodeMap);
      const resolvedName = teamData?.details?.name || club.name || `Team ${teamId}`;

      const entry: TeamScheduleCacheEntry = {
        fetchedAt: Date.now(),
        teamId,
        teamName: resolvedName,
        country: club.country || teamData?.details?.country,
        fixtures,
      };
      favoriteScheduleCache.set(teamId, entry);
      indexFixturesInLookup(fixtures);

      // Also keep team-fixtures memory cache warm so sequence emojis load instantly
      const pastParsed = parseFixturesPayload(teamData, teamId, resolvedName);
      if (pastParsed) {
        memoryCache.set(`fotmob:team-fixtures:${teamId}`, { data: pastParsed, timestamp: Date.now() });
      }

      return entry;
    } catch {
      // Try next candidate URL
    }
  }
  return null;
}

async function refreshClubsBatch(
  clubs: Array<{ id: number; name: string; country?: string }>,
  leagueCcodeMap: Map<number, string>,
  concurrency = 25
) {
  for (let i = 0; i < clubs.length; i += concurrency) {
    const chunk = clubs.slice(i, i + concurrency);
    await Promise.all(chunk.map((club) => fetchSingleTeamSchedule(club, leagueCcodeMap)));
  }
  saveScheduleCacheDebounced();
}

async function getFavoriteClubsListForSchedule(): Promise<Array<{ id: number; name: string; country?: string }>> {
  try {
    const shared = await fetchSharedFavorites();
    if (Array.isArray(shared) && shared.length > 0) {
      const seen = new Set<number>();
      const out: Array<{ id: number; name: string; country?: string }> = [];
      for (const c of shared) {
        const id = Number(c?.id);
        if (id > 0 && !seen.has(id)) {
          seen.add(id);
          out.push({ id, name: c.name || '', country: c.country || '' });
        }
      }
      if (out.length > 0) return out;
    }
  } catch {
    // Fallback to static list
  }
  return USER_FAVORITE_CLUBS_DATA.map((c) => ({ id: c.id, name: c.name, country: c.country }));
}

async function getMatchesFromFavoriteClubs(isoDate: string, forceRefresh = false): Promise<any[]> {
  const [clubs, leagueCcodeMap] = await Promise.all([
    getFavoriteClubsListForSchedule(),
    getLeagueCcodeMap(),
  ]);

  const now = Date.now();
  const todayIso = getBrasiliaTodayStr();

  const syncRefreshList: Array<{ id: number; name: string; country?: string }> = [];
  const bgRefreshList: Array<{ id: number; name: string; country?: string }> = [];

  for (const club of clubs) {
    const cached = favoriteScheduleCache.get(club.id);
    if (!cached) {
      syncRefreshList.push(club);
      continue;
    }

    const age = now - cached.fetchedAt;
    const hasMatchOnTarget = cached.fixtures.some((f) => f.date === isoDate);
    const hasLiveOrActiveToday = cached.fixtures.some(
      (f) =>
        f.status === 'live' ||
        (f.date === todayIso && f.status === 'scheduled' && f.utcTs <= now + 30 * 60 * 1000) ||
        (f.date < todayIso && f.status === 'scheduled')
    );

    if (forceRefresh && (hasMatchOnTarget || age > 5 * 60 * 1000)) {
      syncRefreshList.push(club);
    } else if (hasLiveOrActiveToday && age > 90 * 1000) {
      syncRefreshList.push(club);
    } else if (hasMatchOnTarget && isoDate >= todayIso && age > 4 * 60 * 1000) {
      syncRefreshList.push(club);
    } else if (age > 45 * 60 * 1000) {
      bgRefreshList.push(club);
    }
  }

  if (syncRefreshList.length > 0) {
    await refreshClubsBatch(syncRefreshList, leagueCcodeMap, 25);
  }

  if (bgRefreshList.length > 0 && !backgroundRefreshRunning) {
    backgroundRefreshRunning = true;
    refreshClubsBatch(bgRefreshList, leagueCcodeMap, 15)
      .catch(() => {})
      .finally(() => {
        backgroundRefreshRunning = false;
      });
  }

  const mappedMatches: any[] = [];
  const seenMatchIds = new Set<string>();
  const seenFixtureKeys = new Set<string>();

  for (const club of clubs) {
    const entry = favoriteScheduleCache.get(club.id);
    if (!entry) continue;

    for (const fx of entry.fixtures) {
      if (fx.date !== isoDate) continue;
      if (fx.id && seenMatchIds.has(fx.id)) continue;

      const normPairKey = `${isoDate}|${[normalizeMatchTeamName(fx.team1), normalizeMatchTeamName(fx.team2)].sort().join('|')}`;
      if (seenFixtureKeys.has(normPairKey)) continue;

      if (fx.id) seenMatchIds.add(fx.id);
      seenFixtureKeys.add(normPairKey);

      mappedMatches.push({
        id: fx.id,
        round: fx.round,
        date: fx.date,
        time: fx.time,
        utcTime: fx.utcTime,
        team1: fx.team1,
        team2: fx.team2,
        team1Id: fx.team1Id,
        team2Id: fx.team2Id,
        score: fx.score,
        status: fx.status,
        liveMinute: fx.liveMinute,
        stadium: fx.stadium,
        leagueId: fx.leagueId,
        leagueName: fx.leagueName,
        countryCcode: fx.countryCcode,
        fotmobPageUrl: fx.fotmobPageUrl,
        isCup: fx.isCup,
      });
    }
  }

  return mappedMatches;
}

export async function scrapeFotMobTodayMatches() {
  const cacheKey = 'fotmob:today-matches';
  const cached = memoryCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < 60 * 1000) {
    return cached.data;
  }

  try {
    const todayStr = getBrasiliaTodayStr();
    const dayMatches = await scrapeFotMobMatchesByDate(todayStr, false);
    const liveMatches = (dayMatches || []).map((m: any) => ({
      id: m.id,
      league: m.leagueName,
      country: m.countryCcode,
      home: m.team1,
      away: m.team2,
      score: m.score?.ft ? `${m.score.ft[0]} - ${m.score.ft[1]}` : '0 - 0',
      started: m.status === 'live' || m.status === 'finished',
      finished: m.status === 'finished',
      liveMinute: m.liveMinute,
      pageUrl: m.fotmobPageUrl,
    }));

    memoryCache.set(cacheKey, { data: liveMatches, timestamp: Date.now() });
    return liveMatches;
  } catch (e) {
    console.error('[FotMob Scraper] Failed to build today matches:', e);
    return [];
  }
}

export async function scrapeFotMobMatchesByDate(dateStr: string, forceRefresh = false): Promise<any[]> {
  const isoDate = normalizeDateStr(dateStr) || getBrasiliaTodayStr();
  const cleanDate = isoDate.replace(/-/g, ''); // YYYYMMDD
  const cacheKey = `fotmob:matches-by-date:${cleanDate}`;
  const cached = memoryCache.get(cacheKey);
  const todayIso = getBrasiliaTodayStr();
  const isPastDate = isoDate < todayIso;
  const hasUnsettledCached =
    Array.isArray(cached?.data) &&
    cached.data.some((m: any) => m.status === 'live' || m.status === 'scheduled' || m.status === 'postponed');
  const cacheTTL = isPastDate && !hasUnsettledCached ? 12 * 60 * 60 * 1000 : 90 * 1000;
  if (!forceRefresh && cached && Array.isArray(cached.data) && cached.data.length > 0 && Date.now() - cached.timestamp < cacheTTL) {
    return cached.data;
  }

  // Deduplicate concurrent in-flight requests for the same date (bypassed when forceRefresh is true)
  if (!forceRefresh && inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey)!;
  }

  const fetchPromise = (async () => {
    const apiPath = `/api/data/matches?date=${cleanDate}&timezone=America%2FSao_Paulo&locale=pt-BR`;
    try {
      const res = await fetchFotMobApi(apiPath, 5000);
      if (res.ok) {
        const data = await res.json();
        const leagues = data.leagues || [];

        const mappedMatches: any[] = [];
        const seenMatchIds = new Set<string>();
        const seenFixtureKeys = new Set<string>();
        for (const l of leagues) {
          let leagueName = l.name || 'Liga';
          const ccode = l.ccode || 'INT';
          const leagueId = l.id || l.primaryId;

          leagueName = disambiguateLeagueName(leagueName, ccode);

          for (const m of l.matches || []) {
            const matchIdStr = m.id ? String(m.id) : '';
            if (matchIdStr && seenMatchIds.has(matchIdStr)) {
              continue;
            }

            const status = extractFotMobStatus(m.status);

            let score = null;
            if (status !== 'scheduled' && status !== 'cancelled' && status !== 'postponed') {
              if (m.status?.scoreStr) {
                const parts = m.status.scoreStr.split(/\s*[-:×x]\s*/);
                if (parts.length === 2) {
                  const h = parseInt(parts[0], 10);
                  const a = parseInt(parts[1], 10);
                  if (!isNaN(h) && !isNaN(a)) {
                    score = { ft: [h, a] };
                  }
                }
              }
              if (!score && m.home?.score !== undefined && m.away?.score !== undefined) {
                const h = Number(m.home.score);
                const a = Number(m.away.score);
                if (!isNaN(h) && !isNaN(a)) {
                  score = { ft: [h, a] };
                }
              }
            }

            // Convert official utcTime strictly to America/Sao_Paulo (GMT-3)
            const brDateTime = formatUtcToBrasiliaDateTime(m.status?.utcTime);
            if (brDateTime?.date && brDateTime.date !== isoDate) {
              continue;
            }

            let time = brDateTime?.time || '16:00';
            if (!brDateTime && m.time) {
              const parts = String(m.time).split(' ');
              time = parts.length > 1 ? parts[1] : String(m.time);
            }

            const team1Name = m.home?.longName || m.home?.name || 'Time Mandante';
            const team2Name = m.away?.longName || m.away?.name || 'Time Visitante';

            if (isNonMaleProMatch(leagueName, team1Name, team2Name)) {
              continue;
            }

            const normPairKey = `${isoDate}|${[normalizeMatchTeamName(team1Name), normalizeMatchTeamName(team2Name)].sort().join('|')}`;
            if (seenFixtureKeys.has(normPairKey)) {
              continue;
            }
            seenFixtureKeys.add(normPairKey);
            if (matchIdStr) seenMatchIds.add(matchIdStr);

            mappedMatches.push({
              id: matchIdStr || `${isoDate}-${team1Name}-${team2Name}`,
              round: m.roundName || m.tournamentStage || m.status?.reason?.short || 'Rodada',
              date: isoDate,
              time,
              utcTime: m.status?.utcTime || undefined,
              team1: team1Name,
              team2: team2Name,
              team1Id: m.home?.id,
              team2Id: m.away?.id,
              score,
              status,
              liveMinute: m.status?.liveTime?.short || (m.status?.reason?.short !== 'FT' ? m.status?.reason?.short : undefined),
              stadium: m.status?.stadium || undefined,
              leagueId,
              leagueName,
              countryCcode: ccode,
              fotmobPageUrl: m.pageUrl,
              isCup: isCupCompetition(leagueName, leagueId),
            });
          }
        }

        if (mappedMatches.length > 0) {
          memoryCache.set(cacheKey, { data: mappedMatches, timestamp: Date.now() });
          return mappedMatches;
        }
      }
    } catch {
      // Fall through to favorite-clubs SSR schedule aggregator
    }

    // Fallback: Synthesize complete schedule for this date directly from favorite clubs' FotMob team fixture pages
    try {
      const aggMatches = await getMatchesFromFavoriteClubs(isoDate, forceRefresh);
      if (aggMatches.length > 0) {
        memoryCache.set(cacheKey, { data: aggMatches, timestamp: Date.now() });
      }
      return aggMatches;
    } catch (err) {
      if (cached && cached.data) {
        return cached.data;
      }
      return [];
    }
  })();

  if (!forceRefresh) {
    inFlightRequests.set(cacheKey, fetchPromise);
  }
  try {
    return await fetchPromise;
  } finally {
    if (!forceRefresh) {
      inFlightRequests.delete(cacheKey);
    }
  }
}

export async function scrapeFotMobMatchById(matchId: string, forceRefresh = false): Promise<any | null> {
  const cleanId = String(matchId || '').trim();
  if (!/^\d+$/.test(cleanId)) return null;

  const cacheKey = `fotmob:match-by-id:${cleanId}`;
  const cached = memoryCache.get(cacheKey);
  if (!forceRefresh && cached) {
    const isTerminal =
      cached.data?.status === 'finished' || cached.data?.status === 'cancelled';
    const ttl = isTerminal ? 12 * 60 * 60 * 1000 : 2 * 60 * 1000;
    if (Date.now() - cached.timestamp < ttl) {
      return cached.data;
    }
  }

  if (inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey)!;
  }

  const fetchPromise = (async () => {
    const apiPath = `/api/data/matchDetails?matchId=${cleanId}`;
    try {
      const res = await fetchFotMobApi(apiPath, 5000);
      if (res.ok) {
        const data = await res.json();
        const header = data?.header || {};
        const general = data?.general || {};
        const st = header.status || {};
        const teams = Array.isArray(header.teams) ? header.teams : [];
        const home = teams[0] || general.homeTeam || {};
        const away = teams[1] || general.awayTeam || {};

        const status = extractFotMobStatus(st);

        let score: { ft: [number, number] } | null = null;
        if (status === 'live' || status === 'finished') {
          if (typeof st?.scoreStr === 'string') {
            const parts = st.scoreStr.split(/\s*[-:×x]\s*/);
            if (parts.length === 2) {
              const h = parseInt(parts[0], 10);
              const a = parseInt(parts[1], 10);
              if (!isNaN(h) && !isNaN(a)) {
                score = { ft: [h, a] };
              }
            }
          }
          if (!score && typeof home?.score === 'number' && typeof away?.score === 'number') {
            score = { ft: [Number(home.score), Number(away.score)] };
          }
        }

        const utcTime = st?.utcTime || general?.matchTimeUTCDate;
        const brDateTime = formatUtcToBrasiliaDateTime(utcTime);
        const date = brDateTime?.date || '';
        const time = brDateTime?.time || '16:00';

        const mapped = {
          id: cleanId,
          date,
          time,
          utcTime: utcTime || undefined,
          team1: home?.name || 'Time Mandante',
          team2: away?.name || 'Time Visitante',
          team1Id: home?.id ? Number(home.id) : undefined,
          team2Id: away?.id ? Number(away.id) : undefined,
          score,
          status,
          liveMinute: st?.liveTime?.short || undefined,
          leagueId: general?.leagueId ? Number(general.leagueId) : undefined,
          leagueName: general?.leagueName || 'Liga',
          round: general?.matchRound ? String(general.matchRound) : undefined,
        };

        memoryCache.set(cacheKey, { data: mapped, timestamp: Date.now() });
        return mapped;
      }
    } catch {
      // Fall through to HTML / schedule lookup
    }

    // Fallback: Look up match in favoriteScheduleCache & scrape HTML page if available
    const indexed = scheduleMatchIndexById.get(cleanId);
    if (indexed) {
      if (
        indexed.fotmobPageUrl &&
        (forceRefresh || (indexed.status !== 'finished' && indexed.status !== 'cancelled'))
      ) {
        try {
          const cleanPath = indexed.fotmobPageUrl.startsWith('/')
            ? indexed.fotmobPageUrl
            : `/${indexed.fotmobPageUrl}`;
          const htmlRes = await fetchWithTimeout(`https://www.fotmob.com/pt-BR${cleanPath}`, { headers: HEADERS }, 5500);
          if (htmlRes.ok) {
            const html = await htmlRes.text();
            const nd = html.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/);
            if (nd?.[1]) {
              const j = JSON.parse(nd[1]);
              const pp = j.props?.pageProps;
              const header = pp?.header || {};
              const general = pp?.general || {};
              const st = header.status || {};
              const teams = Array.isArray(header.teams) ? header.teams : [];
              const home = teams[0] || general.homeTeam || {};
              const away = teams[1] || general.awayTeam || {};
              const status = extractFotMobStatus(st);
              let score: { ft: [number, number] } | null = null;
              if (status === 'live' || status === 'finished') {
                if (typeof st?.scoreStr === 'string') {
                  const parts = st.scoreStr.split(/\s*[-:×x]\s*/);
                  if (parts.length === 2) {
                    const h = parseInt(parts[0], 10);
                    const a = parseInt(parts[1], 10);
                    if (!isNaN(h) && !isNaN(a)) score = { ft: [h, a] };
                  }
                }
                if (!score && typeof home?.score === 'number' && typeof away?.score === 'number') {
                  score = { ft: [Number(home.score), Number(away.score)] };
                }
              }
              const utcTime = st?.utcTime || general?.matchTimeUTCDate || indexed.utcTime;
              const brDateTime = formatUtcToBrasiliaDateTime(utcTime);
              const mapped = {
                id: cleanId,
                date: brDateTime?.date || indexed.date,
                time: brDateTime?.time || indexed.time,
                utcTime,
                team1: home?.name || indexed.team1,
                team2: away?.name || indexed.team2,
                team1Id: home?.id ? Number(home.id) : indexed.team1Id,
                team2Id: away?.id ? Number(away.id) : indexed.team2Id,
                score,
                status,
                liveMinute: st?.liveTime?.short || indexed.liveMinute,
                leagueId: general?.leagueId ? Number(general.leagueId) : indexed.leagueId,
                leagueName: general?.leagueName || indexed.leagueName,
                round: general?.matchRound ? String(general.matchRound) : indexed.round,
              };
              memoryCache.set(cacheKey, { data: mapped, timestamp: Date.now() });
              return mapped;
            }
          }
        } catch {
          // Fall back to indexed entry
        }
      }

      const fallbackMapped = {
        id: cleanId,
        date: indexed.date,
        time: indexed.time,
        utcTime: indexed.utcTime,
        team1: indexed.team1,
        team2: indexed.team2,
        team1Id: indexed.team1Id,
        team2Id: indexed.team2Id,
        score: indexed.score,
        status: indexed.status,
        liveMinute: indexed.liveMinute,
        leagueId: indexed.leagueId,
        leagueName: indexed.leagueName,
        round: indexed.round,
      };
      memoryCache.set(cacheKey, { data: fallbackMapped, timestamp: Date.now() });
      return fallbackMapped;
    }

    return cached?.data || null;
  })();

  inFlightRequests.set(cacheKey, fetchPromise);
  try {
    return await fetchPromise;
  } finally {
    inFlightRequests.delete(cacheKey);
  }
}

export interface SidebarLeagueMethodInfo {
  ccode: string;
  leagueId: number;
  leagueName: string;
  round: string | null;
  count: number;
  hasMethodMatches: boolean;
  updatedAt: number;
}

const SIDEBAR_METHOD_CACHE_FILE = path.join(process.cwd(), 'server', '.cache-sidebar-method-status.json');
const SIDEBAR_METHOD_CACHE_VERSION = 2;
const SIDEBAR_METHOD_TTL_MS = 30 * 60 * 1000;

let sidebarCountryMethodMap: Record<string, SidebarLeagueMethodInfo> = {};
let sidebarLeagueMethodMap: Record<number, SidebarLeagueMethodInfo> = {};
let sidebarMethodLastScanAt = 0;
let sidebarMethodScanning = false;
let sidebarMethodTotal = 0;
let sidebarMethodScanned = 0;

// Load persisted sidebar method cache on startup if present and matching current algorithm version
try {
  if (fs.existsSync(SIDEBAR_METHOD_CACHE_FILE)) {
    const raw = fs.readFileSync(SIDEBAR_METHOD_CACHE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.version === SIDEBAR_METHOD_CACHE_VERSION) {
      sidebarCountryMethodMap = parsed.byCountry || {};
      sidebarLeagueMethodMap = parsed.byLeagueId || {};
      sidebarMethodLastScanAt = Number(parsed.lastScanAt || 0);
    }
  }
} catch {
  // Ignore corrupt cache file
}

function persistSidebarMethodCache() {
  try {
    fs.writeFileSync(
      SIDEBAR_METHOD_CACHE_FILE,
      JSON.stringify({
        version: SIDEBAR_METHOD_CACHE_VERSION,
        lastScanAt: sidebarMethodLastScanAt,
        byCountry: sidebarCountryMethodMap,
        byLeagueId: sidebarLeagueMethodMap,
      }),
      'utf8'
    );
  } catch {
    // Non-fatal
  }
}

function getCachedTeamRawMatchesForMatches(matches: any[]): Record<string | number, any[]> {
  const rawMap: Record<string | number, any[]> = {};
  const seenIds = new Set<number>();

  for (const m of matches || []) {
    for (const tId of [m?.team1Id, m?.team2Id]) {
      const numId = Number(tId);
      if (!numId || numId <= 0 || seenIds.has(numId)) continue;
      seenIds.add(numId);

      const mem = memoryCache.get(`fotmob:team-fixtures:${numId}`);
      if (mem?.data?.pastMatches?.length) {
        rawMap[numId] = mem.data.pastMatches;
        continue;
      }

      const sched = favoriteScheduleCache.get(numId);
      if (sched?.fixtures?.length) {
        const finished = sched.fixtures
          .filter((fx) => fx.status === 'finished' && fx.score?.ft && fx.score.ft.length === 2)
          .sort((a, b) => (b.utcTs || 0) - (a.utcTs || 0))
          .slice(0, 20)
          .map((fx) => {
            const [hs, as] = fx.score!.ft;
            const isHome = fx.team1Id === numId;
            return {
              id: fx.id,
              date: fx.date,
              time: fx.time,
              homeTeam: fx.team1,
              homeId: fx.team1Id,
              awayTeam: fx.team2,
              awayId: fx.team2Id,
              homeScore: hs,
              awayScore: as,
              competition: fx.leagueName,
              isCup: fx.isCup,
              isHome,
            };
          });
        if (finished.length > 0) {
          rawMap[numId] = finished;
        }
      }
    }
  }

  return rawMap;
}

export function recordLeagueMethodStatus(
  leagueId: number,
  leagueName: string,
  matches: any[],
  ccode?: string
): SidebarLeagueMethodInfo {
  const cachedRaw = getCachedTeamRawMatchesForMatches(matches || []);
  const summary = evaluateLeagueIndividualMethod(matches || [], cachedRaw, 5);
  const existing = sidebarLeagueMethodMap[leagueId];
  const resolvedCcode = ccode || existing?.ccode || '';
  const info: SidebarLeagueMethodInfo = {
    ccode: resolvedCcode,
    leagueId,
    leagueName,
    round: summary.currentActiveRound,
    count: summary.activeRoundCount,
    hasMethodMatches: summary.activeRoundCount > 0,
    updatedAt: Date.now(),
  };
  sidebarLeagueMethodMap[leagueId] = info;
  if (resolvedCcode) {
    sidebarCountryMethodMap[resolvedCcode] = info;
  }
  return info;
}

async function runSidebarMethodScanInBackground() {
  if (sidebarMethodScanning) return;
  sidebarMethodScanning = true;
  try {
    const allLeagues = await scrapeFotMobAllLeagues('pt-BR');
    const countries = allLeagues?.countries || [];
    const targets = countries
      .filter((c) => c.leagues && c.leagues.length > 0)
      .map((c) => ({
        ccode: c.ccode,
        league: c.leagues[0],
      }));

    sidebarMethodTotal = targets.length;
    sidebarMethodScanned = 0;

    const batchSize = 8;
    for (let i = 0; i < targets.length; i += batchSize) {
      const chunk = targets.slice(i, i + batchSize);
      await Promise.all(
        chunk.map(async ({ ccode, league }) => {
          try {
            const existing = sidebarCountryMethodMap[ccode];
            if (existing && Date.now() - existing.updatedAt < SIDEBAR_METHOD_TTL_MS) {
              sidebarMethodScanned++;
              return;
            }
            const data = await scrapeFotMobLeague(league.id, league.pageUrl || league.slug || 'overview');
            if (data) {
              recordLeagueMethodStatus(league.id, data.name || league.name, data.matches || [], ccode);
            }
          } catch {
            // Skip single country failure
          } finally {
            sidebarMethodScanned++;
          }
        })
      );
      if (i % (batchSize * 2) === 0) {
        persistSidebarMethodCache();
      }
    }

    sidebarMethodLastScanAt = Date.now();
    persistSidebarMethodCache();
  } catch (err) {
    console.warn('[FotMob Scraper] Background sidebar method scan error:', err);
  } finally {
    sidebarMethodScanning = false;
  }
}

export async function getSidebarMethodStatus(forceRefresh = false) {
  const isStale =
    forceRefresh ||
    Object.keys(sidebarCountryMethodMap).length === 0 ||
    Date.now() - sidebarMethodLastScanAt > SIDEBAR_METHOD_TTL_MS;

  if (isStale && !sidebarMethodScanning) {
    if (forceRefresh) {
      sidebarCountryMethodMap = {};
    }
    // Kick off non-blocking background scan
    runSidebarMethodScanInBackground().catch(() => {});
  }

  return {
    byCountry: sidebarCountryMethodMap,
    byLeagueId: sidebarLeagueMethodMap,
    isScanning: sidebarMethodScanning,
    scannedCount: sidebarMethodScanned,
    totalCount: sidebarMethodTotal,
    lastScanAt: sidebarMethodLastScanAt,
  };
}



