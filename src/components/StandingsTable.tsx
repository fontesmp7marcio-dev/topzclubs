import React, { useState, useEffect, useMemo } from 'react';
import { StandingItem, LeagueOption, Match, MatchFilters, MatchItem, DEFAULT_MATCH_FILTERS } from '../types';
import { TeamCrest } from './TeamCrest';
import { CountryFlag } from './CountryFlag';
import { ArrowLeft, BarChart3, Trophy, RefreshCw, Flame } from 'lucide-react';
import { normalizeTeamName } from '../data/favoriteClubs';
import { evaluateLeagueIndividualMethod, LeagueMethodEntry } from '../utils/leagueMethod';

interface SubTableGroup {
  groupName: string;
  standings: StandingItem[];
}

interface StandingsTableProps {
  standings: StandingItem[];
  subTables?: SubTableGroup[];
  selectedLeague: LeagueOption | null;
  onSelectTeam: (teamName: string, teamId?: number) => void;
  matches?: Match[];
  onSelectMatch?: (match: Match) => void;
  onBackToMatches?: () => void;
  isLoading?: boolean;
  isLoadingForms?: boolean;
  teamForms?: Record<string | number, string[]>;
  teamRawMatches?: Record<string | number, MatchItem[]>;
  filters?: MatchFilters;
  supabaseFavorites?: { id: number; name: string; country?: string; league?: string }[];
}

interface MethodDisplayEntry extends LeagueMethodEntry {
  isFav1: boolean;
  isFav2: boolean;
}

export const StandingsTable: React.FC<StandingsTableProps> = React.memo(({
  standings,
  subTables = [],
  selectedLeague,
  onSelectTeam,
  matches = [],
  onSelectMatch,
  onBackToMatches,
  isLoading = false,
  isLoadingForms = false,
  teamForms = {},
  teamRawMatches = {},
  supabaseFavorites = [],
}) => {
  const [activeTab, setActiveTab] = useState<'tabela' | 'partidas' | 'metodo'>('tabela');
  const [viewType, setViewType] = useState<'all' | 'home' | 'away'>('all');
  const [selectedRoundFilter, setSelectedRoundFilter] = useState<string>('all');
  const [selectedSubTableIdx, setSelectedSubTableIdx] = useState<number>(0);
  const [methodViewMode, setMethodViewMode] = useState<'next' | 'all'>('next');
  const [minFireFilter, setMinFireFilter] = useState<'all' | '1' | '2' | '3'>('all');

  const leagueKey = selectedLeague ? `${selectedLeague.id}-${selectedLeague.fotmobId || ''}` : '';

  useEffect(() => {
    setSelectedRoundFilter('all');
    setSelectedSubTableIdx(0);
    setViewType('all');
    setMethodViewMode('next');
    setMinFireFilter('all');
  }, [leagueKey]);

  const favIdSet = useMemo(() => new Set(supabaseFavorites.map((f) => f.id)), [supabaseFavorites]);
  const favNormSet = useMemo(
    () => new Set(supabaseFavorites.map((f) => normalizeTeamName(f.name)).filter(Boolean)),
    [supabaseFavorites]
  );

  // Evaluate Individual Under 1.5 (< 2 goals scored) method for ALL teams in the league
  const methodSummary = useMemo(
    () => evaluateLeagueIndividualMethod(matches, teamRawMatches, 5),
    [matches, teamRawMatches]
  );

  const { groupedMatches, roundsList, currentActiveRound, latestFinishedRound } = methodSummary;

  const enrichEntry = (entry: LeagueMethodEntry): MethodDisplayEntry => {
    const norm1 = normalizeTeamName(entry.match.team1);
    const norm2 = normalizeTeamName(entry.match.team2);
    return {
      ...entry,
      isFav1: (entry.match.team1Id ? favIdSet.has(entry.match.team1Id) : false) || (norm1 ? favNormSet.has(norm1) : false),
      isFav2: (entry.match.team2Id ? favIdSet.has(entry.match.team2Id) : false) || (norm2 ? favNormSet.has(norm2) : false),
    };
  };

  const methodEntries = useMemo<MethodDisplayEntry[]>(
    () => methodSummary.allEntries.map(enrichEntry),
    [methodSummary.allEntries, favIdSet, favNormSet]
  );

  const primaryMethodRound = currentActiveRound || latestFinishedRound;

  const methodGroupedByRound = useMemo(() => {
    const groups: Record<string, MethodDisplayEntry[]> = {};
    methodEntries.forEach((entry) => {
      const r = entry.match.round || 'Outras';
      if (!groups[r]) groups[r] = [];
      groups[r].push(entry);
    });
    return groups;
  }, [methodEntries]);

  const primaryRoundCount = primaryMethodRound ? (methodGroupedByRound[primaryMethodRound]?.length || 0) : 0;
  const methodTabCount = primaryMethodRound ? primaryRoundCount : methodEntries.length;

  const displayedMethodRounds = useMemo(() => {
    const targetRounds =
      methodViewMode === 'next' && primaryMethodRound
        ? [primaryMethodRound]
        : roundsList.filter((r) => (methodGroupedByRound[r]?.length || 0) > 0);

    return targetRounds
      .map((roundName) => {
        let entries = methodGroupedByRound[roundName] || [];
        if (minFireFilter === '1') {
          entries = entries.filter((e) => e.team1Status.streakFire === 1 || e.team2Status.streakFire === 1);
        } else if (minFireFilter === '2') {
          entries = entries.filter((e) => e.team1Status.streakFire === 2 || e.team2Status.streakFire === 2);
        } else if (minFireFilter === '3') {
          entries = entries.filter((e) => e.maxStreak >= 3);
        }
        return {
          roundName,
          entries,
          totalRoundMatches: (groupedMatches[roundName] || []).length,
        };
      })
      .filter((g) => g.entries.length > 0 || methodViewMode === 'next');
  }, [methodViewMode, primaryMethodRound, roundsList, methodGroupedByRound, minFireFilter, groupedMatches]);

  // Standings computation (handles multi-group subTables and real Casa/Fora sorting)
  const activeStandingsRaw = useMemo(() => {
    if (subTables && subTables.length > 0) {
      return subTables[selectedSubTableIdx]?.standings || standings;
    }
    return standings;
  }, [subTables, selectedSubTableIdx, standings]);

  const displayedStandings = useMemo(() => {
    const mapped = activeStandingsRaw.map((item) => {
      const played =
        viewType === 'home'
          ? item.home?.played ?? 0
          : viewType === 'away'
          ? item.away?.played ?? 0
          : item.played;
      const won =
        viewType === 'home'
          ? item.home?.won ?? 0
          : viewType === 'away'
          ? item.away?.won ?? 0
          : item.won;
      const drawn =
        viewType === 'home'
          ? item.home?.drawn ?? 0
          : viewType === 'away'
          ? item.away?.drawn ?? 0
          : item.drawn;
      const lost =
        viewType === 'home'
          ? item.home?.lost ?? 0
          : viewType === 'away'
          ? item.away?.lost ?? 0
          : item.lost;
      const gf =
        viewType === 'home'
          ? item.home?.goalsFor ?? 0
          : viewType === 'away'
          ? item.away?.goalsFor ?? 0
          : item.goalsFor;
      const ga =
        viewType === 'home'
          ? item.home?.goalsAgainst ?? 0
          : viewType === 'away'
          ? item.away?.goalsAgainst ?? 0
          : item.goalsAgainst;
      const gd = gf - ga;
      const pts =
        viewType === 'home'
          ? item.home?.points ?? 0
          : viewType === 'away'
          ? item.away?.points ?? 0
          : item.points;
      return { item, played, won, drawn, lost, gf, ga, gd, pts };
    });

    if (viewType !== 'all') {
      mapped.sort((a, b) => {
        if (b.pts !== a.pts) return b.pts - a.pts;
        if (b.gd !== a.gd) return b.gd - a.gd;
        if (b.gf !== a.gf) return b.gf - a.gf;
        return a.item.rank - b.item.rank;
      });
    }

    return mapped.map((row, idx) => ({
      ...row,
      displayRank: viewType === 'all' ? row.item.rank : idx + 1,
    }));
  }, [activeStandingsRaw, viewType]);

  if (!selectedLeague) {
    return (
      <div className="bg-[#141414] rounded-xl border border-[#222222] p-8 text-center shadow-sm max-w-lg mx-auto my-8 select-none">
        <BarChart3 className="w-12 h-12 text-zinc-500 mx-auto mb-3" />
        <h3 className="text-sm font-bold text-white mb-1">Visualizar Campeonato</h3>
        <p className="text-xs text-zinc-400 leading-relaxed">
          Selecione uma liga ou país na barra lateral para carregar a página oficial com tabela de classificação e partidas.
        </p>
      </div>
    );
  }

  const tabs = [
    { id: 'tabela', label: 'Tabela de Classificação' },
    { id: 'partidas', label: `Partidas da Liga (${matches.length})` },
    { id: 'metodo', label: `🔥 Jogos no Método (${methodTabCount})` },
  ];

  const displayedRounds =
    selectedRoundFilter === 'all'
      ? roundsList
      : groupedMatches[selectedRoundFilter]
      ? [selectedRoundFilter]
      : roundsList;

  const getZoneBorderClass = (rank: number) => {
    if (viewType !== 'all') return 'border-l-4 border-l-transparent';
    if (rank <= 4) return 'border-l-4 border-l-emerald-500';
    if (rank <= 6) return 'border-l-4 border-l-amber-500';
    if (rank <= 12) return 'border-l-4 border-l-blue-500';
    if (rank >= 17 && displayedStandings.length >= 18) return 'border-l-4 border-l-red-500';
    return 'border-l-4 border-l-transparent';
  };

  const resolveTeamEmojis = (name: string, id?: number): string[] => {
    if (id && teamForms[id] && teamForms[id].length > 0) return teamForms[id];
    const norm = normalizeTeamName(name);
    if (norm && teamForms[norm] && teamForms[norm].length > 0) return teamForms[norm];
    const lower = (name || '').toLowerCase().trim();
    if (lower && teamForms[lower] && teamForms[lower].length > 0) return teamForms[lower];
    return [];
  };

  return (
    <div className="w-full flex flex-col gap-3 select-none animate-in fade-in duration-200">
      {/* 1. TOP NAV BACK BUTTON */}
      {onBackToMatches && (
        <div className="flex items-center justify-between bg-[#141414] border border-[#222222] rounded-xl px-4 py-2.5">
          <button
            onClick={onBackToMatches}
            className="flex items-center gap-2 text-xs font-bold text-zinc-300 hover:text-white transition-colors cursor-pointer group"
          >
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
            <span>Voltar para Todos os Jogos do Dia</span>
          </button>
          <span className="text-[11px] font-semibold text-emerald-400 bg-emerald-950/40 px-2.5 py-0.5 rounded-full border border-emerald-800/40">
            {selectedLeague.country}
          </span>
        </div>
      )}

      {/* 2. LEAGUE HEADER BANNER */}
      <div className="bg-[#141414] rounded-xl border border-[#222222] p-4 sm:p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-[#1c1c1c] border border-[#2a2a2a] flex items-center justify-center p-2 shrink-0 shadow-sm">
              <CountryFlag ccode={selectedLeague.countryCcode || 'BRA'} name={selectedLeague.country} size={32} />
            </div>

            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <h1 className="text-lg sm:text-xl font-black text-white tracking-tight font-sans">
                  {selectedLeague.name}
                </h1>
                <Trophy className="w-4 h-4 text-amber-400" />
              </div>
              <span className="text-xs text-zinc-400 font-medium">
                {selectedLeague.country} • Temporada {selectedLeague.season || '2026'}
              </span>
            </div>
          </div>

          {(isLoading || isLoadingForms) && (
            <div className="flex items-center gap-2 text-xs text-emerald-400">
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>{isLoading ? 'Sincronizando com FotMob...' : 'Analisando times no método...'}</span>
            </div>
          )}
        </div>

        {/* League Nav Tabs */}
        <div className="flex items-center gap-6 overflow-x-auto border-b border-[#222222] text-xs font-semibold scrollbar-none pt-1">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            const isMetodo = tab.id === 'metodo';
            return (
              <button
                key={tab.id}
                id={`tab-league-${tab.id}`}
                onClick={() => setActiveTab(tab.id as 'tabela' | 'partidas' | 'metodo')}
                className={`pb-2.5 transition-all relative whitespace-nowrap cursor-pointer ${
                  isActive
                    ? isMetodo
                      ? 'text-amber-400 font-bold'
                      : 'text-white font-bold'
                    : isMetodo
                    ? 'text-amber-400/80 hover:text-amber-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tab.label}
                {isActive && (
                  <span
                    className={`absolute bottom-0 left-0 right-0 h-0.5 rounded-full ${
                      isMetodo ? 'bg-amber-400' : 'bg-emerald-400'
                    }`}
                  ></span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. CONTENT: TABELA, PARTIDAS OR METODO */}
      {activeTab === 'tabela' ? (
        <div className="bg-[#141414] rounded-xl border border-[#222222] overflow-hidden shadow-sm">
          {/* Sub-tables group switcher if competition has multiple groups/conferences */}
          {subTables && subTables.length > 1 && (
            <div className="flex items-center gap-2 px-4 py-2.5 bg-[#121212] border-b border-[#222222] overflow-x-auto scrollbar-none">
              {subTables.map((st, idx) => (
                <button
                  key={`${st.groupName}-${idx}`}
                  onClick={() => setSelectedSubTableIdx(idx)}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    selectedSubTableIdx === idx
                      ? 'bg-emerald-500 text-black'
                      : 'bg-[#1e1e1e] text-zinc-400 hover:text-white'
                  }`}
                >
                  {st.groupName}
                </button>
              ))}
            </div>
          )}

          {/* Table Sub-header: Total / Casa / Fora toggle */}
          <div className="flex items-center justify-between px-4 py-3 bg-[#181818] border-b border-[#222222]">
            <span className="text-xs font-bold text-white">
              {subTables && subTables.length > 1 && subTables[selectedSubTableIdx]
                ? `Classificação • ${subTables[selectedSubTableIdx].groupName}`
                : 'Classificação Geral'}
            </span>

            <div className="flex items-center gap-1 bg-[#121212] p-0.5 rounded-lg border border-[#262626]">
              <button
                onClick={() => setViewType('all')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  viewType === 'all' ? 'bg-[#262626] text-white font-bold' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Total
              </button>
              <button
                onClick={() => setViewType('home')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  viewType === 'home' ? 'bg-[#262626] text-white font-bold' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Casa
              </button>
              <button
                onClick={() => setViewType('away')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  viewType === 'away' ? 'bg-[#262626] text-white font-bold' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Fora
              </button>
            </div>
          </div>

          {displayedStandings.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-xs text-zinc-400 mb-3">
                {isLoading
                  ? 'Carregando tabela oficial do FotMob...'
                  : 'Esta competição não possui tabela de classificação (formato eliminatório) ou a temporada ainda não iniciou.'}
              </p>
              {!isLoading && matches.length > 0 && (
                <div className="flex items-center justify-center gap-2">
                  <button
                    onClick={() => setActiveTab('partidas')}
                    className="px-3 py-1.5 rounded-lg bg-[#1e1e1e] hover:bg-[#282828] text-xs font-bold text-white cursor-pointer"
                  >
                    Ver Partidas ({matches.length})
                  </button>
                  <button
                    onClick={() => setActiveTab('metodo')}
                    className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-xs font-bold text-amber-300 cursor-pointer"
                  >
                    🔥 Ver Jogos no Método ({methodTabCount})
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Table Body */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-zinc-300">
                  <thead>
                    <tr className="bg-[#121212] border-b border-[#222222] text-[11px] text-zinc-400 font-semibold">
                      <th className="py-2.5 pl-4 pr-1 text-center w-8">#</th>
                      <th className="py-2.5 px-3">Time</th>
                      <th className="py-2.5 px-2 text-center">J</th>
                      <th className="py-2.5 px-2 text-center">V</th>
                      <th className="py-2.5 px-2 text-center">E</th>
                      <th className="py-2.5 px-2 text-center">D</th>
                      <th className="py-2.5 px-2 text-center hidden sm:table-cell">+/-</th>
                      <th className="py-2.5 px-2 text-center">SG</th>
                      <th className="py-2.5 px-2 text-center font-bold text-white">P</th>
                      <th className="py-2.5 px-3 text-center hidden md:table-cell">Forma</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-[#1e1e1e]">
                    {displayedStandings.map(({ item, played, won, drawn, lost, gf, ga, gd, pts, displayRank }) => {
                      const zoneClass = getZoneBorderClass(displayRank);
                      const realForm = item.form && item.form.length > 0 ? item.form : [];

                      return (
                        <tr
                          key={`${item.team}-${item.teamId || displayRank}`}
                          id={`standing-row-${displayRank}`}
                          onClick={() => onSelectTeam(item.team, item.teamId)}
                          className={`hover:bg-[#1c1c1c] transition-colors cursor-pointer group ${zoneClass}`}
                        >
                          <td className="py-2.5 pl-4 pr-1 text-center font-bold text-zinc-400 text-xs">
                            {displayRank}
                          </td>

                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-2.5">
                              <TeamCrest teamName={item.team} teamId={item.teamId} size={20} />
                              <span className="font-bold text-white group-hover:text-emerald-400 transition-colors">
                                {item.team}
                              </span>
                            </div>
                          </td>

                          <td className="py-2.5 px-2 text-center text-zinc-400 font-medium">{played}</td>
                          <td className="py-2.5 px-2 text-center text-zinc-300 font-medium">{won}</td>
                          <td className="py-2.5 px-2 text-center text-zinc-300 font-medium">{drawn}</td>
                          <td className="py-2.5 px-2 text-center text-zinc-300 font-medium">{lost}</td>
                          <td className="py-2.5 px-2 text-center text-zinc-400 hidden sm:table-cell">
                            {gf}-{ga}
                          </td>
                          <td
                            className={`py-2.5 px-2 text-center font-medium ${
                              gd > 0 ? 'text-emerald-400' : gd < 0 ? 'text-rose-400' : 'text-zinc-400'
                            }`}
                          >
                            {gd > 0 ? `+${gd}` : gd}
                          </td>
                          <td className="py-2.5 px-2 text-center font-black text-white text-sm">{pts}</td>

                          <td className="py-2.5 px-3 text-center hidden md:table-cell">
                            {realForm.length > 0 ? (
                              <div className="flex items-center justify-center gap-1">
                                {realForm.map((f: string, i: number) => {
                                  const isWin = f === 'W' || f === 'V';
                                  const isDraw = f === 'D' || f === 'E';
                                  return (
                                    <span
                                      key={i}
                                      className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-extrabold text-black ${
                                        isWin ? 'bg-emerald-500' : isDraw ? 'bg-zinc-400' : 'bg-red-500 text-white'
                                      }`}
                                    >
                                      {isWin ? 'V' : isDraw ? 'E' : 'D'}
                                    </span>
                                  );
                                })}
                              </div>
                            ) : (
                              <span className="text-[11px] text-zinc-500">-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Zone Legend Footer */}
              <div className="px-4 py-3 bg-[#121212] border-t border-[#222222] flex flex-wrap items-center gap-4 text-[11px] text-zinc-400">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500"></span>
                  <span>Fase de grupos</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-500"></span>
                  <span>Qualificação</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-blue-500"></span>
                  <span>Competições continentais</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-red-500"></span>
                  <span>Rebaixamento</span>
                </div>
              </div>
            </>
          )}
        </div>
      ) : activeTab === 'partidas' ? (
        /* PARTIDAS DA LIGA */
        <div className="flex flex-col gap-4">
          {/* Round Filter */}
          {roundsList.length > 1 && (
            <div className="bg-[#141414] border border-[#222222] rounded-xl p-3 flex items-center gap-2 overflow-x-auto scrollbar-none">
              <button
                onClick={() => setSelectedRoundFilter('all')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  selectedRoundFilter === 'all'
                    ? 'bg-emerald-500 text-black'
                    : 'bg-[#1e1e1e] text-zinc-400 hover:text-white'
                }`}
              >
                Todas as Rodadas
              </button>
              {currentActiveRound && (
                <button
                  onClick={() => setSelectedRoundFilter(currentActiveRound)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    selectedRoundFilter === currentActiveRound
                      ? 'bg-emerald-500 text-black'
                      : 'bg-emerald-950/50 text-emerald-400 border border-emerald-800/50 hover:text-emerald-300'
                  }`}
                >
                  Atual ({currentActiveRound})
                </button>
              )}
              {roundsList.map((r) => (
                <button
                  key={r}
                  onClick={() => setSelectedRoundFilter(r)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    selectedRoundFilter === r
                      ? 'bg-emerald-500 text-black'
                      : 'bg-[#1e1e1e] text-zinc-400 hover:text-white'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          )}

          {/* Matches List by Round */}
          {displayedRounds.length === 0 ? (
            <div className="bg-[#141414] border border-[#222222] rounded-xl p-8 text-center text-xs text-zinc-400">
              Nenhuma partida encontrada para esta liga.
            </div>
          ) : (
            displayedRounds.map((roundName) => {
              const rMatches = groupedMatches[roundName] || [];
              return (
                <div key={roundName} className="bg-[#141414] border border-[#222222] rounded-xl overflow-hidden shadow-sm">
                  <div className="px-4 py-2.5 bg-[#181818] border-b border-[#222222] flex items-center justify-between">
                    <span className="text-xs font-bold text-white">{roundName}</span>
                    <span className="text-[10px] text-zinc-400">{rMatches.length} jogos</span>
                  </div>

                  <div className="divide-y divide-[#1e1e1e]">
                    {rMatches.map((m) => {
                      const hasScores = m.score?.ft;
                      const score1 = hasScores ? m.score!.ft![0] : '-';
                      const score2 = hasScores ? m.score!.ft![1] : '-';
                      const isFinished = m.status === 'finished';
                      const isLive = m.status === 'live';
                      const isPostponed = m.status === 'postponed';
                      const isCancelled = m.status === 'cancelled';
                      const emojis1 = resolveTeamEmojis(m.team1, m.team1Id);
                      const emojis2 = resolveTeamEmojis(m.team2, m.team2Id);

                      return (
                        <div
                          key={m.id}
                          onClick={() => onSelectMatch?.(m)}
                          className={`p-3 sm:p-4 hover:bg-[#1a1a1a] transition-colors flex items-center justify-between gap-3 ${
                            onSelectMatch ? 'cursor-pointer' : ''
                          }`}
                        >
                          {/* Match Status / Time */}
                          <div className="w-16 sm:w-20 text-center shrink-0">
                            {isLive ? (
                              <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-black bg-rose-500 text-white animate-pulse">
                                {m.liveMinute || 'AO VIVO'}
                              </span>
                            ) : isFinished ? (
                              <span className="text-[11px] font-bold text-zinc-400">Encerrado</span>
                            ) : isCancelled ? (
                              <span className="text-[11px] font-bold text-rose-400">Cancelado</span>
                            ) : isPostponed ? (
                              <span className="text-[11px] font-bold text-amber-400">Adiado</span>
                            ) : (
                              <span className="text-[11px] font-bold text-emerald-400">{m.time || '--:--'}</span>
                            )}
                            <span className="block text-[9px] text-zinc-500 mt-0.5">
                              {m.date ? m.date.split('-').reverse().slice(0, 2).join('/') : ''}
                            </span>
                          </div>

                          {/* Teams & Score */}
                          <div className="flex-1 flex flex-col gap-1.5 min-w-0">
                            {/* Team 1 */}
                            <div
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectTeam(m.team1, m.team1Id);
                              }}
                              className="flex items-center justify-between gap-2 hover:text-emerald-400 transition-colors cursor-pointer"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <TeamCrest teamName={m.team1} teamId={m.team1Id} size={20} />
                                <span className="text-xs sm:text-sm font-bold text-white truncate">{m.team1}</span>
                                {emojis1.length > 0 && (
                                  <div
                                    className="flex items-center gap-0.5 ml-1 shrink-0"
                                    title="Sequência recente"
                                  >
                                    {emojis1.map((emoji, idx) => (
                                      <span key={idx} className="text-[10px] leading-none drop-shadow-md">
                                        {emoji}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                              <span className="text-xs sm:text-sm font-black text-white px-1.5">{score1}</span>
                            </div>

                            {/* Team 2 */}
                            <div
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectTeam(m.team2, m.team2Id);
                              }}
                              className="flex items-center justify-between gap-2 hover:text-emerald-400 transition-colors cursor-pointer"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <TeamCrest teamName={m.team2} teamId={m.team2Id} size={20} />
                                <span className="text-xs sm:text-sm font-bold text-white truncate">{m.team2}</span>
                                {emojis2.length > 0 && (
                                  <div
                                    className="flex items-center gap-0.5 ml-1 shrink-0"
                                    title="Sequência recente"
                                  >
                                    {emojis2.map((emoji, idx) => (
                                      <span key={idx} className="text-[10px] leading-none drop-shadow-md">
                                        {emoji}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                              <span className="text-xs sm:text-sm font-black text-white px-1.5">{score2}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        /* JOGOS NO MÉTODO (INDIVIDUAL: TIMES QUE NÃO MARCARAM 2 GOLS NA RODADA ANTERIOR) */
        <div className="flex flex-col gap-3">
          {/* Header & Streak Filter Bar */}
          <div className="bg-[#141414] border border-[#222222] rounded-xl p-3.5 flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                  <Flame className="w-4 h-4 text-amber-400" />
                </div>
                <div>
                  <h2 className="text-xs sm:text-sm font-extrabold text-white">
                    Jogos no Método do Foguinho (Under 1.5 Individual)
                  </h2>
                  <p className="text-[11px] text-zinc-400">
                    Confrontos onde ao menos um time não marcou 2 gols (0 ou 1 gol) no último jogo — sequência oficial em todas as competições
                  </p>
                </div>
              </div>

              {/* Fire Streak Filter Pills */}
              <div className="flex items-center gap-1 bg-[#121212] p-1 rounded-lg border border-[#262626] self-start sm:self-center shrink-0">
                {[
                  { id: 'all', label: 'Todos' },
                  { id: '1', label: '1 🔥' },
                  { id: '2', label: '2 🔥' },
                  { id: '3', label: '3+ 🔥' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => setMinFireFilter(opt.id as 'all' | '1' | '2' | '3')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                      minFireFilter === opt.id
                        ? 'bg-amber-500 text-black'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Simplified Round Filter: Próxima Rodada / Última Rodada and Todas as Rodadas */}
            {roundsList.length > 0 && (
              <div className="flex items-center gap-2 pt-1 border-t border-[#1e1e1e]">
                {primaryMethodRound && (
                  <button
                    onClick={() => setMethodViewMode('next')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      methodViewMode === 'next'
                        ? 'bg-amber-500 text-black'
                        : 'bg-[#1e1e1e] text-zinc-300 hover:text-white'
                    }`}
                  >
                    {currentActiveRound ? `Próxima Rodada • ${currentActiveRound}` : `Última Rodada • ${primaryMethodRound}`} ({primaryRoundCount})
                  </button>
                )}
                <button
                  onClick={() => setMethodViewMode('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    methodViewMode === 'all' || !primaryMethodRound
                      ? 'bg-amber-500 text-black'
                      : 'bg-[#1e1e1e] text-zinc-400 hover:text-white'
                  }`}
                >
                  Todas as Rodadas ({methodEntries.length})
                </button>
              </div>
            )}
          </div>

          {isLoading && matches.length === 0 ? (
            <div className="bg-[#141414] border border-[#222222] rounded-xl p-8 text-center flex flex-col items-center gap-2">
              <RefreshCw className="w-6 h-6 text-amber-400 animate-spin" />
              <p className="text-xs font-semibold text-zinc-300">
                Carregando partidas atualizadas da liga no FotMob...
              </p>
            </div>
          ) : displayedMethodRounds.length === 0 ? (
            <div className="bg-[#141414] border border-[#222222] rounded-xl p-8 text-center">
              <p className="text-xs font-bold text-zinc-300 mb-1">
                Nenhum confronto encontrado no método para este filtro.
              </p>
              <p className="text-[11px] text-zinc-500">
                Apenas confrontos em que ao menos uma equipe marcou menos de 2 gols em seu jogo anterior são exibidos.
              </p>
            </div>
          ) : (
            displayedMethodRounds.map(({ roundName, entries, totalRoundMatches }) => (
              <div key={roundName} className="bg-[#141414] border border-[#222222] rounded-xl overflow-hidden shadow-sm">
                <div className="px-4 py-2.5 bg-[#181818] border-b border-[#222222] flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">{roundName}</span>
                  <span className="text-[11px] font-semibold text-amber-400">
                    {entries.length} {entries.length === 1 ? 'jogo no método' : 'jogos no método'} de {totalRoundMatches}
                  </span>
                </div>

                {entries.length === 0 ? (
                  <div className="p-6 text-center text-xs text-zinc-500">
                    Nenhum confronto nesta rodada possui times com sequência 🔥 ativa.
                  </div>
                ) : (
                  <div className="divide-y divide-[#1e1e1e]">
                    {entries.map((entry) => {
                      const m = entry.match;
                      const hasScores = m.score?.ft;
                      const score1 = hasScores ? m.score!.ft![0] : '-';
                      const score2 = hasScores ? m.score!.ft![1] : '-';
                      const isFinished = m.status === 'finished';
                      const isLive = m.status === 'live';
                      const isPostponed = m.status === 'postponed';
                      const isCancelled = m.status === 'cancelled';
                      const s1 = entry.team1Status;
                      const s2 = entry.team2Status;

                      return (
                        <div
                          key={m.id}
                          onClick={() => onSelectMatch?.(m)}
                          className={`p-3 sm:p-4 hover:bg-[#1a1a1a] transition-colors flex items-center justify-between gap-3 ${
                            onSelectMatch ? 'cursor-pointer' : ''
                          }`}
                        >
                          {/* Match Status / Time */}
                          <div className="w-16 sm:w-20 text-center shrink-0">
                            {isLive ? (
                              <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-black bg-rose-500 text-white animate-pulse">
                                {m.liveMinute || 'AO VIVO'}
                              </span>
                            ) : isFinished ? (
                              <span className="text-[11px] font-bold text-zinc-400">Encerrado</span>
                            ) : isCancelled ? (
                              <span className="text-[11px] font-bold text-rose-400">Cancelado</span>
                            ) : isPostponed ? (
                              <span className="text-[11px] font-bold text-amber-400">Adiado</span>
                            ) : (
                              <span className="text-[11px] font-bold text-emerald-400">{m.time || '--:--'}</span>
                            )}
                            <span className="block text-[9px] text-zinc-500 mt-0.5">
                              {m.date ? m.date.split('-').reverse().slice(0, 2).join('/') : ''}
                            </span>
                          </div>

                          {/* Teams, Fire Badges & Emojis */}
                          <div className="flex-1 flex flex-col gap-2 min-w-0">
                            {/* Team 1 */}
                            <div
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectTeam(m.team1, m.team1Id);
                              }}
                              className="flex items-center justify-between gap-2 hover:text-emerald-400 transition-colors cursor-pointer"
                            >
                              <div className="flex items-center gap-2 flex-wrap min-w-0">
                                <TeamCrest teamName={m.team1} teamId={m.team1Id} size={20} />
                                <span
                                  className={`text-xs sm:text-sm font-bold truncate ${
                                    s1.streakFire >= 1 ? 'text-white' : 'text-zinc-300'
                                  }`}
                                >
                                  {entry.isFav1 && <span className="text-amber-400 mr-1">★</span>}
                                  {m.team1}
                                </span>
                                {s1.streakFire >= 1 && (
                                  <span
                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-[10px] font-black text-amber-400 shrink-0"
                                    title={
                                      s1.lastOpponent
                                        ? `Último jogo (${s1.lastCompetition || 'Oficial'}): ${s1.lastScoreText} vs ${s1.lastOpponent} (${s1.lastGoals} ${s1.lastGoals === 1 ? 'gol' : 'gols'})`
                                        : `Sequência sem marcar 2 gols: ${s1.streakFire}`
                                    }
                                  >
                                    <span>🔥</span>
                                    <span>
                                      {s1.streakFire === 1 ? '1 foguinho' : `${s1.streakFire} foguinhos`}
                                    </span>
                                  </span>
                                )}
                                {s1.emojis.length > 0 && (
                                  <div
                                    className="flex items-center gap-0.5 shrink-0"
                                    title="Sequência individual de gols nos últimos jogos (mais recente à esquerda)"
                                  >
                                    {s1.emojis.map((emoji, idx) => (
                                      <span key={idx} className="text-[11px] leading-none">
                                        {emoji}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                              <span className="text-xs sm:text-sm font-black text-white px-1.5 shrink-0">{score1}</span>
                            </div>

                            {/* Team 2 */}
                            <div
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectTeam(m.team2, m.team2Id);
                              }}
                              className="flex items-center justify-between gap-2 hover:text-emerald-400 transition-colors cursor-pointer"
                            >
                              <div className="flex items-center gap-2 flex-wrap min-w-0">
                                <TeamCrest teamName={m.team2} teamId={m.team2Id} size={20} />
                                <span
                                  className={`text-xs sm:text-sm font-bold truncate ${
                                    s2.streakFire >= 1 ? 'text-white' : 'text-zinc-300'
                                  }`}
                                >
                                  {entry.isFav2 && <span className="text-amber-400 mr-1">★</span>}
                                  {m.team2}
                                </span>
                                {s2.streakFire >= 1 && (
                                  <span
                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-[10px] font-black text-amber-400 shrink-0"
                                    title={
                                      s2.lastOpponent
                                        ? `Último jogo (${s2.lastCompetition || 'Oficial'}): ${s2.lastScoreText} vs ${s2.lastOpponent} (${s2.lastGoals} ${s2.lastGoals === 1 ? 'gol' : 'gols'})`
                                        : `Sequência sem marcar 2 gols: ${s2.streakFire}`
                                    }
                                  >
                                    <span>🔥</span>
                                    <span>
                                      {s2.streakFire === 1 ? '1 foguinho' : `${s2.streakFire} foguinhos`}
                                    </span>
                                  </span>
                                )}
                                {s2.emojis.length > 0 && (
                                  <div
                                    className="flex items-center gap-0.5 shrink-0"
                                    title="Sequência individual de gols nos últimos jogos (mais recente à esquerda)"
                                  >
                                    {s2.emojis.map((emoji, idx) => (
                                      <span key={idx} className="text-[11px] leading-none">
                                        {emoji}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                              <span className="text-xs sm:text-sm font-black text-white px-1.5 shrink-0">{score2}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
});
