import React, { useState, useMemo, useDeferredValue, useEffect } from 'react';
import { Trophy, ChevronDown, ChevronRight, Search, Globe, Flame, Star, Award, Shield } from 'lucide-react';
import { LeagueOption, FotMobAllLeaguesData, FotMobLeagueItem } from '../types';
import { CountryFlag } from './CountryFlag';

interface LeftSidebarProps {
  selectedLeague: LeagueOption | null;
  onSelectLeague: (league: LeagueOption | null) => void;
  allLeaguesData?: FotMobAllLeaguesData | null;
  onCloseMobile?: () => void;
}

// Major leagues matching Screenshot 3
const PRINCIPAIS_LIGAS = [
  {
    id: 'fotmob-premier-league',
    fotmobId: 47,
    name: 'Premier League',
    country: 'Inglaterra',
    ccode: 'ENG',
    flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
    iconType: 'trophy',
    color: 'text-purple-400',
    slug: 'premier-league',
  },
  {
    id: 'fotmob-brazil-serie-a',
    fotmobId: 268,
    name: 'Serie A',
    country: 'Brasil',
    ccode: 'BRA',
    flag: '🇧🇷',
    iconType: 'green-a',
    color: 'text-emerald-400',
    slug: 'brasileirao-serie-a',
  },
  {
    id: 'fotmob-champions-league',
    fotmobId: 42,
    name: 'Liga dos Campeões',
    country: 'Internacional',
    ccode: 'INT',
    flag: '⭐',
    iconType: 'star',
    color: 'text-blue-400',
    slug: 'champions-league',
  },
  {
    id: 'fotmob-copa-do-brasil',
    fotmobId: 325,
    name: 'Copa do Brasil',
    country: 'Brasil',
    ccode: 'BRA',
    flag: '🇧🇷',
    iconType: 'cup',
    color: 'text-amber-400',
    slug: 'copa-do-brasil',
  },
  {
    id: 'fotmob-la-liga',
    fotmobId: 87,
    name: 'LaLiga',
    country: 'Espanha',
    ccode: 'ESP',
    flag: '🇪🇸',
    iconType: 'flame',
    color: 'text-rose-500',
    slug: 'laliga',
  },
  {
    id: 'fotmob-fifa-world-cup',
    fotmobId: 77,
    name: 'Campeonato do Mundo FIFA',
    country: 'Internacional',
    ccode: 'INT',
    flag: '🏆',
    iconType: 'globe',
    color: 'text-yellow-400',
    slug: 'fifa-world-cup',
  },
  {
    id: 'fotmob-bundesliga',
    fotmobId: 54,
    name: 'Bundesliga',
    country: 'Alemanha',
    ccode: 'GER',
    flag: '🇩🇪',
    iconType: 'runner',
    color: 'text-red-500',
    slug: 'bundesliga',
  },
  {
    id: 'fotmob-italy-serie-a',
    fotmobId: 55,
    name: 'Serie A',
    country: 'Itália',
    ccode: 'ITA',
    flag: '🇮🇹',
    iconType: 'diamond',
    color: 'text-cyan-400',
    slug: 'serie-a',
  },
  {
    id: 'fotmob-ligue-1',
    fotmobId: 53,
    name: 'Ligue 1',
    country: 'França',
    ccode: 'FRA',
    flag: '🇫🇷',
    iconType: 'number1',
    color: 'text-indigo-400',
    slug: 'ligue-1',
  },
  {
    id: 'fotmob-brazil-serie-b',
    fotmobId: 269,
    name: 'Serie B',
    country: 'Brasil',
    ccode: 'BRA',
    flag: '🇧🇷',
    iconType: 'yellow-b',
    color: 'text-yellow-400',
    slug: 'brasileirao-serie-b',
  },
];

interface LeagueMethodBadgeInfo {
  ccode: string;
  leagueId: number;
  leagueName: string;
  round: string | null;
  count: number;
  hasMethodMatches: boolean;
}

interface CountryAccordionItemProps {
  country: any;
  isExpanded: boolean;
  onToggle: (code: string) => void;
  onSelect: (subLeague: any, countryName: string, ccode?: string) => void;
  selectedLeagueFotmobId?: number;
  countryMethodInfo?: LeagueMethodBadgeInfo;
  byLeagueId?: Record<number, LeagueMethodBadgeInfo>;
}

const CountryAccordionItem = React.memo<CountryAccordionItemProps>(({
  country,
  isExpanded,
  onToggle,
  onSelect,
  selectedLeagueFotmobId,
  countryMethodInfo,
  byLeagueId = {},
}) => {
  const code = country.ccode || country.name;
  const matchedSubInfo = (country.leagues || []).find((l: any) => byLeagueId[l.id]?.hasMethodMatches);
  const effectiveInfo = countryMethodInfo?.hasMethodMatches
    ? countryMethodInfo
    : matchedSubInfo
    ? byLeagueId[matchedSubInfo.id]
    : undefined;
  const hasMethodMatches = Boolean(effectiveInfo?.hasMethodMatches);

  return (
    <div className="flex flex-col">
      <button
        id={`btn-country-accordion-${(country.ccode || country.name).toLowerCase()}`}
        onClick={() => onToggle(code)}
        className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-xs text-zinc-300 hover:bg-[#1a1a1a] hover:text-white transition-colors group cursor-pointer"
      >
        <div className="flex items-center gap-2.5 truncate">
          <div className="w-4 h-4 rounded-full overflow-hidden flex items-center justify-center shrink-0 bg-zinc-800 border border-zinc-700/50">
            <CountryFlag ccode={country.ccode} countryName={country.localizedName || country.name} size={16} />
          </div>
          <span className="truncate">{country.localizedName || country.name}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {hasMethodMatches && (
            <span
              className="w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_5px_rgba(251,191,36,0.6)]"
              title={`${effectiveInfo?.leagueName || '1ª Divisão'}: ${effectiveInfo?.count} jogo(s) no método (${effectiveInfo?.round || 'Próxima rodada'})`}
            />
          )}
          <ChevronRight
            className={`w-3.5 h-3.5 text-zinc-500 group-hover:text-zinc-300 transition-transform duration-150 ${
              isExpanded ? 'rotate-90' : ''
            }`}
          />
        </div>
      </button>

      {/* Sub-leagues list */}
      {isExpanded && (
        <div className="pl-7 pr-1 py-1 flex flex-col gap-0.5 border-l border-zinc-800 ml-4 my-0.5">
          {(country.leagues || []).map((subLeague: any) => {
            const isSubSelected = selectedLeagueFotmobId === subLeague.id;
            const subInfo = byLeagueId[subLeague.id];
            return (
              <button
                key={subLeague.id}
                id={`btn-subleague-${subLeague.id}`}
                onClick={() => onSelect(subLeague, country.localizedName || country.name, country.ccode)}
                className={`w-full flex items-center justify-between gap-2 text-left px-2 py-1 rounded text-[11px] transition-colors cursor-pointer ${
                  isSubSelected
                    ? 'bg-[#222222] text-emerald-400 font-semibold'
                    : 'text-zinc-400 hover:text-white hover:bg-[#1a1a1a]'
                }`}
              >
                <span className="truncate">{subLeague.localizedName || subLeague.name}</span>
                {subInfo?.hasMethodMatches && (
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"
                    title={`${subInfo.count} jogo(s) no método`}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
});

export const LeftSidebar: React.FC<LeftSidebarProps> = React.memo(({
  selectedLeague,
  onSelectLeague,
  allLeaguesData,
  onCloseMobile,
}) => {
  const [filterText, setFilterText] = useState('');
  const deferredFilter = useDeferredValue(filterText);
  const [expandedCountries, setExpandedCountries] = useState<Record<string, boolean>>({
    BRA: true,
    ENG: true,
    ESP: true,
    INT: true,
    GER: false,
    ITA: false,
  });
  const [isAllLeaguesCollapsed, setIsAllLeaguesCollapsed] = useState(false);
  const [sidebarMethodStatus, setSidebarMethodStatus] = useState<{
    byCountry: Record<string, LeagueMethodBadgeInfo>;
    byLeagueId: Record<number, LeagueMethodBadgeInfo>;
  }>({ byCountry: {}, byLeagueId: {} });

  useEffect(() => {
    let cancelled = false;
    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    let attempts = 0;

    const loadStatus = async () => {
      try {
        const res = await fetch('/api/fotmob/sidebar-method-status');
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (cancelled || !data) return;
        setSidebarMethodStatus({
          byCountry: data.byCountry || {},
          byLeagueId: data.byLeagueId || {},
        });
        if (data.isScanning && attempts < 10) {
          attempts++;
          pollTimer = setTimeout(loadStatus, 3000);
        }
      } catch {
        // Non-fatal
      }
    };

    loadStatus();
    return () => {
      cancelled = true;
      if (pollTimer) clearTimeout(pollTimer);
    };
  }, [selectedLeague?.fotmobId]);

  const toggleCountry = React.useCallback((code: string) => {
    setExpandedCountries((prev) => ({
      ...prev,
      [code]: !prev[code],
    }));
  }, []);

  const handleSelect = React.useCallback((leagueItem: any, countryName: string, ccode?: string) => {
    const isFotmobItem = typeof leagueItem.id === 'number';
    const pageUrlParts = (leagueItem.pageUrl || '').split('/').filter(Boolean);
    const resolvedSlug = leagueItem.slug || (pageUrlParts.length > 0 ? pageUrlParts[pageUrlParts.length - 1] : 'overview');

    const leagueOpt: LeagueOption = {
      id: isFotmobItem ? `fotmob-${leagueItem.id}` : leagueItem.id,
      name: leagueItem.localizedName || leagueItem.name,
      country: countryName,
      flag: leagueItem.flag || '⚽',
      season: '2026/27',
      source: 'fotmob',
      fotmobId: isFotmobItem ? leagueItem.id : leagueItem.fotmobId,
      fotmobSlug: resolvedSlug,
      fotmobPageUrl: leagueItem.pageUrl,
      countryCcode: ccode || leagueItem.ccode,
    };
    onSelectLeague(leagueOpt);
    if (onCloseMobile) onCloseMobile();
  }, [onSelectLeague, onCloseMobile]);

  // Fallback / curated countries if API is loading (using verified FotMob IDs)
  const fallbackCountries = useMemo(() => [
    {
      ccode: 'BRA',
      name: 'Brasil',
      flag: '🇧🇷',
      leagues: [
        { id: 268, name: 'Série A', slug: 'serie', pageUrl: '/leagues/268/overview/serie' },
        { id: 8814, name: 'Série B', slug: 'serie-b', pageUrl: '/leagues/8814/overview/serie-b' },
        { id: 8971, name: 'Série C', slug: 'serie-c', pageUrl: '/leagues/8971/overview/serie-c' },
        { id: 9067, name: 'Copa do Brasil', slug: 'copa-do-brasil', pageUrl: '/leagues/9067/overview/copa-do-brasil' },
        { id: 10244, name: 'Paulista A1', slug: 'paulista-a1', pageUrl: '/leagues/10244/overview/paulista-a1' },
        { id: 10272, name: 'Carioca', slug: 'carioca', pageUrl: '/leagues/10272/overview/carioca' },
      ],
    },
    {
      ccode: 'INT',
      name: 'Internacional',
      flag: '🌐',
      leagues: [
        { id: 42, name: 'UEFA Champions League', slug: 'champions-league', pageUrl: '/leagues/42/overview/champions-league' },
        { id: 73, name: 'UEFA Europa League', slug: 'europa-league', pageUrl: '/leagues/73/overview/europa-league' },
        { id: 77, name: 'Campeonato do Mundo FIFA', slug: 'world-cup', pageUrl: '/leagues/77/overview/world-cup' },
        { id: 45, name: 'Copa Libertadores', slug: 'copa-libertadores', pageUrl: '/leagues/45/overview/copa-libertadores' },
        { id: 299, name: 'Copa Sul-Americana', slug: 'copa-sudamericana', pageUrl: '/leagues/299/overview/copa-sudamericana' },
      ],
    },
    {
      ccode: 'ESP',
      name: 'Espanha',
      flag: '🇪🇸',
      leagues: [
        { id: 87, name: 'LaLiga', slug: 'laliga', pageUrl: '/leagues/87/overview/laliga' },
        { id: 140, name: 'LaLiga 2', slug: 'laliga2', pageUrl: '/leagues/140/overview/laliga2' },
        { id: 138, name: 'Copa del Rey', slug: 'copa-del-rey', pageUrl: '/leagues/138/overview/copa-del-rey' },
        { id: 139, name: 'Supercopa da Espanha', slug: 'super-cup', pageUrl: '/leagues/139/overview/super-cup' },
      ],
    },
    {
      ccode: 'ENG',
      name: 'Inglaterra',
      flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
      leagues: [
        { id: 47, name: 'Premier League', slug: 'premier-league', pageUrl: '/leagues/47/overview/premier-league' },
        { id: 48, name: 'Championship', slug: 'championship', pageUrl: '/leagues/48/overview/championship' },
        { id: 132, name: 'FA Cup', slug: 'fa-cup', pageUrl: '/leagues/132/overview/fa-cup' },
        { id: 133, name: 'EFL Cup', slug: 'efl-cup', pageUrl: '/leagues/133/overview/efl-cup' },
      ],
    },
    {
      ccode: 'GER',
      name: 'Alemanha',
      flag: '🇩🇪',
      leagues: [
        { id: 54, name: 'Bundesliga', slug: 'bundesliga', pageUrl: '/leagues/54/overview/bundesliga' },
        { id: 146, name: '2. Bundesliga', slug: '2-bundesliga', pageUrl: '/leagues/146/overview/2-bundesliga' },
        { id: 209, name: 'DFB Pokal', slug: 'dfb-pokal', pageUrl: '/leagues/209/overview/dfb-pokal' },
      ],
    },
    {
      ccode: 'ITA',
      name: 'Itália',
      flag: '🇮🇹',
      leagues: [
        { id: 55, name: 'Serie A', slug: 'serie', pageUrl: '/leagues/55/overview/serie' },
        { id: 86, name: 'Serie B', slug: 'serie-b', pageUrl: '/leagues/86/overview/serie-b' },
        { id: 141, name: 'Coppa Italia', slug: 'coppa-italia', pageUrl: '/leagues/141/overview/coppa-italia' },
      ],
    },
    {
      ccode: 'FRA',
      name: 'França',
      flag: '🇫🇷',
      leagues: [
        { id: 53, name: 'Ligue 1', slug: 'ligue-1', pageUrl: '/leagues/53/overview/ligue-1' },
        { id: 110, name: 'Ligue 2', slug: 'ligue-2', pageUrl: '/leagues/110/overview/ligue-2' },
        { id: 134, name: 'Coupe de France', slug: 'coupe-de-france', pageUrl: '/leagues/134/overview/coupe-de-france' },
      ],
    },
    {
      ccode: 'KSA',
      name: 'Arábia Saudita',
      flag: '🇸🇦',
      leagues: [
        { id: 536, name: 'Saudi Pro League', slug: 'saudi-pro-league', pageUrl: '/leagues/536/overview/saudi-pro-league' },
      ],
    },
    {
      ccode: 'ARG',
      name: 'Argentina',
      flag: '🇦🇷',
      leagues: [
        { id: 112, name: 'Liga Profesional', slug: 'liga-profesional', pageUrl: '/leagues/112/overview/liga-profesional' },
      ],
    },
    {
      ccode: 'POR',
      name: 'Portugal',
      flag: '🇵🇹',
      leagues: [
        { id: 61, name: 'Liga Portugal', slug: 'liga-portugal', pageUrl: '/leagues/61/overview/liga-portugal' },
      ],
    },
  ], []);

  // Filtered countries list (using deferredFilter for smooth input typing), including International + all 94 countries
  const countriesToDisplay = useMemo(() => {
    const baseList =
      allLeaguesData?.countries && allLeaguesData.countries.length > 0
        ? [
            ...(allLeaguesData.international || []).map((intl) => ({
              ...intl,
              ccode: intl.ccode || 'INT',
              localizedName: intl.localizedName || 'Internacional',
            })),
            ...allLeaguesData.countries,
          ]
        : fallbackCountries;

    const lower = deferredFilter.trim().toLowerCase();
    if (!lower) return baseList;

    const result: any[] = [];
    for (const c of baseList as any[]) {
      const countryMatch =
        (c.name || '').toLowerCase().includes(lower) ||
        (c.localizedName || '').toLowerCase().includes(lower) ||
        (c.ccode || '').toLowerCase().includes(lower);

      const matchingLeagues = (c.leagues || []).filter(
        (l: any) =>
          (l.name || '').toLowerCase().includes(lower) ||
          (l.localizedName || '').toLowerCase().includes(lower)
      );

      if (countryMatch) {
        result.push(c);
      } else if (matchingLeagues.length > 0) {
        result.push({
          ...c,
          leagues: matchingLeagues,
        });
      }
    }
    return result;
  }, [allLeaguesData, fallbackCountries, deferredFilter]);

  return (
    <aside className="w-full flex flex-col gap-3 select-none">
      
      {/* TODAS AS LIGAS CARD */}
      <div id="card-todas-as-ligas" className="bg-[#141414] rounded-xl border border-[#222222] overflow-hidden p-3 shadow-sm">
        <div
          onClick={() => setIsAllLeaguesCollapsed(!isAllLeaguesCollapsed)}
          className="flex items-center justify-between px-2 py-1 cursor-pointer hover:text-white transition-colors"
        >
          <h2 className="text-xs font-bold text-white tracking-tight">
            Todas as ligas
          </h2>
          <ChevronDown
            className={`w-4 h-4 text-zinc-400 transition-transform duration-200 ${
              isAllLeaguesCollapsed ? '-rotate-90' : 'rotate-0'
            }`}
          />
        </div>

        {!isAllLeaguesCollapsed && (
          <div className="mt-2 flex flex-col gap-2">
            
            {/* Filter search input */}
            <div className="relative w-full">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="input-filter-todas-as-ligas"
                type="text"
                placeholder="Filtro"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                className="w-full bg-[#1c1c1c] text-xs text-white placeholder-zinc-500 pl-8 pr-3 py-1.5 rounded-lg border border-[#262626] focus:border-zinc-600 outline-none transition-all"
              />
            </div>

            {/* Countries & Leagues Accordion List */}
            <div className="flex flex-col gap-0.5 max-h-[calc(100vh-180px)] min-h-[480px] overflow-y-auto pr-1">
              {countriesToDisplay.map((country: any) => {
                const code = country.ccode || country.name;
                const isExpanded = !!expandedCountries[code] || Boolean(deferredFilter.trim());
                return (
                  <CountryAccordionItem
                    key={code}
                    country={country}
                    isExpanded={isExpanded}
                    onToggle={toggleCountry}
                    onSelect={handleSelect}
                    selectedLeagueFotmobId={selectedLeague?.fotmobId}
                    countryMethodInfo={sidebarMethodStatus.byCountry[country.ccode]}
                    byLeagueId={sidebarMethodStatus.byLeagueId}
                  />
                );
              })}
            </div>
          </div>
        )}
      </div>

    </aside>
  );
});
