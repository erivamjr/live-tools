import { Prisma, type PrismaClient } from "./generated/prisma/client";
import { ACCOUNT } from "../shared/live";
import type { RankingPeriod } from "../shared/ranking";
import { rankingRange } from "./gift-ranking";

export async function getAudienceRanking(db: PrismaClient, mode: "likes" | "participation", period: Exclude<RankingPeriod, "custom">, now = new Date()) {
  const range = period === "all" ? null : rankingRange(period, now);
  const timeFilter = range ? Prisma.sql`AND julianday(e.receivedAt) >= julianday(${range[0]})
    AND julianday(e.receivedAt) < julianday(${range[1]})` : Prisma.empty;
  const filter = mode === "likes" ? Prisma.sql`e.type = 'like' AND e.quantity > 0`
    : Prisma.sql`e.type IN ('chat', 'gift', 'like', 'follow', 'share')`;
  const ordering = mode === "likes" ? Prisma.sql`likes DESC` : Prisma.sql`interactions DESC`;
  const rows = await db.$queryRaw<Array<{ key: string; user: string; likes: bigint; interactions: bigint; messages: bigint; gifts: bigint; follows: bigint; shares: bigint; likeEvents: bigint }>>`
    WITH captured AS (
      SELECT e.*, CASE WHEN e.userId NOT IN ('', '0') THEN 'id:' || e.userId
        ELSE 'name:' || lower(ltrim(e.user, '@')) END AS key
      FROM LiveEvent e JOIN LiveSession s ON s.id = e.sessionId
      WHERE s.account = ${ACCOUNT} AND ${filter} ${timeFilter}
    ), totals AS (
      SELECT key, user,
        SUM(CASE WHEN type = 'like' AND quantity > 0 THEN quantity ELSE 0 END) OVER viewer AS likes,
        COUNT(*) OVER viewer AS interactions,
        SUM(type = 'chat') OVER viewer AS messages,
        SUM(type = 'gift') OVER viewer AS gifts,
        SUM(type = 'follow') OVER viewer AS follows,
        SUM(type = 'share') OVER viewer AS shares,
        SUM(type = 'like') OVER viewer AS likeEvents,
        ROW_NUMBER() OVER (PARTITION BY key ORDER BY julianday(receivedAt) DESC, id DESC) AS recent
      FROM captured WINDOW viewer AS (PARTITION BY key)
    )
    SELECT key, user, likes, interactions, messages, gifts, follows, shares, likeEvents FROM totals
    WHERE recent = 1 ORDER BY ${ordering}, user COLLATE NOCASE, key LIMIT 100
  `;
  return rows.map(({ key, user, likes, interactions, messages, gifts, follows, shares, likeEvents }) => ({
    key, user, likes: Number(likes), interactions: Number(interactions), messages: Number(messages),
    gifts: Number(gifts), follows: Number(follows), shares: Number(shares), likeEvents: Number(likeEvents),
  }));
}
