export const rankingPeriods = { day: "Hoje", month: "Este mês", year: "Este ano", all: "Histórico completo" };
export const rankingMetrics = { diamonds: "Diamantes", gifts: "Quantidade de presentes" };

export type RankingPeriod = keyof typeof rankingPeriods;
export type RankingMetric = keyof typeof rankingMetrics;
export type GiftRank = { key: string; user: string; diamonds: number | null; gifts: number | null };
