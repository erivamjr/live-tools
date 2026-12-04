import { createDatabase, databaseUrl } from "./database";
import { getGiftRanking } from "./gift-ranking";
import { getAudienceRanking } from "./audience-ranking";
import assert from "node:assert/strict";

if (!databaseUrl()?.startsWith("postgres")) throw new Error("Configure DATABASE_URL for PostgreSQL.");
const source = createDatabase("sqlite");
const target = createDatabase();
try {
  const sessions = await source.liveSession.findMany();
  const events = await source.liveEvent.findMany();
  const manual = await source.manualGift.findMany();
  await target.$transaction(async (tx) => {
    if (await tx.liveSession.count() || await tx.liveEvent.count() || await tx.manualGift.count()) {
      throw new Error("Destination must be empty to import the local snapshot.");
    }
    for (const session of sessions) await tx.liveSession.create({ data: session });
    for (let index = 0; index < events.length; index += 200) {
      await tx.liveEvent.createMany({ data: events.slice(index, index + 200) });
    }
    for (const entry of manual) await tx.manualGift.create({ data: entry });
  }, { timeout: 120000 });
  assert.equal(await target.liveSession.count(), sessions.length);
  assert.equal(await target.liveEvent.count(), events.length);
  assert.equal(await target.manualGift.count(), manual.length);
  assert.deepEqual(await getGiftRanking(target, "all", "diamonds"), await getGiftRanking(source, "all", "diamonds"));
  for (const mode of ["likes", "participation"] as const) {
    assert.deepEqual(await getAudienceRanking(target, mode, "all"), await getAudienceRanking(source, mode, "all"));
  }
  console.log(JSON.stringify({ sessions: sessions.length, events: events.length, manual: manual.length, rankings: "matched" }));
} finally {
  await source.$disconnect();
  await target.$disconnect();
}
