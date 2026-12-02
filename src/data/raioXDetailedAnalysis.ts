/**
 * BANCO DE DADOS DE ANÁLISE DO RAIO-X DE REDS E GREENS
 * Zerado — registros e auditorias são gerados dinamicamente conforme novas apostas manuais forem cadastradas.
 */

export interface FailedLegReason {
  matchTitle: string;
  league: string;
  score: string;
  totalGoals: number;
  category: 'EXOTIC_PERIPHERAL_LEAGUE' | 'ROTATION_CUP' | 'INTENSE_DERBY' | 'DEFENSIVE_LOW_BLOCK' | 'LOW_VOLUME_OFFENSIVE' | 'INCONCLUSIVE_DATA';
  categoryLabel: string;
  context: string;
  preRisk: string;
}

export interface DetailedRedTicket {
  ticketNumber: number;
  id: string;
  date: string;
  title: string;
  odd: number;
  amount: number;
  profit: number;
  failedLegsCount: number;
  passedLegsCount: number;
  totalLegsCount: number;
  reasons: FailedLegReason[];
  passedLegs: {
    matchTitle: string;
    league: string;
    score: string;
    status: 'green';
  }[];
}

export interface LeagueRankingItem {
  name: string;
  totalMatches: number;
  greens: number;
  reds: number;
  totalGoals?: number;
  winRate: number;
  avgGoals: number;
  tier: 'OURO' | 'MODERADO' | 'VERMELHO';
  tierLabel: string;
  recommendation: string;
}

export interface ClubEvaluationItem {
  id: number;
  name: string;
  country: string;
  league: string;
  matches: number;
  greens: number;
  reds: number;
  totalGoals?: number;
  winRate: number | null;
  avgGoals: number | null;
  action: 'MANTER' | 'REMOVER' | 'OBSERVAR';
  actionLabel: string;
  justification: string;
}

export interface RaioXSummary {
  totalBets: number;
  greensCount: number;
  redsCount: number;
  pendingsCount: number;
  ticketWinRate: number;
  totalLegsEvaluated: number;
  legWinRate: number;
  avgGoalsInGreens: number;
  avgGoalsInFailedLegs: number;
  singleLegFailRate: number;
}

export const RAIO_X_INITIAL_SUMMARY: RaioXSummary = {
  totalBets: 0,
  greensCount: 0,
  redsCount: 0,
  pendingsCount: 0,
  ticketWinRate: 0,
  totalLegsEvaluated: 0,
  legWinRate: 0,
  avgGoalsInGreens: 0,
  avgGoalsInFailedLegs: 0,
  singleLegFailRate: 0,
};

export const RAIO_X_DETAILED_REDS: DetailedRedTicket[] = [];

export const RAIO_X_LEAGUES_RANKING: LeagueRankingItem[] = [];

export const RAIO_X_CLUBS_EVALUATION: ClubEvaluationItem[] = [];

export interface ErrorPattern {
  id: string;
  title: string;
  subtitle: string;
  frequency: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  description: string;
  evidence: string[];
  countermeasure: string;
}

export const RAIO_X_ERROR_PATTERNS: ErrorPattern[] = [];

export interface GreenPattern {
  id: string;
  title: string;
  subtitle: string;
  stats: string;
  description: string;
  keyDrivers: string[];
  examples: string[];
}

export const RAIO_X_GREEN_PATTERNS: GreenPattern[] = [];

export interface StrategicRecommendation {
  step: number;
  title: string;
  action: string;
  impact: string;
  rules: string[];
}

export const RAIO_X_STRATEGIC_PLAN: StrategicRecommendation[] = [
  {
    step: 1,
    title: 'Priorizar Ligas com Média Alta de Gols',
    action: 'Concentrar seleções em ligas com perfil ofensivo e média comprovada acima de 2.4 gols por jogo.',
    impact: 'Redução de exposição a partidas travadas em 0-0 ou 1-0.',
    rules: [
      'EVITAR: ligas de baixo volume ofensivo e forte retranca.',
      'PRIORIZAR: ligas de alta transição como Eredivisie, Bundesliga, MLS, Liga MX e Allsvenskan.',
      'MONITORAR: copas eliminatórias onde há maior rotação de elenco.',
    ],
  },
  {
    step: 2,
    title: 'Aplicar o Método Foguinho com Critério',
    action: 'Utilizar sequências consecutivas de Under 1.5 (1🔥, 2🔥, 3🔥) combinadas com mando de campo (Casa ou Fora).',
    impact: 'Maior seletividade na escolha manual dos bilhetes.',
    rules: [
      'Verificar se a sequência de foguinhos está ativa nos últimos jogos oficiais finalizados.',
      'Analisar o desempenho do clube favorito separadamente em Casa e Fora.',
    ],
  },
  {
    step: 3,
    title: 'Checklist Pré-Jogo Obrigatório',
    action: 'Validar contexto tático e momento recente antes de confirmar qualquer entrada manual.',
    impact: 'Blindagem contra bloqueios baixos e jogos sem intensidade.',
    rules: [
      'Confirmar que a partida pertence ao futebol masculino profissional.',
      'Evitar clássicos locais excessivamente truncados quando o foco for gols.',
      'Conferir a média recente de gols sofridos pelo adversário.',
    ],
  },
  {
    step: 4,
    title: 'Gestão Manual com Duplas ou Triplas',
    action: 'Equilibrar a quantidade de seleções por bilhete de acordo com a gestão de banca definida manualmente.',
    impact: 'Menor variância por falha isolada de uma única partida.',
    rules: [
      'Bilhetes em duplas reduzem a exposição a derrotas por apenas 1 seleção.',
      'Manter consistência no valor da unidade definida no Balanço Financeiro.',
    ],
  },
];
