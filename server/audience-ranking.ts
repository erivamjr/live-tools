import { Prisma, type PrismaClient } from "./generated/prisma/client";
import { isPostgres } from "./database";
import { ACCOUNT } from "../shared/live";
import type { RankingPeriod } from "../shared/ranking";
import { rankingRange } from "./gift-ranking";

export async function getAudienceRanking(db: PrismaClient, mode: "likes" | "participation", period: Exclude<RankingPeriod, "custom">, now = new Date()) {
  const range = period === "all" ? null : rankingRange(period, now);
  const receivedTime = isPostgres(db) ? Prisma.sql`e.receivedAt` : Prisma.sql`julianday(e.receivedAt)`;
  const startTime = range ? (isPostgres(db) ? Prisma.sql`CAST(${range[0]} AS timestamp)` : Prisma.sql`julianday(${range[0]})`) : Prisma.empty;
  const endTime = range ? (isPostgres(db) ? Prisma.sql`CAST(${range[1]} AS timestamp)` : Prisma.sql`julianday(${range[1]})`) : Prisma.empty;
  const recentTime = isPostgres(db) ? Prisma.sql`receivedAt` : Prisma.sql`julianday(receivedAt)`;
  const timeFilter = range ? Prisma.sql`AND ${receivedTime} >= ${startTime}
    AND ${receivedTime} < ${endTime}` : Prisma.empty;
  const filter = mode === "likes" ? Prisma.sql`e.type = 'like' AND e.quantity > 0`
    : Prisma.sql`e.type IN ('chat', 'gift', 'like', 'follow', 'share')`;
  const ordering = mode === "likes" ? Prisma.sql`likes DESC` : Prisma.sql`interactions DESC`;
  const rows = await db.$queryRaw<Array<{ key: string; user: string; likes: bigint; interactions: bigint; messages: bigint; gifts: bigint; follows: bigint; shares: bigint; likeEvents: bigint }>>`
    WITH captured AS (
      SELECT e.*, CASE WHEN e.userId NOT IN ('', '0') THEN 'id:' || e.userId
        ELSE 'name:' || lower(ltrim(e."user", '@')) END AS key
      FROM LiveEvent e JOIN LiveSession s ON s.id = e.sessionId
      WHERE s.account = ${ACCOUNT} AND ${filter} ${timeFilter}
    ), totals AS (
      SELECT key, "user",
        SUM(CASE WHEN type = 'like' AND quantity > 0 THEN quantity ELSE 0 END) OVER viewer AS likes,
        COUNT(*) OVER viewer AS interactions,
        SUM(CASE WHEN type = 'chat' THEN 1 ELSE 0 END) OVER viewer AS messages,
        SUM(CASE WHEN type = 'gift' THEN 1 ELSE 0 END) OVER viewer AS gifts,
        SUM(CASE WHEN type = 'follow' THEN 1 ELSE 0 END) OVER viewer AS follows,
        SUM(CASE WHEN type = 'share' THEN 1 ELSE 0 END) OVER viewer AS shares,
        SUM(CASE WHEN type = 'like' THEN 1 ELSE 0 END) OVER viewer AS "likeEvents",
        ROW_NUMBER() OVER (PARTITION BY key ORDER BY ${recentTime} DESC, id DESC) AS recent
      FROM captured WINDOW viewer AS (PARTITION BY key)
    )
    SELECT key, "user", likes, interactions, messages, gifts, follows, shares, "likeEvents" FROM totals
    WHERE recent = 1 ORDER BY ${ordering}, lower("user"), key LIMIT 100
  `;
  return rows.map(({ key, user, likes, interactions, messages, gifts, follows, shares, likeEvents }) => ({
    key, user, likes: Number(likes), interactions: Number(interactions), messages: Number(messages),
    gifts: Number(gifts), follows: Number(follows), shares: Number(shares), likeEvents: Number(likeEvents),
  }));
}
