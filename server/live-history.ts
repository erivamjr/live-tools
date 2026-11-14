import type { Express } from "express";
import { ACCOUNT, eventTypes, type EventType } from "../shared/live";
import type { PrismaClient } from "./generated/prisma/client";

const pageSize = 20;
function parsePage(value: unknown) {
  if (value === undefined) return 0;
  if (typeof value !== "string" || !/^\d{1,6}$/.test(value)) return null;
  return Number(value);
}

export function addLiveHistory(app: Express, db: PrismaClient, activeId: () => string | undefined) {
  app.get("/api/history", async (req, res) => {
    const page = parsePage(req.query.page);
    if (page === null) return res.sendStatus(400);
    const rows = await db.liveSession.findMany({
      where: { account: ACCOUNT },
      orderBy: [{ startedAt: "desc" }, { id: "desc" }],
      skip: page * pageSize, take: pageSize + 1,
      select: { id: true, startedAt: true, endedAt: true, _count: { select: { events: true } } },
    });
    const currentId = activeId();
    res.set("Cache-Control", "no-store").json({
      items: rows.slice(0, pageSize).map(({ _count, ...session }) => ({
        ...session, active: session.id === currentId && !session.endedAt, eventCount: _count.events,
      })),
      hasMore: rows.length > pageSize,
    });
  });

  app.get("/api/history/:id/events", async (req, res) => {
    const page = parsePage(req.query.page);
    const { type } = req.query;
    if (page === null || (type !== undefined && (typeof type !== "string" || !eventTypes.includes(type as EventType)))) {
      return res.sendStatus(400);
    }
    const session = await db.liveSession.findFirst({ where: { id: req.params.id, account: ACCOUNT }, select: { id: true } });
    if (!session) return res.sendStatus(404);
    const rows = await db.liveEvent.findMany({
      where: { sessionId: session.id, type: type as EventType | undefined },
      orderBy: [{ receivedAt: "desc" }, { id: "desc" }],
      skip: page * pageSize, take: pageSize + 1,
      select: { id: true, type: true, user: true, message: true, receivedAt: true },
    });
    res.set("Cache-Control", "no-store").json({ items: rows.slice(0, pageSize), hasMore: rows.length > pageSize });
  });
}
