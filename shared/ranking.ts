export const rankingPeriods = { day: "Hoje", month: "Este mês", year: "Este ano", all: "Histórico completo", custom: "Personalizado" };
export const rankingMetrics = { diamonds: "Diamantes", gifts: "Quantidade de presentes" };

export type RankingPeriod = keyof typeof rankingPeriods;
export type RankingMetric = keyof typeof rankingMetrics;
export type GiftRank = { key: string; user: string; diamonds: number | null; gifts: number | null };
export type ManualGiftEntry = { id: string; user: string; quantity: number; diamonds: number | null; occurredOn: string };

export function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
