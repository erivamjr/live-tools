import assert from "node:assert/strict";
import { test } from "node:test";
import express from "express";
import { once } from "node:events";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "./generated/prisma/client";
import { addAlertAudio } from "./alert-audio";

test("uploaded gift audio survives route initialization and rejects invalid files", async () => {
  const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: ":memory:" }) });
  const app = express();
  await addAlertAudio(app, db);
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const address = server.address();
    assert(address && typeof address !== "string");
    const url = `http://127.0.0.1:${address.port}/api/alert-audio/gift`;
    const upload = (bytes: Buffer) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content: bytes.toString("base64") }) });
    assert.equal((await fetch(url)).status, 404);
    assert.equal((await upload(Buffer.from("not audio"))).status, 400);
    assert.equal((await upload(Buffer.alloc(1024 * 1024 + 1))).status, 400);
    // A valid PCM WAV header and short silent payload.
    const wav = Buffer.alloc(48);
    wav.write("RIFF"); wav.writeUInt32LE(40, 4); wav.write("WAVEfmt ", 8);
    wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
    wav.write("data", 36); wav.writeUInt32LE(4, 40);
    assert.equal((await upload(wav)).status, 200);
    await addAlertAudio(express(), db);
    const response = await fetch(url);
    assert.equal(response.headers.get("content-type"), "audio/wav");
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), wav);
    assert.equal((await upload(Buffer.from("invalid replacement"))).status, 400);
    assert.deepEqual(Buffer.from(await (await fetch(url)).arrayBuffer()), wav);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await db.$disconnect();
  }
});
