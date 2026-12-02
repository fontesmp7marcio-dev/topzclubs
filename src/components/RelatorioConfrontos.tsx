import React, { useState, useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldAlert,
  ShieldCheck,
  Target,
  Info,
  Calendar,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  Search,
  Award,
  BarChart3,
  ListFilter,
  CheckCircle,
  Zap,
  Globe,
  Compass,
  Home,
  Plane,
  ArrowLeftRight,
  Swords,
  Star,
} from 'lucide-react';
import { BetItem } from '../types';
import {
  USER_FAVORITE_CLUBS_DATA,
  isTeamNameInFavorites,
  normalizeTeamName,
} from '../data/favoriteClubs';
import {
  MASTER_RAIO_X_SUMMARY,
  EXTERNAL_RESEARCH_LEAGUES,
  EXTERNAL_PROSPECTIVE_CLUBS,
  MasterTicket,
  MasterLeg,
  MasterLeagueItem,
  MasterClubItem,
} from '../data/raioXMasterData';
import { DetailedRedTicket, RAIO_X_STRATEGIC_PLAN } from '../data/raioXDetailedAnalysis';

interface RelatorioConfrontosProps {
  bets?: BetItem[];
  supabaseFavorites?: { id: number; name: string; country?: string; league?: string }[];
  teamForms?: Record<string | number, string[]>;
  teamRawMatches?: Record<string | number, any[]>;
}

interface FavoriteLegAppearance {
  id: string;
  ticketNumber: number;
  ticketId: string;
  ticketDate: string;
  ticketTitle: string;
  ticketOdd: number;
  ticketStatus: 'Ganha' | 'Perdida' | 'Pendente';
  mando: 'home' | 'away';
  favoriteTeam: string;
  opponentTeam: string;
  isBothFavorites: boolean;
  matchTitle: string;
  team1: string;
  team2: string;
  score: string;
  totalGoals: number;
  status: 'green' | 'red' | 'pending';
  league: string;
  country: string;
  marketLabel: string;
  favoriteWonMatch: boolean | null;
}

function parseScoreString(scoreStr: string): { h: number; a: number } | null {
  if (!scoreStr || scoreStr === '-') return null;
  const parts = scoreStr.split(/\s*[-:x×]\s*/i);
  if (parts.length !== 2) return null;
  const h = parseInt(parts[0], 10);
  const a = parseInt(parts[1], 10);
  if (isNaN(h) || isNaN(a)) return null;
  return { h, a };
}

function parseTeamsFromMatchTitle(matchTitle: string): { team1: string; team2: string } {
  const parts = (matchTitle || '').split(/\s+x\s+|\s+vs\.?\s+|\s+-\s+/i);
  if (parts.length >= 2) {
    return { team1: parts[0].trim(), team2: parts.slice(1).join(' ').trim() };
  }
  return { team1: matchTitle.trim(), team2: '' };
}

export const RelatorioConfrontos: React.FC<RelatorioConfrontosProps> = React.memo(({
  bets = [],
  supabaseFavorites = [],
}) => {
  // 9 Seções bem definidas (incluindo Comparativo Casa vs Fora do Time Favorito)
  const [activeTab, setActiveTab] = useState<
    | 'visao-geral'
    | 'analise-greens'
    | 'analise-reds'
    | 'casa-vs-fora'
    | 'ranking-ligas'
    | 'ranking-clubes'
    | 'clubes-recomendados'
    | 'clubes-evitar'
    | 'recomendacoes-estrategicas'
  >('visao-geral');

  // Filtros da Visão Geral / Explorador Geral de Jogos
  const [explorerMode, setExplorerMode] = useState<'tickets' | 'individual'>('tickets');
  const [ticketSearch, setTicketSearch] = useState<string>('');
  const [ticketStatusFilter, setTicketStatusFilter] = useState<'all' | 'Ganha' | 'Perdida' | 'Pendente'>('all');
  const [ticketMonthFilter, setTicketMonthFilter] = useState<string>('all');
  const [ticketMandoFilter, setTicketMandoFilter] = useState<'all' | 'home' | 'away' | 'both'>('all');
  const [expandedTicketId, setExpandedTicketId] = useState<string | null>(null);

  // Filtros da Análise dos REDS (com filtro de Mando do Favorito)
  const [redMandoFilter, setRedMandoFilter] = useState<'all' | 'home' | 'away'>('all');

  // Filtros da Seção Casa vs Fora (Time Favorito)
  const [favMandoFilter, setFavMandoFilter] = useState<'all' | 'home' | 'away'>('all');
  const [favResultFilter, setFavResultFilter] = useState<'all' | 'green' | 'red' | 'pending'>('all');
  const [favMonthFilter, setFavMonthFilter] = useState<string>('all');
  const [favSearch, setFavSearch] = useState<string>('');
  const [excludeBothFavorites, setExcludeBothFavorites] = useState<boolean>(false);
  const [favSubView, setFavSubView] = useState<'split' | 'matches' | 'clubs'>('split');

  // Filtros do Ranking de Ligas
  const [leagueSearch, setLeagueSearch] = useState<string>('');
  const [leagueFilter, setLeagueFilter] = useState<'all' | 'RECOMENDADA' | 'NEUTRA' | 'EVITAR'>('all');

  // Filtros do Ranking de Clubes
  const [clubSearch, setClubSearch] = useState<string>('');
  const [clubFilter, setClubFilter] = useState<'all' | 'MAIOR_ASSERTIVIDADE' | 'RISCO_RED' | 'EM_OBSERVACAO'>('all');

  // Estado de feedback de cópia
  const [copied, setCopied] = useState<boolean>(false);

  // Lista ativa de clubes favoritos (Supabase em tempo real com fallback para lista padrão)
  const activeFavorites = useMemo(() => {
    if (supabaseFavorites && supabaseFavorites.length > 0) {
      return supabaseFavorites;
    }
    return USER_FAVORITE_CLUBS_DATA;
  }, [supabaseFavorites]);

  // Base unificada de Bilhetes computada exclusivamente das apostas manuais registradas no Balanço
  const unifiedTickets = useMemo<MasterTicket[]>(() => {
    if (!bets || bets.length === 0) return [];

    const validBets = bets.filter((b) => b && b.id && b.status !== 'Cancelada' && b.status !== 'Reembolsada');
    const converted: MasterTicket[] = validBets.map((b, idx) => {
      const mappedStatus: 'Ganha' | 'Perdida' | 'Pendente' =
        b.status === 'Ganha' ? 'Ganha' : b.status === 'Perdida' ? 'Perdida' : 'Pendente';

      const convertedLegs: MasterLeg[] =
        b.legs && b.legs.length > 0
          ? b.legs.map((leg) => {
              const parsed = parseTeamsFromMatchTitle(leg.matchTitle);
              const team1 = leg.team1 || parsed.team1 || '';
              const team2 = leg.team2 || parsed.team2 || '';

              const ft = leg.score?.ft || leg.settledScore;
              const scoreStr = Array.isArray(ft) && ft.length === 2 ? `${ft[0]}-${ft[1]}` : '-';
              const parsedScore = parseScoreString(scoreStr);
              const totalGoals = parsedScore ? parsedScore.h + parsedScore.a : 0;

              const legStatus: 'green' | 'red' | 'pending' =
                leg.status === 'green' ? 'green' : leg.status === 'red' ? 'red' : 'pending';

              return {
                matchTitle: leg.matchTitle || `${team1} x ${team2}`,
                team1,
                team2,
                league: leg.leagueName || leg.league || leg.competition || 'Competição',
                country:
                  activeFavorites.find((f) => normalizeTeamName(f.name) === normalizeTeamName(team1))?.country ||
                  activeFavorites.find((f) => normalizeTeamName(f.name) === normalizeTeamName(team2))?.country ||
                  'Internacional',
                score: scoreStr,
                totalGoals,
                status: legStatus,
                market: leg.market || 'OVER_1_5',
                marketLabel: leg.marketLabel || 'Mais de 1.5 gols',
              };
            })
          : [];

      const greenCount = convertedLegs.filter((l) => l.status === 'green').length;
      const redCount = convertedLegs.filter((l) => l.status === 'red').length;
      const pendingCount = convertedLegs.filter((l) => l.status === 'pending').length;

      return {
        ticketNumber: validBets.length - idx,
        id: b.id,
        date: b.date || '',
        title: b.title || '',
        odd: Number(b.odd) || 0,
        amount: Number(b.amount) || 0,
        profit: Number(b.profit) || 0,
        status: mappedStatus,
        format: b.format || 'Simples',
        totalLegsCount: convertedLegs.length,
        greenLegsCount: greenCount,
        redLegsCount: redCount,
        pendingLegsCount: pendingCount,
        legs: convertedLegs,
      };
    });

    return converted.sort((a, b) => {
      const dateCmp = (b.date || '').localeCompare(a.date || '');
      if (dateCmp !== 0) return dateCmp;
      return b.ticketNumber - a.ticketNumber;
    });
  }, [bets]);

  // Meses disponíveis dinamicamente nos bilhetes
  const availableMonths = useMemo(() => {
    const months = new Set<string>();
    unifiedTickets.forEach((t) => {
      if (t.date && t.date.length >= 7) {
        months.add(t.date.slice(0, 7));
      }
    });
    return Array.from(months).sort((a, b) => b.localeCompare(a));
  }, [unifiedTickets]);

  // Análise completa de Time Favorito em Casa (Mandante) vs Fora de Casa (Visitante)
  const homeAwayAnalysis = useMemo(() => {
    const allAppearances: FavoriteLegAppearance[] = [];
    let bothFavoritesLegsCount = 0;

    unifiedTickets.forEach((ticket) => {
      ticket.legs.forEach((leg, legIndex) => {
        const isHomeFav = isTeamNameInFavorites(leg.team1, activeFavorites);
        const isAwayFav = isTeamNameInFavorites(leg.team2, activeFavorites);
        const isBoth = isHomeFav && isAwayFav;

        if (isBoth) {
          bothFavoritesLegsCount++;
        }

        if (excludeBothFavorites && isBoth) {
          return;
        }

        const parsedScore = parseScoreString(leg.score);

        if (isHomeFav) {
          const favoriteWonMatch = parsedScore ? parsedScore.h > parsedScore.a : null;
          allAppearances.push({
            id: `${ticket.id}_leg_${legIndex}_home`,
            ticketNumber: ticket.ticketNumber,
            ticketId: ticket.id,
            ticketDate: ticket.date,
            ticketTitle: ticket.title,
            ticketOdd: ticket.odd,
            ticketStatus: ticket.status,
            mando: 'home',
            favoriteTeam: leg.team1,
            opponentTeam: leg.team2,
            isBothFavorites: isBoth,
            matchTitle: leg.matchTitle,
            team1: leg.team1,
            team2: leg.team2,
            score: leg.score,
            totalGoals: leg.totalGoals,
            status: leg.status,
            league: leg.league,
            country: leg.country,
            marketLabel: leg.marketLabel,
            favoriteWonMatch,
          });
        }

        if (isAwayFav) {
          const favoriteWonMatch = parsedScore ? parsedScore.a > parsedScore.h : null;
          allAppearances.push({
            id: `${ticket.id}_leg_${legIndex}_away`,
            ticketNumber: ticket.ticketNumber,
            ticketId: ticket.id,
            ticketDate: ticket.date,
            ticketTitle: ticket.title,
            ticketOdd: ticket.odd,
            ticketStatus: ticket.status,
            mando: 'away',
            favoriteTeam: leg.team2,
            opponentTeam: leg.team1,
            isBothFavorites: isBoth,
            matchTitle: leg.matchTitle,
            team1: leg.team1,
            team2: leg.team2,
            score: leg.score,
            totalGoals: leg.totalGoals,
            status: leg.status,
            league: leg.league,
            country: leg.country,
            marketLabel: leg.marketLabel,
            favoriteWonMatch,
          });
        }
      });
    });

    // Filtra por mês para que os cards comparativos reflitam o mês selecionado quando escolhido
    const monthScopedAppearances =
      favMonthFilter === 'all'
        ? allAppearances
        : allAppearances.filter((a) => a.ticketDate.startsWith(favMonthFilter));

    const computeStats = (items: FavoriteLegAppearance[]) => {
      const total = items.length;
      const greens = items.filter((i) => i.status === 'green').length;
      const reds = items.filter((i) => i.status === 'red').length;
      const pendings = items.filter((i) => i.status === 'pending').length;
      const settled = greens + reds;
      const winRate = settled > 0 ? Number(((greens / settled) * 100).toFixed(1)) : 0;
      const redRate = settled > 0 ? Number(((reds / settled) * 100).toFixed(1)) : 0;
      const finishedWithScore = items.filter((i) => parseScoreString(i.score) !== null && i.status !== 'pending');
      const totalGoalsSum = finishedWithScore.reduce((acc, cur) => acc + cur.totalGoals, 0);
      const avgGoals =
        finishedWithScore.length > 0
          ? Number((totalGoalsSum / finishedWithScore.length).toFixed(2))
          : 0;
      const teamWins = items.filter((i) => i.favoriteWonMatch === true && i.status !== 'pending').length;
      const teamWinRate =
        finishedWithScore.length > 0
          ? Number(((teamWins / finishedWithScore.length) * 100).toFixed(1))
          : 0;

      return {
        total,
        greens,
        reds,
        pendings,
        settled,
        winRate,
        redRate,
        avgGoals,
        teamWins,
        teamWinRate,
      };
    };

    const homeItems = monthScopedAppearances.filter((a) => a.mando === 'home');
    const awayItems = monthScopedAppearances.filter((a) => a.mando === 'away');
    const homeStats = computeStats(homeItems);
    const awayStats = computeStats(awayItems);

    // Lista filtrada pelos controles do usuário (sem filtro de mando para os painéis lado a lado)
    const baseFiltered = monthScopedAppearances.filter((item) => {
      if (favResultFilter !== 'all' && item.status !== favResultFilter) return false;
      if (favSearch.trim()) {
        const q = favSearch.toLowerCase();
        const matchesQuery =
          item.favoriteTeam.toLowerCase().includes(q) ||
          item.opponentTeam.toLowerCase().includes(q) ||
          item.matchTitle.toLowerCase().includes(q) ||
          item.league.toLowerCase().includes(q) ||
          item.country.toLowerCase().includes(q);
        if (!matchesQuery) return false;
      }
      return true;
    });

    const filteredHomeList = baseFiltered.filter((item) => item.mando === 'home');
    const filteredAwayList = baseFiltered.filter((item) => item.mando === 'away');
    const filteredList =
      favMandoFilter === 'all'
        ? baseFiltered
        : baseFiltered.filter((item) => item.mando === favMandoFilter);

    // Ranking por clube favorito: Casa vs Fora
    const clubMap = new Map<
      string,
      {
        clubName: string;
        country: string;
        league: string;
        homeTotal: number;
        homeGreens: number;
        homeReds: number;
        awayTotal: number;
        awayGreens: number;
        awayReds: number;
      }
    >();

    monthScopedAppearances.forEach((item) => {
      const key = normalizeTeamName(item.favoriteTeam) || item.favoriteTeam.toLowerCase();
      if (!clubMap.has(key)) {
        clubMap.set(key, {
          clubName: item.favoriteTeam,
          country: item.country,
          league: item.league,
          homeTotal: 0,
          homeGreens: 0,
          homeReds: 0,
          awayTotal: 0,
          awayGreens: 0,
          awayReds: 0,
        });
      }
      const entry = clubMap.get(key)!;
      if (item.mando === 'home') {
        entry.homeTotal++;
        if (item.status === 'green') entry.homeGreens++;
        if (item.status === 'red') entry.homeReds++;
      } else {
        entry.awayTotal++;
        if (item.status === 'green') entry.awayGreens++;
        if (item.status === 'red') entry.awayReds++;
      }
    });

    const clubRanking = Array.from(clubMap.values())
      .filter((c) => {
        if (!favSearch.trim()) return true;
        const q = favSearch.toLowerCase();
        return (
          c.clubName.toLowerCase().includes(q) ||
          c.country.toLowerCase().includes(q) ||
          c.league.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const totalB = b.homeTotal + b.awayTotal;
        const totalA = a.homeTotal + a.awayTotal;
        if (totalB !== totalA) return totalB - totalA;
        return b.homeGreens + b.awayGreens - (a.homeGreens + a.awayGreens);
      });

    return {
      totalOccurrences: allAppearances.length,
      monthScopedCount: monthScopedAppearances.length,
      bothFavoritesLegsCount,
      homeStats,
      awayStats,
      filteredHomeList,
      filteredAwayList,
      filteredList,
      clubRanking,
    };
  }, [
    unifiedTickets,
    activeFavorites,
    excludeBothFavorites,
    favMonthFilter,
    favMandoFilter,
    favResultFilter,
    favSearch,
  ]);

  // Resumo Geral 100% dinâmico a partir das apostas reais (zerado quando não há apostas)
  const summary = useMemo(() => {
    if (!unifiedTickets || unifiedTickets.length === 0) {
      return MASTER_RAIO_X_SUMMARY;
    }

    const greens = unifiedTickets.filter((t) => t.status === 'Ganha').length;
    const reds = unifiedTickets.filter((t) => t.status === 'Perdida').length;
    const pendings = unifiedTickets.filter((t) => t.status === 'Pendente').length;
    const settledTickets = greens + reds;
    const ticketWinRate = settledTickets > 0 ? Number(((greens / settledTickets) * 100).toFixed(1)) : 0;

    const allLegs = unifiedTickets.flatMap((t) => t.legs || []);
    const greenLegs = allLegs.filter((l) => l.status === 'green');
    const redLegs = allLegs.filter((l) => l.status === 'red');
    const settledLegs = greenLegs.length + redLegs.length;
    const legWinRate = settledLegs > 0 ? Number(((greenLegs.length / settledLegs) * 100).toFixed(1)) : 0;

    const greenLegsGoals = greenLegs.filter((l) => parseScoreString(l.score) !== null);
    const avgGoalsInGreens =
      greenLegsGoals.length > 0
        ? Number((greenLegsGoals.reduce((acc, l) => acc + l.totalGoals, 0) / greenLegsGoals.length).toFixed(2))
        : 0;

    const failedLegsGoals = redLegs.filter((l) => parseScoreString(l.score) !== null);
    const avgGoalsInFailedLegs =
      failedLegsGoals.length > 0
        ? Number((failedLegsGoals.reduce((acc, l) => acc + l.totalGoals, 0) / failedLegsGoals.length).toFixed(2))
        : 0;

    const redTickets = unifiedTickets.filter((t) => t.status === 'Perdida');
    const singleLegFails = redTickets.filter((t) => t.redLegsCount === 1).length;
    const singleLegFailRate = redTickets.length > 0 ? Math.round((singleLegFails / redTickets.length) * 100) : 0;

    return {
      totalTickets: unifiedTickets.length,
      totalGreens: greens,
      totalReds: reds,
      totalPendings: pendings,
      ticketWinRate,
      totalLegs: allLegs.length,
      totalLegsGreen: greenLegs.length,
      totalLegsRed: redLegs.length,
      legWinRate,
      avgGoalsInGreens,
      avgGoalsInFailedLegs,
      singleLegFailRate,
    };
  }, [unifiedTickets]);

  // Desempenho dinâmico mês a mês
  const monthlyBreakdown = useMemo(() => {
    const map = new Map<string, { month: string; total: number; greens: number; reds: number; pendings: number }>();
    unifiedTickets.forEach((t) => {
      const m = t.date && t.date.length >= 7 ? t.date.slice(0, 7) : 'Sem data';
      if (!map.has(m)) {
        map.set(m, { month: m, total: 0, greens: 0, reds: 0, pendings: 0 });
      }
      const entry = map.get(m)!;
      entry.total++;
      if (t.status === 'Ganha') entry.greens++;
      else if (t.status === 'Perdida') entry.reds++;
      else entry.pendings++;
    });
    return Array.from(map.values()).sort((a, b) => b.month.localeCompare(a.month));
  }, [unifiedTickets]);

  // Ranking dinâmico de Ligas a partir das apostas reais
  const computedLeagues = useMemo<MasterLeagueItem[]>(() => {
    const map = new Map<
      string,
      { name: string; country: string; totalMatches: number; greens: number; reds: number; pendings: number; totalGoals: number; scoredCount: number }
    >();
    unifiedTickets.forEach((t) => {
      t.legs.forEach((l) => {
        const key = (l.league || 'Competição').trim();
        if (!map.has(key)) {
          map.set(key, { name: key, country: l.country || 'Internacional', totalMatches: 0, greens: 0, reds: 0, pendings: 0, totalGoals: 0, scoredCount: 0 });
        }
        const entry = map.get(key)!;
        entry.totalMatches++;
        if (l.status === 'green') entry.greens++;
        else if (l.status === 'red') entry.reds++;
        else entry.pendings++;
        if (parseScoreString(l.score) !== null && l.status !== 'pending') {
          entry.totalGoals += l.totalGoals;
          entry.scoredCount++;
        }
      });
    });

    return Array.from(map.values())
      .map((entry) => {
        const settled = entry.greens + entry.reds;
        const winRate = settled > 0 ? Number(((entry.greens / settled) * 100).toFixed(1)) : 0;
        const avgGoals = entry.scoredCount > 0 ? Number((entry.totalGoals / entry.scoredCount).toFixed(2)) : 0;
        const classification: 'RECOMENDADA' | 'NEUTRA' | 'EVITAR' =
          winRate >= 75 && settled >= 2 ? 'RECOMENDADA' : winRate <= 60 && entry.reds >= 2 ? 'EVITAR' : 'NEUTRA';
        const tierLabel = classification === 'RECOMENDADA' ? 'Alta Confiança' : classification === 'EVITAR' ? 'Alto Risco' : 'Em Observação';
        return {
          name: entry.name,
          country: entry.country,
          totalMatches: entry.totalMatches,
          greens: entry.greens,
          reds: entry.reds,
          pendings: entry.pendings,
          totalGoals: entry.totalGoals,
          winRate,
          avgGoals,
          classification,
          tierLabel,
          recommendationNote: `${entry.greens} Greens e ${entry.reds} Reds em ${entry.totalMatches} jogos.`,
        };
      })
      .sort((a, b) => b.totalMatches - a.totalMatches || b.winRate - a.winRate);
  }, [unifiedTickets]);

  // Ranking dinâmico de Clubes a partir das apostas reais
  const computedClubs = useMemo<MasterClubItem[]>(() => {
    const map = new Map<
      string,
      { name: string; country: string; league: string; totalMatches: number; greens: number; reds: number; pendings: number; totalGoals: number; scoredCount: number; scores: string[] }
    >();
    const addClubLeg = (clubName: string, l: MasterLeg) => {
      if (!clubName) return;
      const key = normalizeTeamName(clubName) || clubName.toLowerCase();
      if (!map.has(key)) {
        map.set(key, { name: clubName, country: l.country || 'Internacional', league: l.league || 'Competição', totalMatches: 0, greens: 0, reds: 0, pendings: 0, totalGoals: 0, scoredCount: 0, scores: [] });
      }
      const entry = map.get(key)!;
      entry.totalMatches++;
      if (l.status === 'green') entry.greens++;
      else if (l.status === 'red') entry.reds++;
      else entry.pendings++;
      if (parseScoreString(l.score) !== null && l.status !== 'pending') {
        entry.totalGoals += l.totalGoals;
        entry.scoredCount++;
        entry.scores.push(l.score);
      }
    };

    unifiedTickets.forEach((t) => {
      t.legs.forEach((l) => {
        addClubLeg(l.team1, l);
        addClubLeg(l.team2, l);
      });
    });

    return Array.from(map.values())
      .map((entry) => {
        const settled = entry.greens + entry.reds;
        const winRate = settled > 0 ? Number(((entry.greens / settled) * 100).toFixed(1)) : 0;
        const avgGoals = entry.scoredCount > 0 ? Number((entry.totalGoals / entry.scoredCount).toFixed(2)) : 0;
        const category: 'MAIOR_ASSERTIVIDADE' | 'RISCO_RED' | 'EM_OBSERVACAO' =
          winRate >= 80 && settled >= 2 ? 'MAIOR_ASSERTIVIDADE' : winRate <= 60 && entry.reds >= 2 ? 'RISCO_RED' : 'EM_OBSERVACAO';
        const recommendation: 'PRIORIZAR' | 'EVITAR' | 'MONITORAR' =
          category === 'MAIOR_ASSERTIVIDADE' ? 'PRIORIZAR' : category === 'RISCO_RED' ? 'EVITAR' : 'MONITORAR';
        return {
          name: entry.name,
          country: entry.country,
          league: entry.league,
          totalMatches: entry.totalMatches,
          greens: entry.greens,
          reds: entry.reds,
          pendings: entry.pendings,
          winRate,
          avgGoals,
          category,
          recommendation,
          diagnosticNote: `${entry.greens}G / ${entry.reds}R (${winRate}% de acerto)`,
          scores: entry.scores,
        };
      })
      .sort((a, b) => b.totalMatches - a.totalMatches || b.winRate - a.winRate);
  }, [unifiedTickets]);

  const topAssertiveClubs = useMemo(
    () => computedClubs.filter((c) => c.category === 'MAIOR_ASSERTIVIDADE'),
    [computedClubs]
  );

  const highRiskClubs = useMemo(
    () => computedClubs.filter((c) => c.category === 'RISCO_RED'),
    [computedClubs]
  );

  // REDs detalhados construídos dinamicamente dos bilhetes perdidos
  const computedDetailedReds = useMemo<DetailedRedTicket[]>(() => {
    return unifiedTickets
      .filter((t) => t.status === 'Perdida')
      .map((t) => {
        const failed = t.legs.filter((l) => l.status === 'red');
        const passed = t.legs.filter((l) => l.status === 'green');
        return {
          ticketNumber: t.ticketNumber,
          id: t.id,
          date: t.date,
          title: t.title,
          odd: t.odd,
          amount: t.amount,
          profit: t.profit,
          failedLegsCount: failed.length,
          passedLegsCount: passed.length,
          totalLegsCount: t.totalLegsCount,
          reasons: failed.map((l) => ({
            matchTitle: l.matchTitle,
            league: l.league,
            score: l.score,
            totalGoals: l.totalGoals,
            category: l.totalGoals === 0 ? 'DEFENSIVE_LOW_BLOCK' : 'LOW_VOLUME_OFFENSIVE',
            categoryLabel: l.totalGoals === 0 ? 'Placar 0-0' : 'Abaixo de 1.5 gols',
            context: `Partida finalizada em ${l.score} (${l.totalGoals} gol${l.totalGoals === 1 ? '' : 's'}).`,
            preRisk: 'Registrado dinamicamente no Balanço Financeiro.',
          })),
          passedLegs: passed.map((l) => ({
            matchTitle: l.matchTitle,
            league: l.league,
            score: l.score,
            status: 'green' as const,
          })),
        };
      });
  }, [unifiedTickets]);

  // Lista dos Bilhetes filtrados no Explorador (com filtro de Mando do Time Favorito)
  const filteredTickets = useMemo(() => {
    return unifiedTickets.filter((ticket) => {
      if (ticketStatusFilter !== 'all' && ticket.status !== ticketStatusFilter) return false;
      if (ticketMonthFilter !== 'all' && !ticket.date.startsWith(ticketMonthFilter)) return false;
      if (ticketMandoFilter !== 'all') {
        const hasMatch = ticket.legs.some((l) => {
          const f1 = isTeamNameInFavorites(l.team1, activeFavorites);
          const f2 = isTeamNameInFavorites(l.team2, activeFavorites);
          if (ticketMandoFilter === 'home') return f1;
          if (ticketMandoFilter === 'away') return f2;
          if (ticketMandoFilter === 'both') return f1 && f2;
          return true;
        });
        if (!hasMatch) return false;
      }
      if (ticketSearch.trim()) {
        const q = ticketSearch.toLowerCase();
        const inTitle = ticket.title.toLowerCase().includes(q);
        const inMatch = ticket.legs.some(
          (l) =>
            l.matchTitle.toLowerCase().includes(q) ||
            l.league.toLowerCase().includes(q) ||
            l.country.toLowerCase().includes(q)
        );
        if (!inTitle && !inMatch) return false;
      }
      return true;
    });
  }, [unifiedTickets, ticketStatusFilter, ticketMonthFilter, ticketMandoFilter, ticketSearch, activeFavorites]);

  // REDs detalhados filtrados por mando do favorito
  const filteredDetailedReds = useMemo(() => {
    if (redMandoFilter === 'all') return computedDetailedReds;
    return computedDetailedReds.filter((r) =>
      r.reasons.some((fail) => {
        const { team1, team2 } = parseTeamsFromMatchTitle(fail.matchTitle);
        if (redMandoFilter === 'home') return isTeamNameInFavorites(team1, activeFavorites);
        if (redMandoFilter === 'away') return isTeamNameInFavorites(team2, activeFavorites);
        return true;
      })
    );
  }, [computedDetailedReds, redMandoFilter, activeFavorites]);

  // Ligas filtradas
  const filteredLeagues = useMemo(() => {
    return computedLeagues.filter((l) => {
      if (leagueFilter !== 'all' && l.classification !== leagueFilter) return false;
      if (leagueSearch.trim()) {
        const q = leagueSearch.toLowerCase();
        return l.name.toLowerCase().includes(q) || l.country.toLowerCase().includes(q);
      }
      return true;
    });
  }, [computedLeagues, leagueFilter, leagueSearch]);

  // Clubes filtrados
  const filteredClubs = useMemo(() => {
    return computedClubs.filter((c) => {
      if (clubFilter !== 'all' && c.category !== clubFilter) return false;
      if (clubSearch.trim()) {
        const q = clubSearch.toLowerCase();
        return (
          c.name.toLowerCase().includes(q) ||
          c.country.toLowerCase().includes(q) ||
          c.league.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [computedClubs, clubFilter, clubSearch]);

  const handleCopySummary = () => {
    const text = `📊 RAIO-X EXECUTIVO DE REDS E GREENS (BALANÇO FINANCEIRO REAL)
==================================================
Total de Apostas: ${summary.totalTickets}
🟢 GREENS: ${summary.totalGreens}
🔴 REDS: ${summary.totalReds}
⏳ Pendentes: ${summary.totalPendings}
Assertividade dos Bilhetes: ${summary.ticketWinRate}%
Assertividade Individual por Partida: ${summary.legWinRate}%
Média de Gols nos GREENS: ${summary.avgGoalsInGreens} gols/jogo
Falhas por 1 partida isolada nos REDs: ${summary.singleLegFailRate}%`;

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  // Renderizador reutilizável da lista de jogos individuais desagrupados (com numeração de Greens e Reds)
  const renderNumberedIndividualList = (items: FavoriteLegAppearance[], compact = false) => {
    if (items.length === 0) {
      return (
        <div className="text-center py-8 text-slate-400 text-xs bg-slate-950/60 rounded-xl border border-slate-800/60">
          Nenhuma partida individual encontrada com os filtros selecionados.
        </div>
      );
    }

    let greenCounter = 0;
    let redCounter = 0;
    let pendingCounter = 0;

    return (
      <div className="space-y-2 max-h-[560px] overflow-y-auto pr-1">
        {items.map((item, idx) => {
          const isGreen = item.status === 'green';
          const isRed = item.status === 'red';
          const statusNum = isGreen ? ++greenCounter : isRed ? ++redCounter : ++pendingCounter;

          return (
            <div
              key={item.id}
              className={`p-3 rounded-xl border transition flex items-start justify-between gap-2.5 ${
                isGreen
                  ? 'bg-emerald-950/15 border-emerald-800/35 hover:border-emerald-700/60'
                  : isRed
                  ? 'bg-rose-950/15 border-rose-800/35 hover:border-rose-700/60'
                  : 'bg-slate-950 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                {/* Número sequencial do jogo na lista */}
                <span
                  className={`w-7 h-7 rounded-lg text-[11px] font-black flex items-center justify-center shrink-0 mt-0.5 ${
                    isGreen
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : isRed
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                      : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  }`}
                  title={`Jogo #${idx + 1} da lista`}
                >
                  #{idx + 1}
                </span>

                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                        item.mando === 'home'
                          ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40'
                          : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                      }`}
                    >
                      {item.mando === 'home' ? (
                        <>
                          <Home className="w-2.5 h-2.5" /> Casa
                        </>
                      ) : (
                        <>
                          <Plane className="w-2.5 h-2.5" /> Fora
                        </>
                      )}
                    </span>

                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-bold">
                      <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                      {item.favoriteTeam}
                    </span>

                    {item.isBothFavorites && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-300 border border-purple-500/30 text-[10px] font-bold">
                        <Swords className="w-2.5 h-2.5" /> Fav x Fav
                      </span>
                    )}
                  </div>

                  {/* Placar e Confronto Individual */}
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-white">
                    <span className={item.mando === 'home' ? 'text-indigo-300 underline decoration-indigo-500/50' : 'text-slate-200'}>
                      {item.team1}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-800 text-white font-black text-[11px]">
                      {item.score}
                    </span>
                    <span className={item.mando === 'away' ? 'text-cyan-300 underline decoration-cyan-500/50' : 'text-slate-200'}>
                      {item.team2}
                    </span>
                  </div>

                  {/* Metadados compactos + origem do bilhete */}
                  <div className={`text-[10px] text-slate-400 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 ${compact ? 'leading-tight' : ''}`}>
                    <span>{item.ticketDate.split('-').reverse().join('/')}</span>
                    <span>•</span>
                    <span>{item.league}</span>
                    {!compact && <span>({item.country})</span>}
                    <span>•</span>
                    <span className="text-slate-500">Origem: Bilhete #{item.ticketNumber}</span>
                  </div>
                </div>
              </div>

              {/* Badge com numeração específica de Green ou Red */}
              <span
                className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase border shrink-0 whitespace-nowrap ${
                  isGreen
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : isRed
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                    : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                }`}
              >
                {isGreen ? `🟢 GREEN #${statusNum}` : isRed ? `🔴 RED #${statusNum}` : `⏳ PEND #${statusNum}`}
              </span>
            </div>
          );
        })}
      </div>
    );
  };

  // Bloco completo de Comparação Casa vs Fora + Listas Individuais Desagrupadas
  const renderCasaVsForaBoard = () => {
    const diff = Number((homeAwayAnalysis.homeStats.winRate - homeAwayAnalysis.awayStats.winRate).toFixed(1));
    const homeWon = diff > 0;
    const tie = diff === 0;

    return (
      <div className="space-y-5">
        {/* Banner de Diagnóstico Direto */}
        <div className="bg-gradient-to-br from-indigo-950/40 via-slate-900 to-slate-900 p-4 sm:p-5 rounded-2xl border border-indigo-800/40 space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="p-2.5 rounded-xl bg-indigo-500/20 text-indigo-400 shrink-0">
                <ArrowLeftRight className="w-6 h-6" />
              </span>
              <div>
                <h3 className="text-base sm:text-xl font-bold text-white">
                  Jogos Individuais Desagrupados: Time Favorito em Casa vs Fora de Casa
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 mt-0.5 max-w-3xl">
                  Todos os jogos dos <strong>{unifiedTickets.length} bilhetes</strong> foram desagrupados em partidas individuais para você auditar exatamente quantos <strong>Greens</strong> e <strong>Reds</strong> os times favoritos tiveram jogando <strong>Em Casa</strong> vs <strong>Fora de Casa</strong>.
                </p>
              </div>
            </div>

            <div
              className={`px-3.5 py-2.5 rounded-xl border text-xs shrink-0 ${
                tie
                  ? 'bg-slate-800/80 border-slate-700 text-slate-200'
                  : homeWon
                  ? 'bg-emerald-950/40 border-emerald-700/50 text-emerald-300'
                  : 'bg-cyan-950/40 border-cyan-700/50 text-cyan-300'
              }`}
            >
              <span className="text-[10px] uppercase font-bold tracking-wider block opacity-80">
                Melhor Assertividade
              </span>
              <span className="font-extrabold text-sm flex items-center gap-1.5 mt-0.5">
                {tie ? (
                  '⚖️ Empate Técnico'
                ) : homeWon ? (
                  <>
                    <Home className="w-4 h-4 text-emerald-400" />
                    Favorito em Casa (+{Math.abs(diff)}%)
                  </>
                ) : (
                  <>
                    <Plane className="w-4 h-4 text-cyan-400" />
                    Favorito Fora (+{Math.abs(diff)}%)
                  </>
                )}
              </span>
            </div>
          </div>
        </div>

        {/* DOIS COMPARATIVOS LADO A LADO: EM CASA vs FORA DE CASA */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Card 1: Time Favorito Jogando EM CASA */}
          <div
            className={`rounded-2xl border p-4 sm:p-5 space-y-4 transition ${
              favMandoFilter === 'home' && favSubView === 'matches'
                ? 'bg-indigo-950/30 border-indigo-500/70 shadow-lg shadow-indigo-950/40'
                : 'bg-slate-900 border-slate-800 hover:border-indigo-700/50'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                  <Home className="w-5 h-5" />
                </span>
                <div>
                  <h4 className="text-sm sm:text-base font-extrabold text-white">
                    Time Favorito Jogando em Casa
                  </h4>
                  <span className="text-[11px] text-slate-400">
                    {homeAwayAnalysis.homeStats.total} jogos individuais como mandante
                  </span>
                </div>
              </div>
              <span className="text-xl sm:text-2xl font-black text-emerald-400">
                {homeAwayAnalysis.homeStats.winRate}%
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                <span className="text-[10px] text-slate-400 block">Jogos</span>
                <span className="text-base sm:text-lg font-bold text-white">
                  {homeAwayAnalysis.homeStats.total}
                </span>
              </div>
              <div className="bg-emerald-950/30 border border-emerald-800/40 rounded-xl p-2.5">
                <span className="text-[10px] text-emerald-400 font-semibold block">Greens</span>
                <span className="text-base sm:text-lg font-extrabold text-emerald-400">
                  {homeAwayAnalysis.homeStats.greens}
                </span>
              </div>
              <div className="bg-rose-950/30 border border-rose-800/40 rounded-xl p-2.5">
                <span className="text-[10px] text-rose-400 font-semibold block">Reds</span>
                <span className="text-base sm:text-lg font-extrabold text-rose-400">
                  {homeAwayAnalysis.homeStats.reds}
                </span>
              </div>
              <div className="bg-amber-950/20 border border-amber-800/40 rounded-xl p-2.5">
                <span className="text-[10px] text-amber-400 font-semibold block">Pend.</span>
                <span className="text-base sm:text-lg font-extrabold text-amber-400">
                  {homeAwayAnalysis.homeStats.pendings}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px] font-semibold">
                <span className="text-emerald-400">
                  🟢 {homeAwayAnalysis.homeStats.greens} Greens ({homeAwayAnalysis.homeStats.winRate}%)
                </span>
                <span className="text-rose-400">
                  🔴 {homeAwayAnalysis.homeStats.reds} Reds ({homeAwayAnalysis.homeStats.redRate}%)
                </span>
              </div>
              <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden flex">
                <div
                  className="bg-emerald-500 h-full transition-all duration-300"
                  style={{ width: `${homeAwayAnalysis.homeStats.winRate}%` }}
                />
                <div
                  className="bg-rose-500 h-full transition-all duration-300"
                  style={{ width: `${homeAwayAnalysis.homeStats.redRate}%` }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs gap-2">
              <div className="text-slate-400">
                Média gols: <strong className="text-white">{homeAwayAnalysis.homeStats.avgGoals}</strong>/jogo • Vitórias:{' '}
                <strong className="text-indigo-300">{homeAwayAnalysis.homeStats.teamWinRate}%</strong>
              </div>
              <button
                onClick={() => {
                  setFavSubView('matches');
                  setFavMandoFilter(favMandoFilter === 'home' ? 'all' : 'home');
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition shrink-0 ${
                  favSubView === 'matches' && favMandoFilter === 'home'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-800 text-indigo-300 hover:bg-slate-700'
                }`}
              >
                {favSubView === 'matches' && favMandoFilter === 'home' ? '✓ Só Casa' : 'Focar Só Casa'}
              </button>
            </div>
          </div>

          {/* Card 2: Time Favorito Jogando FORA DE CASA */}
          <div
            className={`rounded-2xl border p-4 sm:p-5 space-y-4 transition ${
              favMandoFilter === 'away' && favSubView === 'matches'
                ? 'bg-cyan-950/30 border-cyan-500/70 shadow-lg shadow-cyan-950/40'
                : 'bg-slate-900 border-slate-800 hover:border-cyan-700/50'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="p-2 rounded-xl bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                  <Plane className="w-5 h-5" />
                </span>
                <div>
                  <h4 className="text-sm sm:text-base font-extrabold text-white">
                    Time Favorito Jogando Fora de Casa
                  </h4>
                  <span className="text-[11px] text-slate-400">
                    {homeAwayAnalysis.awayStats.total} jogos individuais como visitante
                  </span>
                </div>
              </div>
              <span className="text-xl sm:text-2xl font-black text-emerald-400">
                {homeAwayAnalysis.awayStats.winRate}%
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5">
                <span className="text-[10px] text-slate-400 block">Jogos</span>
                <span className="text-base sm:text-lg font-bold text-white">
                  {homeAwayAnalysis.awayStats.total}
                </span>
              </div>
              <div className="bg-emerald-950/30 border border-emerald-800/40 rounded-xl p-2.5">
                <span className="text-[10px] text-emerald-400 font-semibold block">Greens</span>
                <span className="text-base sm:text-lg font-extrabold text-emerald-400">
                  {homeAwayAnalysis.awayStats.greens}
                </span>
              </div>
              <div className="bg-rose-950/30 border border-rose-800/40 rounded-xl p-2.5">
                <span className="text-[10px] text-rose-400 font-semibold block">Reds</span>
                <span className="text-base sm:text-lg font-extrabold text-rose-400">
                  {homeAwayAnalysis.awayStats.reds}
                </span>
              </div>
              <div className="bg-amber-950/20 border border-amber-800/40 rounded-xl p-2.5">
                <span className="text-[10px] text-amber-400 font-semibold block">Pend.</span>
                <span className="text-base sm:text-lg font-extrabold text-amber-400">
                  {homeAwayAnalysis.awayStats.pendings}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px] font-semibold">
                <span className="text-emerald-400">
                  🟢 {homeAwayAnalysis.awayStats.greens} Greens ({homeAwayAnalysis.awayStats.winRate}%)
                </span>
                <span className="text-rose-400">
                  🔴 {homeAwayAnalysis.awayStats.reds} Reds ({homeAwayAnalysis.awayStats.redRate}%)
                </span>
              </div>
              <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden flex">
                <div
                  className="bg-emerald-500 h-full transition-all duration-300"
                  style={{ width: `${homeAwayAnalysis.awayStats.winRate}%` }}
                />
                <div
                  className="bg-rose-500 h-full transition-all duration-300"
                  style={{ width: `${homeAwayAnalysis.awayStats.redRate}%` }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs gap-2">
              <div className="text-slate-400">
                Média gols: <strong className="text-white">{homeAwayAnalysis.awayStats.avgGoals}</strong>/jogo • Vitórias:{' '}
                <strong className="text-cyan-300">{homeAwayAnalysis.awayStats.teamWinRate}%</strong>
              </div>
              <button
                onClick={() => {
                  setFavSubView('matches');
                  setFavMandoFilter(favMandoFilter === 'away' ? 'all' : 'away');
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition shrink-0 ${
                  favSubView === 'matches' && favMandoFilter === 'away'
                    ? 'bg-cyan-600 text-white'
                    : 'bg-slate-800 text-cyan-300 hover:bg-slate-700'
                }`}
              >
                {favSubView === 'matches' && favMandoFilter === 'away' ? '✓ Só Fora' : 'Focar Só Fora'}
              </button>
            </div>
          </div>
        </div>

        {/* BARRA DE FILTROS + LISTAS INDIVIDUAIS DESAGRUPADAS */}
        <div className="bg-slate-900 rounded-2xl border border-slate-800 p-4 sm:p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h4 className="text-base font-bold text-white flex items-center gap-2">
                <ListFilter className="w-5 h-5 text-indigo-400" />
                Auditoria Individual de Partidas (Bilhetes Desagrupados)
              </h4>
              <p className="text-xs text-slate-400">
                Cada partida aparece separada e numerada com a contagem exata de Greens e Reds em Casa e Fora de Casa.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 self-start lg:self-auto">
              <button
                onClick={() => setFavSubView('split')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  favSubView === 'split'
                    ? 'bg-indigo-600 text-white shadow'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                ⚖️ Lado a Lado (Casa | Fora)
              </button>
              <button
                onClick={() => setFavSubView('matches')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  favSubView === 'matches'
                    ? 'bg-indigo-600 text-white shadow'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                📋 Lista Única ({homeAwayAnalysis.filteredList.length})
              </button>
              <button
                onClick={() => setFavSubView('clubs')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  favSubView === 'clubs'
                    ? 'bg-indigo-600 text-white shadow'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                🏆 Por Clube ({homeAwayAnalysis.clubRanking.length})
              </button>
            </div>
          </div>

          {/* Controles de Filtro */}
          <div className={`grid grid-cols-1 sm:grid-cols-2 ${favSubView === 'matches' ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-3 pt-3 border-t border-slate-800`}>
            {/* Mando (apenas na Lista Única, pois no Lado a Lado os dois já ficam visíveis) */}
            {favSubView === 'matches' && (
              <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800">
                {[
                  { id: 'all', label: 'Todos' },
                  { id: 'home', label: '🏠 Em Casa' },
                  { id: 'away', label: '✈️ Fora' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => setFavMandoFilter(opt.id as any)}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold transition ${
                      favMandoFilter === opt.id
                        ? 'bg-indigo-600 text-white shadow'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            {/* Resultado */}
            <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800">
              {[
                { id: 'all', label: 'Todos' },
                { id: 'green', label: '🟢 Greens' },
                { id: 'red', label: '🔴 Reds' },
                { id: 'pending', label: '⏳' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setFavResultFilter(opt.id as any)}
                  className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold transition ${
                    favResultFilter === opt.id
                      ? opt.id === 'green'
                        ? 'bg-emerald-600 text-white'
                        : opt.id === 'red'
                        ? 'bg-rose-600 text-white'
                        : 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Mês */}
            <div>
              <select
                value={favMonthFilter}
                onChange={(e) => setFavMonthFilter(e.target.value)}
                className="w-full h-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
              >
                <option value="all">Todos os Meses</option>
                {availableMonths.map((m) => (
                  <option key={m} value={m}>
                    Mês {m.split('-').reverse().join('/')}
                  </option>
                ))}
              </select>
            </div>

            {/* Busca */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                value={favSearch}
                onChange={(e) => setFavSearch(e.target.value)}
                placeholder="Buscar clube favorito, adversário ou liga..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Opção Favorito x Favorito + Contagem Geral Filtrada */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs pt-1">
            <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={excludeBothFavorites}
                onChange={(e) => setExcludeBothFavorites(e.target.checked)}
                className="rounded border-slate-700 bg-slate-950 text-indigo-600 focus:ring-indigo-500"
              />
              <span>
                Excluir confrontos <strong>Favorito x Favorito</strong> ({homeAwayAnalysis.bothFavoritesLegsCount} jogos onde os dois eram favoritos)
              </span>
            </label>

            {favSubView === 'matches' && (
              <div className="flex items-center gap-2 text-[11px] font-bold">
                <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  🟢 {homeAwayAnalysis.filteredList.filter((i) => i.status === 'green').length} Greens
                </span>
                <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-400 border border-rose-500/30">
                  🔴 {homeAwayAnalysis.filteredList.filter((i) => i.status === 'red').length} Reds
                </span>
                <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30">
                  ⏳ {homeAwayAnalysis.filteredList.filter((i) => i.status === 'pending').length} Pend.
                </span>
              </div>
            )}
          </div>

          {/* SUBVIEW A: DUAS LISTAS LADO A LADO (CASA | FORA) */}
          {favSubView === 'split' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Coluna Esquerda: FAVORITO EM CASA */}
              <div className="bg-slate-950/60 border border-indigo-900/50 rounded-2xl p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className="p-1.5 rounded-lg bg-indigo-500/20 text-indigo-300">
                      <Home className="w-4 h-4" />
                    </span>
                    <div>
                      <h5 className="text-xs sm:text-sm font-extrabold text-white">
                        Favorito em Casa ({homeAwayAnalysis.filteredHomeList.length})
                      </h5>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] font-bold">
                    <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                      🟢 {homeAwayAnalysis.filteredHomeList.filter((i) => i.status === 'green').length} Greens
                    </span>
                    <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-400 border border-rose-500/30">
                      🔴 {homeAwayAnalysis.filteredHomeList.filter((i) => i.status === 'red').length} Reds
                    </span>
                  </div>
                </div>
                {renderNumberedIndividualList(homeAwayAnalysis.filteredHomeList, true)}
              </div>

              {/* Coluna Direita: FAVORITO FORA DE CASA */}
              <div className="bg-slate-950/60 border border-cyan-900/50 rounded-2xl p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className="p-1.5 rounded-lg bg-cyan-500/20 text-cyan-300">
                      <Plane className="w-4 h-4" />
                    </span>
                    <div>
                      <h5 className="text-xs sm:text-sm font-extrabold text-white">
                        Favorito Fora de Casa ({homeAwayAnalysis.filteredAwayList.length})
                      </h5>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] font-bold">
                    <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                      🟢 {homeAwayAnalysis.filteredAwayList.filter((i) => i.status === 'green').length} Greens
                    </span>
                    <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-400 border border-rose-500/30">
                      🔴 {homeAwayAnalysis.filteredAwayList.filter((i) => i.status === 'red').length} Reds
                    </span>
                  </div>
                </div>
                {renderNumberedIndividualList(homeAwayAnalysis.filteredAwayList, true)}
              </div>
            </div>
          )}

          {/* SUBVIEW B: LISTA ÚNICA NUMERADA */}
          {favSubView === 'matches' && renderNumberedIndividualList(homeAwayAnalysis.filteredList, false)}

          {/* SUBVIEW C: TABELA POR CLUBE FAVORITO (CASA vs FORA) */}
          {favSubView === 'clubs' && (
            <div className="overflow-x-auto max-h-[560px] overflow-y-auto rounded-xl border border-slate-800">
              <table className="w-full text-xs text-left text-slate-300">
                <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800 sticky top-0 z-10">
                  <tr>
                    <th className="p-3">Clube Favorito</th>
                    <th className="p-3">País / Liga</th>
                    <th className="p-3 text-center text-indigo-300">🏠 Em Casa (G / R)</th>
                    <th className="p-3 text-center text-indigo-300">% Casa</th>
                    <th className="p-3 text-center text-cyan-300">✈️ Fora (G / R)</th>
                    <th className="p-3 text-center text-cyan-300">% Fora</th>
                    <th className="p-3 text-center">Melhor Mando</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {homeAwayAnalysis.clubRanking.map((c, idx) => {
                    const homeSettled = c.homeGreens + c.homeReds;
                    const awaySettled = c.awayGreens + c.awayReds;
                    const homePct = homeSettled > 0 ? Math.round((c.homeGreens / homeSettled) * 100) : null;
                    const awayPct = awaySettled > 0 ? Math.round((c.awayGreens / awaySettled) * 100) : null;
                    return (
                      <tr key={idx} className="hover:bg-slate-800/40 transition">
                        <td className="p-3 font-bold text-white">{c.clubName}</td>
                        <td className="p-3 text-slate-400">{c.country} • {c.league}</td>
                        <td className="p-3 text-center">
                          <span className="text-emerald-400 font-bold">{c.homeGreens}G</span>
                          <span className="text-slate-500 mx-1">/</span>
                          <span className="text-rose-400 font-bold">{c.homeReds}R</span>
                          <span className="text-[10px] text-slate-500 ml-1">({c.homeTotal})</span>
                        </td>
                        <td className="p-3 text-center font-bold text-indigo-300">
                          {homePct !== null ? `${homePct}%` : '-'}
                        </td>
                        <td className="p-3 text-center">
                          <span className="text-emerald-400 font-bold">{c.awayGreens}G</span>
                          <span className="text-slate-500 mx-1">/</span>
                          <span className="text-rose-400 font-bold">{c.awayReds}R</span>
                          <span className="text-[10px] text-slate-500 ml-1">({c.awayTotal})</span>
                        </td>
                        <td className="p-3 text-center font-bold text-cyan-300">
                          {awayPct !== null ? `${awayPct}%` : '-'}
                        </td>
                        <td className="p-3 text-center">
                          {homePct === null && awayPct === null ? (
                            <span className="text-slate-500">-</span>
                          ) : homePct !== null && (awayPct === null || homePct > awayPct) ? (
                            <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[10px] font-bold">
                              🏠 Casa
                            </span>
                          ) : awayPct !== null && (homePct === null || awayPct > homePct) ? (
                            <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-[10px] font-bold">
                              ✈️ Fora
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] font-bold">
                              ⚖️ Igual
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="w-full bg-slate-950 text-slate-100 rounded-2xl border border-slate-800 shadow-2xl overflow-hidden font-sans">
      {/* 1. TOPO: Identificação Clara & KPIs Dinâmicos */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-4 sm:px-6 py-6 border-b border-slate-800">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold uppercase tracking-wider mb-2">
              <Sparkles className="w-3.5 h-3.5" />
              Auditoria em Tempo Real
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight flex items-center gap-2">
              Raio-X de Reds & Greens
            </h1>
            <p className="text-slate-400 text-xs sm:text-sm mt-1 max-w-3xl">
              Diagnóstico preciso de todos os <strong>{summary.totalTickets} jogos/bilhetes</strong> registrados manualmente no Balanço Financeiro.
              Identificação nominal de <strong>{computedLeagues.length} ligas</strong> e avaliação completa de <strong>{computedClubs.length} clubes</strong> no mercado selecionado.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start md:self-auto">
            <button
              onClick={handleCopySummary}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition shadow-sm active:scale-95"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span className="text-emerald-400 font-semibold">Resumo Copiado!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copiar Resumo</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* 6 Indicadores Visuais de Alta Clareza */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-6">
          <div className="bg-slate-900/80 backdrop-blur-sm border border-slate-800/80 rounded-xl p-3">
            <span className="text-xs text-slate-400 font-medium block">Total de Apostas</span>
            <span className="text-xl sm:text-2xl font-bold text-white mt-1 block">
              {summary.totalTickets}
            </span>
            <span className="text-[10px] text-slate-500">{summary.totalTickets} registradas</span>
          </div>

          <div className="bg-emerald-950/20 border border-emerald-800/40 rounded-xl p-3">
            <span className="text-xs text-emerald-400 font-medium flex items-center justify-between">
              GREENS
              <CheckCircle2 className="w-3.5 h-3.5" />
            </span>
            <span className="text-xl sm:text-2xl font-bold text-emerald-400 mt-1 block">
              {summary.totalGreens}
            </span>
            <span className="text-[10px] text-emerald-500/80">Bilhetes Vitoriosos</span>
          </div>

          <div className="bg-rose-950/20 border border-rose-800/40 rounded-xl p-3">
            <span className="text-xs text-rose-400 font-medium flex items-center justify-between">
              REDS
              <XCircle className="w-3.5 h-3.5" />
            </span>
            <span className="text-xl sm:text-2xl font-bold text-rose-400 mt-1 block">
              {summary.totalReds}
            </span>
            <span className="text-[10px] text-rose-500/80">Auditados 1 a 1</span>
          </div>

          <div className="bg-amber-950/20 border border-amber-800/40 rounded-xl p-3">
            <span className="text-xs text-amber-400 font-medium flex items-center justify-between">
              Pendentes
              <Clock className="w-3.5 h-3.5" />
            </span>
            <span className="text-xl sm:text-2xl font-bold text-amber-400 mt-1 block">
              {summary.totalPendings}
            </span>
            <span className="text-[10px] text-amber-500/80">Em andamento</span>
          </div>

          <div className="bg-indigo-950/30 border border-indigo-800/40 rounded-xl p-3">
            <span className="text-xs text-indigo-300 font-medium block">Acerto em Bilhetes</span>
            <span className="text-xl sm:text-2xl font-bold text-indigo-400 mt-1 block">
              {summary.ticketWinRate}%
            </span>
            <span className="text-[10px] text-indigo-400/80">Bilhetes liquidados</span>
          </div>

          <div className="bg-cyan-950/30 border border-cyan-800/40 rounded-xl p-3">
            <span className="text-xs text-cyan-300 font-medium block">Acerto por Partida</span>
            <span className="text-xl sm:text-2xl font-bold text-cyan-400 mt-1 block">
              {summary.legWinRate}%
            </span>
            <span className="text-[10px] text-cyan-400/80">{summary.totalLegs} partidas avaliadas</span>
          </div>
        </div>
      </div>

      {/* 2. BARRA DE NAVEGAÇÃO ENTRE AS SEÇÕES */}
      <div className="bg-slate-900 border-b border-slate-800 px-2 sm:px-6 overflow-x-auto scrollbar-none flex gap-1 sm:gap-2 py-2.5">
        {[
          { id: 'visao-geral', label: '1. Visão Geral', icon: BarChart3 },
          { id: 'analise-greens', label: '2. Análise dos GREENS', icon: ShieldCheck, badge: `${summary.totalGreens}` },
          { id: 'analise-reds', label: '3. Análise dos REDS', icon: ShieldAlert, badge: `${summary.totalReds}` },
          { id: 'casa-vs-fora', label: '4. Casa vs Fora (Favorito)', icon: ArrowLeftRight, badge: `${homeAwayAnalysis.totalOccurrences}` },
          { id: 'ranking-ligas', label: '5. Ranking de Ligas', icon: Globe, badge: `${computedLeagues.length}` },
          { id: 'ranking-clubes', label: '6. Ranking de Clubes', icon: Award, badge: `${computedClubs.length}` },
          { id: 'clubes-recomendados', label: '7. Clubes Recomendados', icon: CheckCircle, badge: `${topAssertiveClubs.length}` },
          { id: 'clubes-evitar', label: '8. Clubes para Evitar', icon: AlertTriangle, badge: `${highRiskClubs.length}` },
          { id: 'recomendacoes-estrategicas', label: '9. Recomendações & Pesquisa', icon: Target },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all duration-200 ${
                isActive
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30 border border-indigo-500'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
              {tab.badge && (
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                    isActive ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 3. CONTEÚDO DAS 9 SEÇÕES */}
      <div className="p-4 sm:p-6 lg:p-8 space-y-6">
        {/* ======================================================== */}
        {/* 1. VISÃO GERAL */}
        {/* ======================================================== */}
        {activeTab === 'visao-geral' && (
          <div className="space-y-6">
            {/* Box Didático de Destaque */}
            <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-br from-indigo-950/40 via-slate-900 to-slate-900 border border-indigo-800/40 space-y-3">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-indigo-500/20 text-indigo-400">
                  <Zap className="w-5 h-5" />
                </span>
                <h2 className="text-lg sm:text-xl font-bold text-white">
                  Diagnóstico Central: {summary.legWinRate}% por Partida vs {summary.ticketWinRate}% nos Bilhetes
                </h2>
              </div>
              {summary.totalTickets === 0 ? (
                <p className="text-slate-400 text-xs sm:text-sm leading-relaxed max-w-4xl">
                  Nenhuma aposta registrada no Balanço Financeiro no momento. Adicione apostas manuais para acompanhar automaticamente a assertividade por partida, por bilhete, por liga e por clube favorito.
                </p>
              ) : (
                <p className="text-slate-300 text-xs sm:text-sm leading-relaxed max-w-4xl">
                  A auditoria de todos os <strong>{summary.totalTickets} bilhetes</strong> registrados demonstra taxa de acerto individual de{' '}
                  <strong className="text-cyan-400 font-bold">{summary.legWinRate}% por partida</strong> ({summary.totalLegsGreen} acertos em {summary.totalLegs} seleções) e{' '}
                  <strong className="text-indigo-400 font-bold">{summary.ticketWinRate}% nos bilhetes liquidados</strong>.
                </p>
              )}
            </div>

            {/* Comparativo Mês a Mês */}
            <div>
              <h3 className="text-base sm:text-lg font-bold text-white mb-3 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-indigo-400" />
                Desempenho por Mês
              </h3>
              {monthlyBreakdown.length === 0 ? (
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 text-center text-xs text-slate-400">
                  Sem registros mensais até o momento.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {monthlyBreakdown.map((m) => {
                    const settled = m.greens + m.reds;
                    const greenPct = settled > 0 ? Math.round((m.greens / settled) * 100) : 0;
                    const redPct = settled > 0 ? Math.round((m.reds / settled) * 100) : 0;
                    const label = m.month.includes('-') ? m.month.split('-').reverse().join(' / ') : m.month;
                    return (
                      <div key={m.month} className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2.5">
                        <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                          <span className="font-bold text-white text-sm">{label}</span>
                          <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">{m.total} Bilhetes</span>
                        </div>
                        <div className="text-xs space-y-1.5 text-slate-300">
                          <div className="flex justify-between">
                            <span className="text-emerald-400 font-medium">Greens:</span>
                            <span className="font-bold text-white">{m.greens} ({greenPct}%)</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-rose-400 font-medium">Reds:</span>
                            <span className="font-bold text-white">{m.reds} ({redPct}%)</span>
                          </div>
                          {m.pendings > 0 && (
                            <div className="flex justify-between">
                              <span className="text-amber-400 font-medium">Pendentes:</span>
                              <span className="font-bold text-amber-400">{m.pendings} aguardando</span>
                            </div>
                          )}
                        </div>
                        <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden flex">
                          <div className="bg-emerald-500 h-full" style={{ width: `${greenPct}%` }} />
                          <div className="bg-rose-500 h-full" style={{ width: `${redPct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Explorador de Todos os Bilhetes / Jogos Individuais */}
            <div className="bg-slate-900 rounded-2xl border border-slate-800 p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                    <Compass className="w-5 h-5 text-indigo-400" />
                    Varredura Completa: Bilhetes vs Jogos Individuais (Casa vs Fora)
                  </h3>
                  <p className="text-xs text-slate-400">
                    Alterne entre os bilhetes agrupados ou desagrupe todas as partidas para auditar os jogos individuais do time favorito em casa e fora.
                  </p>
                </div>

                {/* Alternância direta entre Bilhetes Agrupados e Jogos Individuais Desagrupados */}
                <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
                  <button
                    onClick={() => setExplorerMode('tickets')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                      explorerMode === 'tickets'
                        ? 'bg-indigo-600 text-white shadow'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    🎫 Por Bilhetes ({unifiedTickets.length})
                  </button>
                  <button
                    onClick={() => setExplorerMode('individual')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                      explorerMode === 'individual'
                        ? 'bg-emerald-600 text-white shadow'
                        : 'bg-slate-800 text-emerald-300 border border-emerald-700/40 hover:bg-slate-700'
                    }`}
                  >
                    ⚽ Jogos Individuais (Casa vs Fora: {homeAwayAnalysis.monthScopedCount})
                  </button>
                </div>
              </div>

              {explorerMode === 'individual' ? (
                renderCasaVsForaBoard()
              ) : (
                <>
                  {/* Controles de Filtro do Explorador por Bilhetes */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-800">
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={ticketSearch}
                        onChange={(e) => setTicketSearch(e.target.value)}
                        placeholder="Buscar time, liga ou país..."
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div>
                      <select
                        value={ticketStatusFilter}
                        onChange={(e) => setTicketStatusFilter(e.target.value as any)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                      >
                        <option value="all">Todos os Resultados (Greens, Reds e Pendentes)</option>
                        <option value="Ganha">Apenas GREENS (Vencedores)</option>
                        <option value="Perdida">Apenas REDS (Perdidos)</option>
                        <option value="Pendente">Apenas Pendentes</option>
                      </select>
                    </div>

                    <div>
                      <select
                        value={ticketMandoFilter}
                        onChange={(e) => setTicketMandoFilter(e.target.value as any)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                      >
                        <option value="all">Mando do Favorito: Todos</option>
                        <option value="home">🏠 Favorito Jogando em Casa</option>
                        <option value="away">✈️ Favorito Jogando Fora de Casa</option>
                        <option value="both">⚔️ Duelo Favorito x Favorito</option>
                      </select>
                    </div>

                    <div>
                      <select
                        value={ticketMonthFilter}
                        onChange={(e) => setTicketMonthFilter(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                      >
                        <option value="all">Todos os Meses</option>
                        {availableMonths.map((m) => (
                          <option key={m} value={m}>
                            {m.split('-').reverse().join('/')}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Atalho contextual para desagrupar imediatamente */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-800 text-xs">
                    <span className="text-slate-400">
                      Exibindo <strong className="text-white">{filteredTickets.length}</strong> de {unifiedTickets.length} bilhetes agrupados.
                    </span>
                    <button
                      onClick={() => {
                        if (ticketMandoFilter === 'home' || ticketMandoFilter === 'away') {
                          setFavMandoFilter(ticketMandoFilter);
                          setFavSubView('matches');
                        } else {
                          setFavSubView('split');
                        }
                        setExplorerMode('individual');
                      }}
                      className="text-emerald-400 hover:text-emerald-300 font-bold text-left sm:text-right transition"
                    >
                      ⚽ Desagrupar bilhetes e listar jogos individuais (Casa vs Fora) →
                    </button>
                  </div>

                  {/* Lista dos Bilhetes */}
                  <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
                    {filteredTickets.length === 0 ? (
                      <div className="text-center py-8 text-xs text-slate-400 bg-slate-950/60 rounded-xl border border-slate-800">
                        Nenhum bilhete registrado ainda no Balanço Financeiro.
                      </div>
                    ) : null}
                {filteredTickets.map((t) => {
                  const isExpanded = expandedTicketId === t.id;
                  const isGreen = t.status === 'Ganha';
                  const isRed = t.status === 'Perdida';

                  return (
                    <div
                      key={t.id}
                      className={`p-3.5 rounded-xl border transition ${
                        isGreen
                          ? 'bg-emerald-950/10 border-emerald-800/30 hover:border-emerald-700/50'
                          : isRed
                          ? 'bg-rose-950/10 border-rose-800/30 hover:border-rose-700/50'
                          : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`w-6 h-6 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 ${
                              isGreen
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : isRed
                                ? 'bg-rose-500/20 text-rose-400'
                                : 'bg-amber-500/20 text-amber-400'
                            }`}
                          >
                            #{t.ticketNumber}
                          </span>
                          <div>
                            <span className="text-xs font-bold text-white block line-clamp-1">{t.title}</span>
                            <span className="text-[10px] text-slate-400">
                              {t.date} • Odd @{t.odd.toFixed(2)} • {t.greenLegsCount} Greens / {t.redLegsCount} Reds
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 self-end sm:self-auto">
                          <span
                            className={`text-[10px] font-black uppercase px-2 py-0.5 rounded ${
                              isGreen
                                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                                : isRed
                                ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                                : 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                            }`}
                          >
                            {t.status}
                          </span>
                          <button
                            onClick={() => setExpandedTicketId(isExpanded ? null : t.id)}
                            className="p-1 rounded bg-slate-800 text-slate-300 hover:bg-slate-700 transition"
                          >
                            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>

                      {/* 3 Jogos Detalhados */}
                      {isExpanded && (
                        <div className="mt-3 pt-3 border-t border-slate-800 space-y-2 animate-fade-in">
                          <span className="text-[10px] uppercase font-bold text-slate-400 block">
                            Partidas Selecionadas no Bilhete:
                          </span>
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                            {t.legs.map((leg, li) => {
                              const isFav1 = isTeamNameInFavorites(leg.team1, activeFavorites);
                              const isFav2 = isTeamNameInFavorites(leg.team2, activeFavorites);
                              return (
                                <div
                                  key={li}
                                  className={`p-2.5 rounded-lg border text-xs space-y-1 ${
                                    leg.status === 'green'
                                      ? 'bg-emerald-950/20 border-emerald-800/40 text-emerald-300'
                                      : leg.status === 'red'
                                      ? 'bg-rose-950/20 border-rose-800/40 text-rose-300'
                                      : 'bg-slate-950 border-slate-800 text-slate-300'
                                  }`}
                                >
                                  <div className="flex justify-between items-center font-bold gap-2">
                                    <span className="line-clamp-1">{leg.matchTitle}</span>
                                    <span className="text-[11px] font-black shrink-0">{leg.score}</span>
                                  </div>
                                  <div className="text-[10px] text-slate-400 flex justify-between">
                                    <span>{leg.league}</span>
                                    <span>{leg.country}</span>
                                  </div>
                                  {(isFav1 || isFav2) && (
                                    <div className="flex flex-wrap gap-1 pt-0.5">
                                      {isFav1 && (
                                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                                          🏠 Fav em Casa: {leg.team1}
                                        </span>
                                      )}
                                      {isFav2 && (
                                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                                          ✈️ Fav Fora: {leg.team2}
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* 2. ANÁLISE DOS GREENS */}
        {/* ======================================================== */}
        {activeTab === 'analise-greens' && (
          <div className="space-y-6">
            <div className="bg-gradient-to-br from-emerald-950/30 via-slate-900 to-slate-900 p-5 rounded-2xl border border-emerald-800/40 space-y-2">
              <div className="flex items-center gap-3">
                <span className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400">
                  <ShieldCheck className="w-6 h-6" />
                </span>
                <div>
                  <h3 className="text-lg sm:text-xl font-bold text-white">
                    Análise dos {summary.totalGreens} Bilhetes GREEN
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                    Média de <strong className="text-emerald-400">{summary.avgGoalsInGreens} gols por partida</strong> nas seleções vencedoras.
                  </p>
                </div>
              </div>
            </div>

            {summary.totalGreens === 0 ? (
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center text-xs text-slate-400">
                Nenhum bilhete GREEN registrado ainda. Quando suas apostas manuais vencerem, os padrões detalhados aparecerão aqui.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {unifiedTickets
                  .filter((t) => t.status === 'Ganha')
                  .slice(0, 12)
                  .map((t) => (
                    <div key={t.id} className="bg-slate-900 border border-emerald-800/40 rounded-xl p-4 space-y-2">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-bold text-emerald-400">#{t.ticketNumber} • {t.date}</span>
                        <span className="font-bold text-white">Odd @{t.odd.toFixed(2)}</span>
                      </div>
                      <p className="text-xs font-bold text-white line-clamp-2">{t.title}</p>
                      <div className="text-[11px] text-slate-400">
                        {t.greenLegsCount}/{t.totalLegsCount} seleções vencedoras
                      </div>
                    </div>
                  ))}
              </div>
            )}

            {/* Matriz Comparativa */}
            <div className="bg-slate-900 rounded-2xl border border-slate-800 p-5 space-y-3">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-emerald-400" />
                Comparativo entre Seleções GREEN e RED
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left text-slate-300">
                  <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800">
                    <tr>
                      <th className="p-3">Indicador</th>
                      <th className="p-3 text-emerald-400">Bilhetes GREEN</th>
                      <th className="p-3 text-rose-400">Bilhetes RED</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    <tr>
                      <td className="p-3 font-semibold text-white">Média de Gols por Seleção</td>
                      <td className="p-3 text-emerald-400 font-bold">{summary.avgGoalsInGreens} gols/partida</td>
                      <td className="p-3 text-rose-400 font-bold">{summary.avgGoalsInFailedLegs} gols na seleção perdida</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-semibold text-white">Quantidade de Bilhetes</td>
                      <td className="p-3 text-emerald-400 font-bold">{summary.totalGreens}</td>
                      <td className="p-3 text-rose-400 font-bold">{summary.totalReds}</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-semibold text-white">Seleções Individuais</td>
                      <td className="p-3 text-emerald-400 font-bold">{summary.totalLegsGreen}</td>
                      <td className="p-3 text-rose-400 font-bold">{summary.totalLegsRed}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* 3. ANÁLISE DOS REDS */}
        {/* ======================================================== */}
        {activeTab === 'analise-reds' && (
          <div className="space-y-6">
            <div className="bg-gradient-to-br from-rose-950/30 via-slate-900 to-slate-900 p-5 rounded-2xl border border-rose-800/40 space-y-2">
              <div className="flex items-center gap-3">
                <span className="p-2 rounded-xl bg-rose-500/20 text-rose-400">
                  <ShieldAlert className="w-6 h-6" />
                </span>
                <div>
                  <h3 className="text-lg sm:text-xl font-bold text-white">
                    Análise dos {summary.totalReds} Bilhetes RED
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                    Em <strong className="text-rose-400 font-bold">{summary.singleLegFailRate}% das perdas</strong>, a falha ocorreu por apenas 1 seleção isolada.
                  </p>
                </div>
              </div>
            </div>

            {/* Visualizador de REDs com placar real + Filtro Casa vs Fora */}
            <div className="bg-slate-900 rounded-2xl border border-slate-800 p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <span>Relação Detalhada dos Bilhetes RED</span>
                  <span className="text-xs text-rose-400 font-medium">
                    ({filteredDetailedReds.length} de {computedDetailedReds.length} bilhetes)
                  </span>
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'all', label: 'Todos os REDs' },
                    { id: 'home', label: '🏠 RED com Favorito em Casa' },
                    { id: 'away', label: '✈️ RED com Favorito Fora' },
                  ].map((btn) => (
                    <button
                      key={btn.id}
                      onClick={() => setRedMandoFilter(btn.id as any)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                        redMandoFilter === btn.id
                          ? 'bg-rose-600 text-white shadow-sm'
                          : 'bg-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
                {filteredDetailedReds.length === 0 ? (
                  <div className="text-center py-8 text-xs text-slate-400 bg-slate-950/60 rounded-xl border border-slate-800">
                    Nenhum bilhete RED registrado ainda.
                  </div>
                ) : null}
                {filteredDetailedReds.map((r) => (
                  <div key={r.id} className="bg-slate-950 p-3.5 rounded-xl border border-slate-800/80 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="text-rose-400 font-bold">#{r.ticketNumber}</span>
                        <span className="text-white font-bold">{r.title}</span>
                      </div>
                      <span className="text-slate-400 text-[11px]">{r.date} • Odd @{r.odd.toFixed(2)}</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-1 border-t border-slate-800/60">
                      {r.reasons.map((fail, fi) => {
                        const { team1, team2 } = parseTeamsFromMatchTitle(fail.matchTitle);
                        const isFav1 = isTeamNameInFavorites(team1, activeFavorites);
                        const isFav2 = isTeamNameInFavorites(team2, activeFavorites);
                        return (
                          <div key={fi} className="p-2 rounded bg-rose-950/20 border border-rose-800/40 text-rose-300 space-y-0.5">
                            <span className="font-bold block">❌ {fail.matchTitle} ({fail.score})</span>
                            <span className="text-[10px] text-slate-400 block">{fail.league} • Motivo: {fail.categoryLabel}</span>
                            {(isFav1 || isFav2) && (
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {isFav1 && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-indigo-500/20 text-indigo-300">
                                    🏠 Fav em Casa: {team1}
                                  </span>
                                )}
                                {isFav2 && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-cyan-500/20 text-cyan-300">
                                    ✈️ Fav Fora: {team2}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                      {r.passedLegs.map((ok, oi) => {
                        const { team1, team2 } = parseTeamsFromMatchTitle(ok.matchTitle);
                        const isFav1 = isTeamNameInFavorites(team1, activeFavorites);
                        const isFav2 = isTeamNameInFavorites(team2, activeFavorites);
                        return (
                          <div key={oi} className="p-2 rounded bg-emerald-950/20 border border-emerald-800/40 text-emerald-300 space-y-0.5">
                            <span className="font-bold block">✓ {ok.matchTitle} ({ok.score})</span>
                            <span className="text-[10px] text-slate-400 block">{ok.league}</span>
                            {(isFav1 || isFav2) && (
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {isFav1 && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-indigo-500/20 text-indigo-300">
                                    🏠 Fav em Casa: {team1}
                                  </span>
                                )}
                                {isFav2 && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-cyan-500/20 text-cyan-300">
                                    ✈️ Fav Fora: {team2}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* 4. COMPARATIVO: TIME FAVORITO EM CASA VS FORA DE CASA */}
        {/* ======================================================== */}
        {activeTab === 'casa-vs-fora' && renderCasaVsForaBoard()}

        {/* ======================================================== */}
        {/* 5. RANKING COMPLETO DE LIGAS */}
        {/* ======================================================== */}
        {activeTab === 'ranking-ligas' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900 p-4 rounded-2xl border border-slate-800">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                  <Globe className="w-5 h-5 text-indigo-400" />
                  Ranking Nominal de Competições ({computedLeagues.length})
                </h3>
                <p className="text-xs text-slate-400">
                  Competições auditadas dinamicamente com base nos bilhetes manuais cadastrados.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: 'all', label: `Todas (${computedLeagues.length})` },
                  { id: 'RECOMENDADA', label: 'Recomendadas (Alta Confiança)' },
                  { id: 'EVITAR', label: 'Alto Risco (Evitar)' },
                ].map((btn) => (
                  <button
                    key={btn.id}
                    onClick={() => setLeagueFilter(btn.id as any)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                      leagueFilter === btn.id
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Busca de Liga */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
              <input
                type="text"
                value={leagueSearch}
                onChange={(e) => setLeagueSearch(e.target.value)}
                placeholder="Pesquisar por nome da competição ou país..."
                className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>

            {/* Tabela das Ligas */}
            <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden">
              <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
                <table className="w-full text-xs text-left text-slate-300">
                  <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800 sticky top-0 z-10">
                    <tr>
                      <th className="p-3">Nome Completo da Liga</th>
                      <th className="p-3">País</th>
                      <th className="p-3 text-center">Jogos</th>
                      <th className="p-3 text-center text-emerald-400">Greens</th>
                      <th className="p-3 text-center text-rose-400">Reds</th>
                      <th className="p-3 text-center">Assertividade</th>
                      <th className="p-3 text-center">Média Gols</th>
                      <th className="p-3">Diagnóstico & Recomendação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {filteredLeagues.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="p-8 text-center text-xs text-slate-400">
                          Nenhuma competição registrada até o momento.
                        </td>
                      </tr>
                    ) : (
                      filteredLeagues.map((l, idx) => (
                        <tr key={idx} className="hover:bg-slate-800/40 transition">
                          <td className="p-3 font-bold text-white flex items-center gap-2">
                            <Globe className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                            <span>{l.name}</span>
                          </td>
                          <td className="p-3 text-slate-400">{l.country}</td>
                          <td className="p-3 text-center font-semibold text-slate-200">{l.totalMatches}</td>
                          <td className="p-3 text-center font-bold text-emerald-400">{l.greens}</td>
                          <td className="p-3 text-center font-bold text-rose-400">{l.reds}</td>
                          <td className="p-3 text-center">
                            <span
                              className={`font-black px-2 py-0.5 rounded text-[11px] ${
                                l.winRate >= 80
                                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                                  : l.winRate <= 60 && (l.greens + l.reds) >= 2
                                  ? 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                                  : 'bg-slate-800 text-slate-300'
                              }`}
                            >
                              {l.winRate}%
                            </span>
                          </td>
                          <td className="p-3 text-center text-slate-300 font-semibold">{l.avgGoals}</td>
                          <td className="p-3">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                                l.classification === 'RECOMENDADA'
                                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                  : l.classification === 'EVITAR'
                                  ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {l.tierLabel}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* 6. RANKING COMPLETO DE CLUBES */}
        {/* ======================================================== */}
        {activeTab === 'ranking-clubes' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900 p-4 rounded-2xl border border-slate-800">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                  <Award className="w-5 h-5 text-indigo-400" />
                  Relação Completa de Clubes Auditados
                </h3>
                <p className="text-xs text-slate-400">
                  Desempenho real de cada equipe participante nos {summary.totalTickets} bilhetes registrados no Balanço.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: 'all', label: `Todos os Clubes (${computedClubs.length})` },
                  { id: 'MAIOR_ASSERTIVIDADE', label: `Maior Assertividade (${topAssertiveClubs.length})` },
                  { id: 'RISCO_RED', label: `Maior Risco de RED (${highRiskClubs.length})` },
                  { id: 'EM_OBSERVACAO', label: 'Em Observação' },
                ].map((btn) => (
                  <button
                    key={btn.id}
                    onClick={() => setClubFilter(btn.id as any)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                      clubFilter === btn.id
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Busca de Clube */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
              <input
                type="text"
                value={clubSearch}
                onChange={(e) => setClubSearch(e.target.value)}
                placeholder="Pesquisar por clube, país ou competição..."
                className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>

            {/* Tabela dos Clubes */}
            <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden">
              <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
                <table className="w-full text-xs text-left text-slate-300">
                  <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800 sticky top-0 z-10">
                    <tr>
                      <th className="p-3">Nome do Clube</th>
                      <th className="p-3">País / Liga</th>
                      <th className="p-3 text-center">Jogos</th>
                      <th className="p-3 text-center text-emerald-400">Greens</th>
                      <th className="p-3 text-center text-rose-400">Reds</th>
                      <th className="p-3 text-center">Assertividade</th>
                      <th className="p-3 text-center">Média Gols</th>
                      <th className="p-3">Classificação e Diagnóstico</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {filteredClubs.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="p-8 text-center text-xs text-slate-400">
                          Nenhum clube auditado até o momento.
                        </td>
                      </tr>
                    ) : (
                      filteredClubs.slice(0, 80).map((c, idx) => (
                        <tr key={idx} className="hover:bg-slate-800/40 transition">
                          <td className="p-3 font-bold text-white">{c.name}</td>
                          <td className="p-3 text-slate-400">{c.country} • {c.league}</td>
                          <td className="p-3 text-center font-semibold text-slate-200">{c.totalMatches}</td>
                          <td className="p-3 text-center font-bold text-emerald-400">{c.greens}</td>
                          <td className="p-3 text-center font-bold text-rose-400">{c.reds}</td>
                          <td className="p-3 text-center">
                            <span
                              className={`font-black px-2 py-0.5 rounded text-[11px] ${
                                c.winRate >= 80 && (c.greens + c.reds) >= 2
                                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                                  : c.winRate <= 60 && c.reds >= 2
                                  ? 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                                  : 'bg-slate-800 text-slate-300'
                              }`}
                            >
                              {c.winRate}%
                            </span>
                          </td>
                          <td className="p-3 text-center text-slate-300 font-semibold">{c.avgGoals}</td>
                          <td className="p-3 text-slate-300 text-[11px] max-w-xs">{c.diagnosticNote}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* 7. CLUBES RECOMENDADOS (ALTA ASSERTIVIDADE) */}
        {/* ======================================================== */}
        {activeTab === 'clubes-recomendados' && (
          <div className="space-y-5">
            <div className="bg-gradient-to-br from-emerald-950/30 via-slate-900 to-slate-900 p-5 rounded-2xl border border-emerald-800/40">
              <div className="flex items-center gap-3">
                <span className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400">
                  <CheckCircle className="w-6 h-6" />
                </span>
                <div>
                  <h3 className="text-lg font-bold text-white">
                    Clubes com Maior Assertividade (Priorizar)
                  </h3>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Equipes com histórico positivo consistente nos registros manuais do Balanço Financeiro.
                  </p>
                </div>
              </div>
            </div>

            {topAssertiveClubs.length === 0 ? (
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center text-xs text-slate-400">
                Nenhum clube recomendado calculado ainda. Os clubes aparecerão automaticamente após registrar apostas manuais.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {topAssertiveClubs.slice(0, 30).map((c, i) => (
                  <div key={i} className="bg-slate-900 border border-slate-800/80 rounded-xl p-4 space-y-2 hover:border-emerald-700/50 transition">
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="font-bold text-white text-sm block">{c.name}</span>
                        <span className="text-[10px] text-slate-400">{c.country} • {c.league}</span>
                      </div>
                      <span className="text-xs font-black text-emerald-400 bg-emerald-950 px-2 py-0.5 rounded border border-emerald-800">
                        {c.greens} Greens ({c.winRate}%)
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">{c.diagnosticNote}</p>
                    <div className="text-[10px] text-slate-400 pt-1.5 border-t border-slate-800 flex justify-between">
                      <span>Média de Gols: {c.avgGoals}</span>
                      <span className="text-emerald-400 font-bold">✓ Recomendado</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ======================================================== */}
        {/* 8. CLUBES PARA EVITAR (MAIOR RISCO DE RED) */}
        {/* ======================================================== */}
        {activeTab === 'clubes-evitar' && (
          <div className="space-y-5">
            <div className="bg-gradient-to-br from-rose-950/30 via-slate-900 to-slate-900 p-5 rounded-2xl border border-rose-800/40">
              <div className="flex items-center gap-3">
                <span className="p-2 rounded-xl bg-rose-500/20 text-rose-400">
                  <XCircle className="w-6 h-6" />
                </span>
                <div>
                  <h3 className="text-lg font-bold text-white">
                    Clubes com Maior Risco de RED (Evitar nas Próximas Seleções)
                  </h3>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Equipes envolvidas em múltiplos REDs no histórico recente do aplicativo.
                  </p>
                </div>
              </div>
            </div>

            {highRiskClubs.length === 0 ? (
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center text-xs text-slate-400">
                Nenhum clube sinalizado com risco de RED até o momento.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {highRiskClubs.map((c, i) => (
                  <div key={i} className="bg-slate-900 border border-slate-800/80 rounded-xl p-4 space-y-2 hover:border-rose-700/50 transition">
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="font-bold text-white text-sm block">{c.name}</span>
                        <span className="text-[10px] text-slate-400">{c.country} • {c.league}</span>
                      </div>
                      <span className="text-xs font-black text-rose-400 bg-rose-950 px-2 py-0.5 rounded border border-rose-800">
                        {c.reds} REDs acumulados
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">{c.diagnosticNote}</p>
                    <div className="text-[10px] text-slate-400 pt-1.5 border-t border-slate-800 flex justify-between">
                      <span>Jogos no App: {c.totalMatches}</span>
                      <span className="text-rose-400 font-bold">⛔ Evitar</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ======================================================== */}
        {/* 8. RECOMENDAÇÕES ESTRATÉGICAS & PESQUISA EXTERNA */}
        {/* ======================================================== */}
        {activeTab === 'recomendacoes-estrategicas' && (
          <div className="space-y-6">
            {/* Box Explicativo de Diferenciação Rigorosa */}
            <div className="p-4 rounded-xl bg-indigo-950/30 border border-indigo-800/40 text-xs text-slate-300 leading-relaxed flex items-start gap-2.5">
              <Info className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
              <div>
                <strong className="text-white block font-bold mb-0.5">
                  Diferenciação Obrigatória entre Dados Históricos do Aplicativo e Pesquisa Externa:
                </strong>
                As tabelas abaixo distinguem com clareza o que foi registrado internamente no Balanço Financeiro do aplicativo das médias consolidadas de mercado obtidas em sites de estatísticas esportivas (FootyStats, SoccerStats e OddAlerts).
              </div>
            </div>

            {/* Bloco 1: Pesquisa Externa de Ligas Mundiais */}
            <div className="bg-slate-900 rounded-2xl border border-slate-800 p-5 space-y-3">
              <h4 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                <Globe className="w-4 h-4 text-cyan-400" />
                Pesquisa Externa: Melhores e Piores Ligas Mundiais para Over 1.5 Gols
              </h4>
              <p className="text-xs text-slate-400">
                Dados consolidados de mercado com histórico multitemporadas.
              </p>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left text-slate-300">
                  <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800">
                    <tr>
                      <th className="p-3">Competição Externa</th>
                      <th className="p-3">País</th>
                      <th className="p-3 text-center">Taxa Mundial Over 1.5</th>
                      <th className="p-3 text-center">Média Gols/Jogo</th>
                      <th className="p-3">Perfil Tático Comprovado</th>
                      <th className="p-3 text-center">Veredito</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {EXTERNAL_RESEARCH_LEAGUES.map((l, idx) => (
                      <tr key={idx} className="hover:bg-slate-800/40 transition">
                        <td className="p-3 font-bold text-white">{l.name}</td>
                        <td className="p-3 text-slate-400">{l.country}</td>
                        <td className="p-3 text-center font-bold text-cyan-400">{l.over15Rate}</td>
                        <td className="p-3 text-center font-semibold text-slate-200">{l.avgGoalsMatch}</td>
                        <td className="p-3 text-slate-300 text-[11px] max-w-sm">{l.keyCharacteristic}</td>
                        <td className="p-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                              l.verdict === 'ALTAMENTE_RECOMENDADA'
                                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                                : 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                            }`}
                          >
                            {l.verdict === 'ALTAMENTE_RECOMENDADA' ? 'Priorizar' : 'Evitar'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Bloco 2: Clubes Promissores Fora dos Favoritos Atuais */}
            <div className="bg-slate-900 rounded-2xl border border-slate-800 p-5 space-y-3">
              <h4 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400" />
                Pesquisa Externa: Equipes Promissoras para Futuras Seleções
              </h4>
              <p className="text-xs text-slate-400">
                Clubes com altos índices de Over 1.5 gols no cenário internacional que podem ser adicionados à lista de observação:
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {EXTERNAL_PROSPECTIVE_CLUBS.map((prosp, idx) => (
                  <div key={idx} className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-white text-xs sm:text-sm">{prosp.name}</span>
                      <span className="text-[11px] font-bold text-cyan-400">{prosp.over15Rate} Over 1.5</span>
                    </div>
                    <span className="text-[10px] text-slate-400 block">{prosp.league} ({prosp.country}) • Média {prosp.avgGoals} gols/jogo</span>
                    <p className="text-xs text-slate-300 leading-relaxed pt-1 border-t border-slate-800/60">
                      {prosp.whyProspect}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Bloco 3: 5 Ações Práticas do Plano Estratégico */}
            <div className="space-y-3">
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Target className="w-4 h-4 text-emerald-400" />
                Orientações Finais de Seleção para os Próximos Bilhetes
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {RAIO_X_STRATEGIC_PLAN.map((plan) => (
                  <div key={plan.step} className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-indigo-600 text-white font-bold text-[10px] flex items-center justify-center">
                        {plan.step}
                      </span>
                      <h5 className="font-bold text-white text-xs sm:text-sm">{plan.title}</h5>
                    </div>
                    <p className="text-xs text-slate-300">{plan.action}</p>
                    <div className="text-[10px] text-indigo-400 font-semibold">
                      Impacto estimado: {plan.impact}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});

RelatorioConfrontos.displayName = 'RelatorioConfrontos';
