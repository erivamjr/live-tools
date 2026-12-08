import { Prisma, type PrismaClient } from "./generated/prisma/client";
import { isPostgres } from "./database";
import { ACCOUNT } from "../shared/live";
import type { GiftRank, RankingMetric, RankingPeriod } from "../shared/ranking";

const calendar = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
});
const offset = new Intl.DateTimeFormat("en", { timeZone: "America/Sao_Paulo", timeZoneName: "longOffset" });

export async function getMonthlyGiftOverlay(db: PrismaClient, limit: number, metric: RankingMetric, now = new Date()) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 10 || (metric !== "diamonds" && metric !== "gifts")) throw new Error("Invalid overlay options");
  return {
    rows: (await getGiftRanking(db, "month", metric, now)).slice(0, limit),
    month: new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", month: "long", year: "numeric" }).format(now),
  };
}

function midnight(year: number, month: number, day: number) {
  const utc = Date.UTC(year, month, day);
  const zone = offset.formatToParts(new Date(utc + 12 * 3600000)).find((part) => part.type === "timeZoneName")?.value;
  const parts = zone?.match(/^GMT([+-])(\d{2}):(\d{2})$/);
  const minutes = parts ? (Number(parts[2]) * 60 + Number(parts[3])) * (parts[1] === "-" ? -1 : 1) : 0;
  return new Date(utc - minutes * 60000).toISOString();
}

export function rankingRange(period: Exclude<RankingPeriod, "all" | "custom">, now: Date) {
  const parts = Object.fromEntries(calendar.formatToParts(now).map(({ type, value }) => [type, value]));
  const year = Number(parts.year);
  const month = Number(parts.month) - 1;
  const day = Number(parts.day);
  if (period === "day") return [midnight(year, month, day), midnight(year, month, day + 1)];
  if (period === "month") return [midnight(year, month, 1), midnight(year, month + 1, 1)];
  return [midnight(year, 0, 1), midnight(year + 1, 0, 1)];
}

export async function getGiftRanking(db: PrismaClient, period: RankingPeriod, metric: RankingMetric, now = new Date(), dates?: [string, string]) {
  let range = period === "all" || period === "custom" ? null : rankingRange(period, now);
  if (period === "custom") {
    if (!dates) throw new Error("Dates required for custom ranking");
    range = dates.map((date, index) => {
      const [year, month, day] = date.split("-").map(Number);
      return midnight(year, month - 1, day + index);
    });
  }
  const receivedTime = isPostgres(db) ? Prisma.sql`e.receivedAt` : Prisma.sql`julianday(e.receivedAt)`;
  const startTime = range ? (isPostgres(db) ? Prisma.sql`CAST(${range[0]} AS timestamp)` : Prisma.sql`julianday(${range[0]})`) : Prisma.empty;
  const endTime = range ? (isPostgres(db) ? Prisma.sql`CAST(${range[1]} AS timestamp)` : Prisma.sql`julianday(${range[1]})`) : Prisma.empty;
  const periodFilter = range ? Prisma.sql`AND ${receivedTime} >= ${startTime}
    AND ${receivedTime} < ${endTime}` : Prisma.empty;
  const ordering = metric === "diamonds" ? Prisma.sql`diamonds DESC NULLS LAST, gifts DESC NULLS LAST` : Prisma.sql`gifts DESC NULLS LAST, diamonds DESC NULLS LAST`;
  const manualFilter = range ? Prisma.sql`WHERE m.occurredOn >= ${range[0].slice(0, 10)}
    AND m.occurredOn < ${range[1].slice(0, 10)}` : Prisma.empty;
  const rows = await db.$queryRaw<Array<Omit<GiftRank, "diamonds" | "gifts"> & { diamonds: bigint | null; gifts: bigint | null }>>`
    WITH known_users AS (
      SELECT lower(ltrim(e."user", '@')) AS handle, MIN(e.userId) AS userId
      FROM LiveEvent e JOIN LiveSession s ON s.id = e.sessionId
      WHERE s.account = ${ACCOUNT} AND e.userId NOT IN ('', '0')
      GROUP BY handle HAVING COUNT(DISTINCT e.userId) = 1
    ), captured AS (
      SELECT e.id, e."user", e.receivedAt, e.quantity, e.diamonds,
        CASE WHEN e.userId IS NOT NULL AND e.userId NOT IN ('', '0') THEN 'id:' || e.userId
          ELSE 'name:' || lower(ltrim(e."user", '@')) END AS key
      FROM LiveEvent e JOIN LiveSession s ON s.id = e.sessionId
      WHERE e.type = 'gift' AND s.account = ${ACCOUNT} ${periodFilter}
      UNION ALL
      SELECT m.id, m."user", ${isPostgres(db) ? Prisma.sql`CAST(m.occurredOn AS timestamp)` : Prisma.sql`m.occurredOn`}, m.quantity, m.diamonds,
        COALESCE('id:' || u.userId, 'name:' || lower(ltrim(m."user", '@')))
      FROM ManualGift m LEFT JOIN known_users u ON u.handle = lower(ltrim(m."user", '@'))
      ${manualFilter}
    ), ranked AS (
      SELECT *, ROW_NUMBER() OVER (PARTITION BY key ORDER BY receivedAt DESC, id DESC) AS recent,
        SUM(diamonds) OVER (PARTITION BY key) AS totalDiamonds,
        SUM(quantity) OVER (PARTITION BY key) AS totalGifts
      FROM captured
    )
    SELECT key, "user", totalDiamonds AS diamonds, totalGifts AS gifts FROM ranked WHERE recent = 1
    ORDER BY ${ordering}, lower("user"), key LIMIT 100
  `;
  return rows.map(({ key, user, diamonds, gifts }): GiftRank => ({
    key, user, diamonds: diamonds === null ? null : Number(diamonds), gifts: gifts === null ? null : Number(gifts),
  }));
}
