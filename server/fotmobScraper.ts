// FotMob Real-Time Live Scraper / Web Scraping Engine
// Crawls official Opta & FotMob data directly from https://www.fotmob.com/pt-BR

import crypto from 'crypto';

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
    status: 'finished' | 'live' | 'scheduled' | 'postponed' | 'halftime';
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

async function fetchFotMobApi(pathAndQuery: string, timeoutMs = 6000): Promise<Response> {
  if (fotmobXmasConfig.fetchedAt === 0) {
    await refreshFotMobXmasConfig(false);
  }
  const normalizedPath = pathAndQuery.startsWith('/') ? pathAndQuery : `/${pathAndQuery}`;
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

      const mapRow = (t: any, index: number) => {
        const scores = (t.scoresStr || '').split('-');
        const gf = parseInt(scores[0]) || (typeof t.gf === 'number' ? t.gf : 0);
        const ga = parseInt(scores[1]) || (typeof t.ga === 'number' ? t.ga : 0);

        const form: ('W' | 'D' | 'L')[] = Array.isArray(t.ongoing)
          ? t.ongoing.map((f: any) => (f.result === 'win' || f.result === 'W' ? 'W' : f.result === 'draw' || f.result === 'D' ? 'D' : 'L'))
          : ['W', 'D', 'W', 'W', 'D'];

        return {
          rank: t.idx || index + 1,
          team: t.name || `Time ${index + 1}`,
          teamId: t.id || undefined,
          played: t.played || 0,
          won: t.wins || 0,
          drawn: t.draws || 0,
          lost: t.losses || 0,
          goalsFor: gf,
          goalsAgainst: ga,
          goalDiff: typeof t.goalConDiff === 'number' ? t.goalConDiff : (typeof t.gd === 'number' ? t.gd : gf - ga),
          points: typeof t.pts === 'number' ? t.pts : 0,
          form: form.slice(-5),
          home: {
            played: Math.round((t.played || 0) / 2),
            won: Math.round((t.wins || 0) / 2),
            drawn: Math.round((t.draws || 0) / 2),
            lost: Math.round((t.losses || 0) / 2),
            goalsFor: Math.round(gf / 2),
            goalsAgainst: Math.round(ga / 2),
            points: Math.round((t.pts || 0) / 2),
          },
          away: {
            played: Math.floor((t.played || 0) / 2),
            won: Math.floor((t.wins || 0) / 2),
            drawn: Math.floor((t.draws || 0) / 2),
            lost: Math.floor((t.losses || 0) / 2),
            goalsFor: Math.floor(gf / 2),
            goalsAgainst: Math.floor(ga / 2),
            points: Math.floor((t.pts || 0) / 2),
          },
        };
      };

      // Standings Extraction
      const rawTable = pp.table?.[0]?.data?.table?.all || 
                       pp.table?.[0]?.data?.tables?.[0]?.table?.all || 
                       pp.overview?.table?.[0]?.data?.table?.all ||
                       fallbackObj?.table?.[0]?.data?.table?.all ||
                       [];

      // SubTables extraction for group-based or multi-table leagues (Argentina, MLS, Colombia, etc.)
      const subTables: Array<{ groupName: string; standings: any[] }> = [];
      const tablesContainer = pp.table?.[0]?.data?.tables || fallbackObj?.table?.[0]?.data?.tables;
      if (Array.isArray(tablesContainer) && tablesContainer.length > 0) {
        for (const group of tablesContainer) {
          const groupName = group.leagueName || group.tableName || group.header || 'Grupo';
          const groupRows = group.table?.all || group.all || [];
          if (Array.isArray(groupRows) && groupRows.length > 0) {
            subTables.push({
              groupName,
              standings: groupRows.map(mapRow),
            });
          }
        }
      }

      const table = rawTable.length > 0 
        ? rawTable.map(mapRow) 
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

      const matches = rawMatches.map((m: any, idx: number) => {
        let status: 'finished' | 'live' | 'scheduled' | 'postponed' | 'cancelled' | 'halftime' = 'scheduled';
        const shortReason = String(m.status?.reason?.short || '').toLowerCase();
        if (m.status?.cancelled || shortReason === 'canc' || shortReason === 'can' || shortReason === 'aband') {
          status = 'cancelled';
        } else if (shortReason === 'postp' || shortReason === 'adia' || shortReason === 'susp') {
          status = 'postponed';
        } else if (m.status?.finished || shortReason === 'ft' || shortReason === 'pen' || shortReason === 'aet') {
          status = 'finished';
        } else if (m.status?.started && !m.status?.finished) {
          status = 'live';
        }

        let score: { ft?: [number, number]; ht?: [number, number] } | null = null;
        if (status !== 'scheduled' && status !== 'cancelled' && status !== 'postponed') {
          if (m.status?.scoreStr) {
            const parts = m.status.scoreStr.split('-').map((s: string) => parseInt(s.trim()));
            if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
              score = { ft: [parts[0], parts[1]] };
            }
          } else if (typeof m.home?.score === 'number' && typeof m.away?.score === 'number') {
            score = { ft: [m.home.score, m.away.score] };
          }
        }

        const utcTime = m.status?.utcTime || '';
        const date = utcTime ? utcTime.split('T')[0] : '2026';
        const time = utcTime ? utcTime.split('T')[1]?.slice(0, 5) : '16:00';

        const roundNum = m.round || m.roundName || Math.floor(idx / 10) + 1;

        return {
          id: m.id ? String(m.id) : `fotmob-${leagueId}-${idx}`,
          round: typeof roundNum === 'number' || !isNaN(parseInt(roundNum)) ? `Rodada ${roundNum}` : String(roundNum),
          date,
          time,
          team1: m.home?.name || m.home?.shortName || 'Time Mandante',
          team2: m.away?.name || m.away?.shortName || 'Time Visitante',
          team1Id: m.home?.id || undefined,
          team2Id: m.away?.id || undefined,
          score,
          status,
          liveMinute: m.status?.liveTime?.short || m.status?.reason?.short || undefined,
          fotmobPageUrl: m.pageUrl || undefined,
          stadium: m.status?.stadium || undefined,
        };
      });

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

    const result = {
      matchId: header.teams?.[0]?.name ? `${header.teams[0].name}-vs-${header.teams[1]?.name}` : 'fotmob-match',
      tournament: header.tournament?.name || 'Competição',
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

      const shortReason = String(f.status?.reason?.short || '').toLowerCase().trim();
      const isCancelledOrPostponed =
        Boolean(f.status?.cancelled) ||
        ['canc', 'can', 'aband', 'postp', 'adia', 'susp', 'wo', 'awd'].includes(shortReason);
      if (isCancelledOrPostponed) continue;

      const isFinished = Boolean(f.status?.finished);
      const isStarted = Boolean(f.status?.started);
      const utcTime = f.status?.utcTime;
      const utcTs = utcTime ? Date.parse(utcTime) : NaN;
      if (Number.isNaN(utcTs)) continue;

      const dt = new Date(utcTs);
      const date = dt.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
      const time = dt.toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'America/Sao_Paulo',
      });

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

export async function scrapeFotMobTodayMatches() {
  const cacheKey = 'fotmob:today-matches';
  const cached = memoryCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < 60 * 1000) { // 1 min cache for live matches
    return cached.data;
  }

  const url = 'https://www.fotmob.com/pt-BR/matches';
  try {
    const res = await fetchWithTimeout(url, { headers: HEADERS }, 6000);
    if (!res.ok) return [];

    const html = await res.text();
    const nextMatch = html.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/);
    if (!nextMatch) return [];

    const nextData = JSON.parse(nextMatch[1]);
    const leagues = nextData.props?.pageProps?.matches?.leagues || [];
    
    const liveMatches: any[] = [];
    for (const l of leagues) {
      for (const m of (l.matches || [])) {
        if (isNonMaleProMatch(l.name, m.home?.name, m.away?.name)) {
          continue;
        }
        liveMatches.push({
          id: m.id,
          league: l.name,
          country: l.ccode,
          home: m.home?.name,
          away: m.away?.name,
          score: m.status?.scoreStr || `${m.home?.score ?? 0} - ${m.away?.score ?? 0}`,
          started: m.status?.started,
          finished: m.status?.finished,
          liveMinute: m.status?.liveTime?.short || m.status?.reason?.short,
          pageUrl: m.pageUrl,
        });
      }
    }

    memoryCache.set(cacheKey, { data: liveMatches, timestamp: Date.now() });
    return liveMatches;
  } catch (e) {
    console.error('[FotMob Scraper] Failed to scrape today matches:', e);
    return [];
  }
}

export async function scrapeFotMobMatchesByDate(dateStr: string): Promise<any[]> {
  const cleanDate = dateStr.replace(/-/g, ''); // YYYYMMDD
  const cacheKey = `fotmob:matches-by-date:${cleanDate}`;
  const cached = memoryCache.get(cacheKey);
  const todayClean = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date()).replace(/-/g, '');
  const isPastDate = cleanDate < todayClean;
  const hasUnsettledCached =
    Array.isArray(cached?.data) &&
    cached.data.some((m: any) => m.status === 'live' || m.status === 'scheduled');
  const cacheTTL = isPastDate && !hasUnsettledCached ? 12 * 60 * 60 * 1000 : 2.5 * 60 * 1000;
  if (cached && Date.now() - cached.timestamp < cacheTTL) {
    return cached.data;
  }

  // Deduplicate concurrent in-flight requests for the same date
  if (inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey)!;
  }

  const fetchPromise = (async () => {
    const apiPath = `/api/data/matches?date=${cleanDate}&timezone=America%2FSao_Paulo&locale=pt-BR`;
    try {
      const res = await fetchFotMobApi(apiPath, 6500);
      if (!res.ok) {
        if (cached && cached.data) {
          return cached.data;
        }
        return [];
      }

      const data = await res.json();
      const leagues = data.leagues || [];
      
      const mappedMatches: any[] = [];
      const seenMatchIds = new Set<string>();
      for (const l of leagues) {
        let leagueName = l.name || 'Liga';
        const ccode = l.ccode || 'INT';
        const leagueId = l.id || l.primaryId;

        // Disambiguate generic 'Premier League' name for non-English leagues
        if (leagueName === 'Premier League' && ccode !== 'ENG') {
          if (ccode === 'RUS') leagueName = 'Russian Premier League';
          else if (ccode === 'EGY') leagueName = 'Egyptian Premier League';
          else if (ccode === 'ZAF') leagueName = 'Premier Soccer League';
          else if (ccode === 'CAN') leagueName = 'Canadian Premier League';
          else leagueName = `Premier League (${ccode})`;
        }
        
        for (const m of (l.matches || [])) {
          const matchIdStr = m.id ? String(m.id) : '';
          if (matchIdStr && seenMatchIds.has(matchIdStr)) {
            continue;
          }
          let status: 'scheduled' | 'live' | 'finished' | 'postponed' | 'cancelled' = 'scheduled';
          const shortReason = String(m.status?.reason?.short || '').toLowerCase();
          if (
            m.status?.cancelled ||
            shortReason === 'canc' ||
            shortReason === 'can' ||
            shortReason === 'aband'
          ) {
            status = 'cancelled';
          } else if (
            shortReason === 'postp' ||
            shortReason === 'adia' ||
            shortReason === 'susp'
          ) {
            status = 'postponed';
          } else if (
            m.status?.finished ||
            shortReason === 'ft' ||
            shortReason === 'pen' ||
            shortReason === 'aet'
          ) {
            status = 'finished';
          } else if (m.status?.started && !m.status?.finished) {
            status = 'live';
          }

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

          // Extract time from UTC or match local time
          let time = '16:00';
          if (m.status?.utcTime) {
            const dt = new Date(m.status.utcTime);
            time = dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
          } else if (m.time) {
            const parts = m.time.split(' ');
            time = parts.length > 1 ? parts[1] : m.time;
          }

          const team1Name = m.home?.longName || m.home?.name || 'Time Mandante';
          const team2Name = m.away?.longName || m.away?.name || 'Time Visitante';

          if (isNonMaleProMatch(leagueName, team1Name, team2Name)) {
            continue;
          }
          if (matchIdStr) seenMatchIds.add(matchIdStr);

          mappedMatches.push({
            id: matchIdStr || `${dateStr}-${team1Name}-${team2Name}`,
            round: m.roundName || m.tournamentStage || m.status?.reason?.short || 'Rodada',
            date: dateStr,
            time,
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

      memoryCache.set(cacheKey, { data: mappedMatches, timestamp: Date.now() });
      return mappedMatches;
    } catch (err) {
      if (cached && cached.data) {
        return cached.data;
      }
      return [];
    }
  })();

  inFlightRequests.set(cacheKey, fetchPromise);
  try {
    return await fetchPromise;
  } finally {
    inFlightRequests.delete(cacheKey);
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
      const res = await fetchFotMobApi(apiPath, 7000);
      if (!res.ok) {
        return cached?.data || null;
      }

      const data = await res.json();
      const header = data?.header || {};
      const general = data?.general || {};
      const st = header.status || {};
      const teams = Array.isArray(header.teams) ? header.teams : [];
      const home = teams[0] || general.homeTeam || {};
      const away = teams[1] || general.awayTeam || {};

      const shortReason = String(st?.reason?.short || '').toLowerCase().trim();
      let status: 'scheduled' | 'live' | 'finished' | 'postponed' | 'cancelled' = 'scheduled';

      if (
        st?.cancelled ||
        shortReason === 'canc' ||
        shortReason === 'can' ||
        shortReason === 'aband'
      ) {
        status = 'cancelled';
      } else if (
        shortReason === 'postp' ||
        shortReason === 'adia' ||
        shortReason === 'susp'
      ) {
        status = 'postponed';
      } else if (
        st?.finished ||
        shortReason === 'ft' ||
        shortReason === 'pen' ||
        shortReason === 'aet'
      ) {
        status = 'finished';
      } else if (st?.started && !st?.finished) {
        status = 'live';
      }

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

      let date = '';
      let time = '16:00';
      const utcTime = st?.utcTime || general?.matchTimeUTCDate;
      if (utcTime) {
        const dt = new Date(utcTime);
        if (!isNaN(dt.getTime())) {
          date = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'America/Sao_Paulo',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
          }).format(dt);
          time = dt.toLocaleTimeString('pt-BR', {
            hour: '2-digit',
            minute: '2-digit',
            timeZone: 'America/Sao_Paulo',
          });
        }
      }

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
    } catch {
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


