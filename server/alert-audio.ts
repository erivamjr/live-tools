import type { Express } from "express";
import express from "express";
import type { PrismaClient } from "./generated/prisma/client";
import { adminAccess, overlayAccess } from "./access";

export async function addAlertAudio(app: Express, db: PrismaClient) {
  // One persistent sound, shared by dashboard and browser sources, including on Render.
  await db.$executeRawUnsafe('CREATE TABLE IF NOT EXISTS AlertAudio (id TEXT PRIMARY KEY, content TEXT NOT NULL, mime TEXT NOT NULL)');
  app.get("/api/alert-audio/gift", async (req, res) => {
    const token = req.headers.authorization?.replace(/^Bearer /, "");
    if (!adminAccess(token) && !overlayAccess(token)) return void res.sendStatus(401);
    res.set("Cache-Control", "no-store");
    const rows = await db.$queryRaw<Array<{ content: string; mime: string }>>`SELECT content, mime FROM AlertAudio WHERE id = 'gift'`;
    if (!rows[0]) return void res.sendStatus(404);
    res.type(rows[0].mime).send(Buffer.from(rows[0].content, "base64"));
  });
  app.post("/api/alert-audio/gift", express.json({ limit: "1500kb" }), async (req, res) => {
    if (!adminAccess(req.headers.authorization?.replace(/^Bearer /, ""))) return void res.sendStatus(401);
    const { content } = req.body ?? {};
    if (typeof content !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(content)) return void res.sendStatus(400);
    const bytes = Buffer.from(content, "base64");
    if (!bytes.length || bytes.length > 1024 * 1024) return void res.status(400).json({ error: "Use um áudio de até 1 MB." });
    const mime = bytes.subarray(0, 4).toString() === "OggS" ? "audio/ogg"
      : bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WAVE" ? "audio/wav"
      : bytes.subarray(0, 3).toString() === "ID3" || (bytes[0] === 255 && (bytes[1] & 224) === 224) ? "audio/mpeg" : undefined;
    if (!mime) return void res.status(400).json({ error: "Formato inválido. Envie MP3, WAV ou OGG." });
    await db.$executeRaw`INSERT INTO AlertAudio (id, content, mime) VALUES ('gift', ${content}, ${mime}) ON CONFLICT (id) DO UPDATE SET content = excluded.content, mime = excluded.mime`;
    res.json({ ok: true });
  });
}
