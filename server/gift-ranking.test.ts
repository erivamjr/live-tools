import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "./generated/prisma/client";
import { getGiftRanking, getMonthlyGiftOverlay } from "./gift-ranking";
import { getAudienceRanking } from "./audience-ranking";

test("soma presentes capturados, respeita períodos de Brasília e alterna a classificação", async () => {
  const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: ":memory:" }) });
  try {
    for (const name of ["20261114000000_initial", "20261114010000_manual_gifts"]) {
      const migration = readFileSync(new URL(`../prisma/migrations/${name}/migration.sql`, import.meta.url), "utf8");
      for (const sql of migration.split(";").map((part) => part.trim()).filter(Boolean)) await db.$executeRawUnsafe(sql);
    }
    const { id: sessionId } = await db.liveSession.create({ data: { account: "erlmatador", roomId: "1" } });
    const gift = { sessionId, type: "gift", user: "Ana", userId: "1", message: "Presente" };
    await db.liveEvent.createMany({ data: [
      { ...gift, receivedAt: new Date("2026-11-14T02:59:59Z"), quantity: 1, diamonds: 100 },
      { ...gift, receivedAt: new Date("2026-11-14T03:00:00Z"), quantity: 2, diamonds: 50 },
      { ...gift, receivedAt: new Date("2026-11-14T04:00:00Z"), user: "Ana GG", quantity: 1, diamonds: 20 },
      { ...gift, receivedAt: new Date("2026-11-14T04:00:00Z"), user: "Bia", userId: "2", quantity: 8 },
      { ...gift, receivedAt: new Date("2026-10-01T04:00:00Z"), quantity: 1, diamonds: 200 },
      { ...gift, receivedAt: new Date("2025-11-01T04:00:00Z"), quantity: 1, diamonds: 400 },
      { ...gift, receivedAt: new Date("2026-11-14T04:00:00Z"), type: "like", quantity: 99 },
    ] });
    const now = new Date("2026-11-14T12:00:00Z");
    assert.deepEqual(await getGiftRanking(db, "day", "diamonds", now), [
      { key: "id:1", user: "Ana GG", gifts: 3, diamonds: 70 },
      { key: "id:2", user: "Bia", gifts: 8, diamonds: null },
    ]);
    assert.equal((await getGiftRanking(db, "day", "gifts", now))[0].user, "Bia");
    for (const [period, diamonds] of [["month", 170], ["year", 370], ["all", 770]] as const) {
      assert.equal((await getGiftRanking(db, period, "diamonds", now))[0].diamonds, diamonds);
    }
    const manual = await db.manualGift.create({ data: { user: "@Ana", quantity: 3, diamonds: 10, occurredOn: "2026-11-14" } });
    await db.manualGift.create({ data: { user: "Outra pessoa", quantity: 9, occurredOn: "2026-11-15" } });
    const dates: [string, string] = ["2026-11-14", "2026-11-14"];
    const ranking = () => getGiftRanking(db, "custom", "diamonds", now, dates);
    assert.deepEqual((await ranking())[0], { key: "id:1", user: "Ana GG", gifts: 6, diamonds: 80 });
    assert.equal((await ranking()).length, 2);
    await db.manualGift.delete({ where: { id: manual.id } });
    assert.equal((await ranking())[0].diamonds, 70);
    const monthly = await getMonthlyGiftOverlay(db, 1, "diamonds", now);
    assert.deepEqual(monthly.rows, (await getGiftRanking(db, "month", "diamonds", now)).slice(0, 1));
    assert.equal(monthly.month, "novembro de 2026");
    for (let limit = 1; limit <= 10; limit++) {
      assert.deepEqual((await getMonthlyGiftOverlay(db, limit, "gifts", now)).rows,
        (await getGiftRanking(db, "month", "gifts", now)).slice(0, limit));
    }
    for (const limit of [0, 11, 1.5, NaN]) await assert.rejects(getMonthlyGiftOverlay(db, limit, "diamonds", now));
    assert.equal((await getMonthlyGiftOverlay(db, 5, "diamonds", new Date("2026-12-01T02:59:59Z"))).rows.length, 3);
    assert.deepEqual((await getMonthlyGiftOverlay(db, 5, "diamonds", new Date("2026-12-01T03:00:00Z"))).rows, []);
    await db.liveEvent.createMany({ data: [
      { ...gift, type: "like", quantity: 25, receivedAt: now },
      { ...gift, type: "like", quantity: null, receivedAt: now },
      { ...gift, type: "chat", receivedAt: now },
    ] });
    assert.equal((await getAudienceRanking(db, "likes", "day", now))[0].likes, 124);
    const participant = (await getAudienceRanking(db, "participation", "day", now))[0];
    assert.equal(participant.interactions, 6);
    assert.equal(participant.likeEvents, 3);
    assert.equal(participant.gifts, 2);
    assert.equal(participant.messages, 1);
  } finally {
    await db.$disconnect();
  }
});
