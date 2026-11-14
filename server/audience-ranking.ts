import { Prisma, type PrismaClient } from "./generated/prisma/client";
import { ACCOUNT } from "../shared/live";
import type { RankingPeriod } from "../shared/ranking";
import { rankingRange } from "./gift-ranking";

export async function getAudienceRanking(db: PrismaClient, period: Exclude<RankingPeriod, "custom">, now = new Date()) {
  const range = period === "all" ? null : rankingRange(period, now);
  const timeFilter = range ? Prisma.sql`AND julianday(e.receivedAt) >= julianday(${range[0]})
    AND julianday(e.receivedAt) < julianday(${range[1]})` : Prisma.empty;
  const rows = await db.$queryRaw<Array<{ key: string; user: string; likes: bigint }>>`
    WITH captured AS (
      SELECT e.*, CASE WHEN e.userId NOT IN ('', '0') THEN 'id:' || e.userId
        ELSE 'name:' || lower(ltrim(e.user, '@')) END AS key
      FROM LiveEvent e JOIN LiveSession s ON s.id = e.sessionId
      WHERE s.account = ${ACCOUNT} AND e.type = 'like' AND e.quantity > 0 ${timeFilter}
    ), totals AS (
      SELECT key, user, SUM(quantity) OVER (PARTITION BY key) AS likes,
        ROW_NUMBER() OVER (PARTITION BY key ORDER BY julianday(receivedAt) DESC, id DESC) AS recent
      FROM captured
    )
    SELECT key, user, likes FROM totals WHERE recent = 1 ORDER BY likes DESC, user COLLATE NOCASE, key LIMIT 100
  `;
  return rows.map((row) => ({ ...row, likes: Number(row.likes) }));
}
