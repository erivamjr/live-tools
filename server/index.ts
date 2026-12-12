import express from "express";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { createDatabase } from "./database";
import { cloud, protectedAccess, adminAccess, overlayAccess, overlayKey } from "./access";
import { Server } from "socket.io";
import { ControlEvent, fetchRoomInfoFromApiLiveRoute, TikTokLiveConnection, UserOfflineError, WebcastEvent } from "tiktok-live-connector";
import { ACCOUNT, eventTypes, type Activity, type ConnectionStatus, type Dashboard, type EventType } from "../shared/live";
import { normalize, simulate } from "./events";
import { addWindowsSpeech } from "./windows-speech";
import { addGeminiSpeech } from "./gemini-speech";
import { getGiftRanking, getMonthlyGiftOverlay } from "./gift-ranking";
import { addAlertAudio } from "./alert-audio";
import { addLiveHistory } from "./live-history";
import { getAudienceRanking } from "./audience-ranking";
import { rankingMetrics, rankingPeriods, validDate, type RankingMetric, type RankingPeriod } from "../shared/ranking";

if (cloud && (!process.env.APP_PASSWORD || !process.env.DATABASE_URL)) {
  throw new Error("Configure APP_PASSWORD and DATABASE_URL before starting the hosted server.");
}
const db = createDatabase();
const app = express();
const server = createServer(app);
const origins = new Set(["http://127.0.0.1:5173", "http://127.0.0.1:4173"]);
for (const origin of (process.env.ALLOWED_ORIGINS ?? "").split(",").filter(Boolean)) origins.add(new URL(origin.trim()).origin);
if (process.env.RENDER_EXTERNAL_URL) origins.add(new URL(process.env.RENDER_EXTERNAL_URL).origin);
const io = new Server(server, {
  cors: { origin: [...origins], methods: ["GET", "POST"] },
  allowRequest: (request, done) => done(null, !request.headers.origin || origins.has(request.headers.origin)),
});
io.use((socket, next) => {
  if (adminAccess(socket.handshake.auth.token)) socket.data.admin = true;
  else if (!overlayAccess(socket.handshake.auth.overlayToken)) return next(new Error("Acesso não autorizado."));
  next();
});

const initialStatus: ConnectionStatus = { state: "idle", detail: "Conecte-se quando sua transmissão estiver no ar." };
const dashboard: Dashboard = { status: initialStatus, activity: [], counts: { tiktok: 0, simulator: 0 }, activeSince: null };
type LiveRun = {
  connector: TikTokLiveConnection;
  sessionId?: string;
  pending: Promise<void>;
  closing: boolean;
};
let active: LiveRun | undefined;
let shuttingDown = false;

function status(state: ConnectionStatus["state"], detail: string) {
  dashboard.status = { state, detail };
  io.to("admin").emit("dashboard", dashboard);
}

function publish(activity: Activity) {
  dashboard.activity = [activity, ...dashboard.activity].slice(0, 40);
  dashboard.counts[activity.source] += 1;
  io.to("admin").emit("activity", { activity, counts: dashboard.counts });
  if (activity.type !== "chat") io.to("overlay").emit("activity", { activity });
}

function close(run: LiveRun, next: ConnectionStatus) {
  if (run.closing) return run.pending;
  run.closing = true;
  run.pending = run.pending.then(async () => {
    try {
      await run.connector.disconnect();
    } catch {
      console.error("O conector não confirmou o encerramento.");
    }
    try {
      if (run.sessionId) {
        await db.liveSession.update({ where: { id: run.sessionId }, data: { endedAt: new Date() } });
      }
    } catch {
      next = { state: "error", detail: "Falha ao registrar o encerramento no SQLite." };
    } finally {
      active = undefined;
      dashboard.activeSince = null;
      status(next.state, next.detail);
    }
  });
  return run.pending;
}

function capture(run: LiveRun, type: EventType, payload: unknown) {
  if (run.closing || !payload || typeof payload !== "object") return;
  const event = normalize(type, payload as Record<string, unknown>);
  if (!event) return;
  run.pending = run.pending.then(async () => {
    if (!run.sessionId) return;
    const saved = await db.liveEvent.create({ data: { ...event, sessionId: run.sessionId } });
    publish({
      id: saved.id, type, user: saved.user, message: saved.message,
      receivedAt: saved.receivedAt.toISOString(), source: "tiktok",
    });
  }).catch((error: unknown) => {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return;
    console.error("Falha ao gravar evento no SQLite.");
    if (!run.closing) void close(run, { state: "error", detail: "Falha ao gravar eventos no SQLite. Verifique o banco e tente novamente." });
  });
}

function connect() {
  const connector = new TikTokLiveConnection(ACCOUNT, {
    processInitialData: false, authenticateWs: false, useMobile: false, fetchRoomInfoOnConnect: false,
  });
  const run: LiveRun = { connector, pending: Promise.resolve(), closing: false };
  active = run;
  status("connecting", "Verificando se @erlmatador está ao vivo…");
  connector.on(WebcastEvent.CHAT, (data) => capture(run, "chat", data));
  connector.on(WebcastEvent.GIFT, (data) => capture(run, "gift", data));
  connector.on(WebcastEvent.LIKE, (data) => capture(run, "like", data));
  connector.on(WebcastEvent.FOLLOW, (data) => capture(run, "follow", data));
  connector.on(WebcastEvent.SHARE, (data) => capture(run, "share", data));
  connector.on(WebcastEvent.STREAM_END, () => {
    void close(run, { state: "offline", detail: "A transmissão terminou." });
  });
  connector.on(ControlEvent.DISCONNECTED, () => {
    void close(run, { state: "offline", detail: "A conexão caiu. Clique em conectar para tentar novamente." });
  });
  connector.on(ControlEvent.ERROR, () => {
    if (dashboard.status.state === "live" && !run.closing) {
      void close(run, { state: "error", detail: "O conector reportou uma falha. Tente conectar novamente." });
    }
  });
  run.pending = Promise.resolve().then(async () => {
    // The connector treats every profile status other than 4 as live.
    const profile = await fetchRoomInfoFromApiLiveRoute({ webClient: connector.webClient, uniqueId: ACCOUNT });
    if (run.closing) return;
    const liveRoom = profile.data?.liveRoom;
    const roomId = liveRoom?.roomId || profile.data?.user?.roomId;
    if (liveRoom?.status === 4) {
      void close(run, { state: "offline", detail: "A conta está fora do ar. Inicie sua live e tente novamente." });
      return;
    }
    if (liveRoom?.status !== 2 || typeof roomId !== "string" || !/^[1-9]\d*$/.test(roomId)) {
      void close(run, { state: "error", detail: "O TikTok não confirmou o status e o ID da sala de @erlmatador. Tente novamente." });
      return;
    }
    status("connecting", "Live confirmada. Abrindo a captura…");
    const state = await connector.connect(roomId);
    if (run.closing) return;
    const session = await db.liveSession.create({ data: { account: ACCOUNT, roomId: state.roomId } });
    run.sessionId = session.id;
    if (run.closing) return;
    dashboard.activeSince = session.startedAt.toISOString();
    status("live", "Recebendo eventos da transmissão pública.");
  }).catch((error: unknown) => {
    const offline = error instanceof UserOfflineError;
    console.error("Falha ao conectar:", error instanceof Error ? error.constructor.name : "erro desconhecido");
    void close(run, offline
      ? { state: "offline", detail: "A conta está fora do ar. Inicie sua live e tente novamente." }
      : { state: "error", detail: "Não foi possível conectar. Verifique a rede e a disponibilidade da live e do serviço de assinatura." });
  });
}

app.disable("x-powered-by");
app.get("/health", (_req, res) => res.json({ ok: true }));
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && !origins.has(origin)) return void res.sendStatus(403);
  if (origin) {
    res.set("Access-Control-Allow-Origin", origin);
    res.vary("Origin");
    res.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
    res.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  }
  if (req.method === "OPTIONS") return void res.sendStatus(204);
  const host = req.headers.host ?? "";
  if (!cloud && !/^(127\.0\.0\.1|localhost)(:4173|:5173)?$/.test(host)) {
    res.sendStatus(403);
    return;
  }
  if (req.method === "POST" && (!req.headers.origin || !origins.has(req.headers.origin))) {
    res.sendStatus(403);
    return;
  }
  next();
});
await addAlertAudio(app, db);
app.use(express.json({ limit: "8kb" }));
app.get("/api/auth/status", (_req, res) => res.json({ protected: protectedAccess }));
app.get("/api/overlay/gift-ranking", async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (!overlayAccess(req.headers.authorization?.replace(/^Bearer /, ""))) return void res.sendStatus(401);
  const limit = Number(req.query.limit ?? 5);
  const metric = req.query.metric ?? "diamonds";
  if (!Number.isInteger(limit) || limit < 1 || limit > 10 || (metric !== "diamonds" && metric !== "gifts")) return void res.sendStatus(400);
  try {
    res.json(await getMonthlyGiftOverlay(db, limit, metric));
  } catch {
    res.status(503).json({ error: "Ranking temporariamente indisponível." });
  }
});
app.use("/api", (req, res, next) => {
  if (!adminAccess(req.headers.authorization?.replace(/^Bearer /, ""))) return void res.sendStatus(401);
  res.set("Cache-Control", "no-store");
  next();
});
app.get("/api/auth", (_req, res) => res.json({ ok: true }));
app.get("/api/overlay-key", (_req, res) => res.json({ token: overlayKey() }));
addWindowsSpeech(app);
addGeminiSpeech(app);
app.get("/api/dashboard", (_req, res) => res.json(dashboard));
addLiveHistory(app, db, () => active?.sessionId);
app.get(["/api/rankings/likes", "/api/rankings/participation"], async (req, res) => {
  const { period = "day" } = req.query;
  if (period !== "day" && period !== "month" && period !== "year" && period !== "all") return res.sendStatus(400);
  const mode = req.path.endsWith("/likes") ? "likes" : "participation";
  res.json(await getAudienceRanking(db, mode, period));
});
app.get("/api/rankings/gifts", async (req, res) => {
  const { period = "day", metric = "diamonds", start, end } = req.query;
  if (typeof period !== "string" || !Object.hasOwn(rankingPeriods, period) ||
      typeof metric !== "string" || !Object.hasOwn(rankingMetrics, metric)) {
    return res.status(400).json({ error: "Período ou classificação inválidos." });
  }
  const dates: [string, string] | undefined = validDate(start) && validDate(end) && start <= end ? [start, end] : undefined;
  if (period === "custom" && !dates) return res.status(400).json({ error: "Informe um intervalo de datas válido." });
  try {
    res.json(await getGiftRanking(db, period as RankingPeriod, metric as RankingMetric, new Date(), dates));
  } catch {
    res.status(500).json({ error: "Não foi possível consultar o ranking no SQLite." });
  }
});
app.get("/api/manual-gifts", async (req, res) => {
  const page = req.query.page === undefined ? 0 : Number(req.query.page);
  if (!Number.isSafeInteger(page) || page < 0 || page > 1_000_000) return res.sendStatus(400);
  const entries = await db.manualGift.findMany({ orderBy: [{ occurredOn: "desc" }, { id: "desc" }], skip: page * 20, take: 21 });
  res.json({ entries: entries.slice(0, 20), hasMore: entries.length > 20 });
});
const validAmount = (value: unknown, min: number) =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= 2147483647;
app.post("/api/manual-gifts", async (req, res) => {
  const { user, quantity, diamonds = null, occurredOn } = req.body ?? {};
  if (typeof user !== "string" || !user.trim().replace(/^@+/, "").trim() || user.trim().length > 80 ||
      !validAmount(quantity, 1) || (diamonds !== null && !validAmount(diamonds, 0)) || !validDate(occurredOn)) {
    return res.status(400).json({ error: "Confira o espectador, a data e os valores inteiros do lançamento." });
  }
  const entry = await db.manualGift.create({ data: { user: user.trim(), quantity, diamonds, occurredOn } });
  res.status(201).json(entry);
});
app.post("/api/manual-gifts/:id/delete", async (req, res) => {
  const deleted = await db.manualGift.deleteMany({ where: { id: req.params.id } });
  res.sendStatus(deleted.count ? 204 : 404);
});
app.post("/api/connect", (_req, res) => {
  if (active || shuttingDown) return res.status(409).json({ error: "Já existe uma conexão em andamento." });
  connect();
  res.sendStatus(202);
});
app.post("/api/disconnect", (_req, res) => {
  if (active) void close(active, initialStatus);
  res.sendStatus(202);
});
app.post("/api/simulate", (req, res) => {
  const type: EventType = req.body?.type;
  if (!eventTypes.includes(type)) return res.status(400).json({ error: "Selecione um tipo de evento válido." });
  publish(simulate(type));
  res.sendStatus(202);
});
app.use(express.static(fileURLToPath(new URL("../dist", import.meta.url))));
io.on("connection", (socket) => {
  if (socket.data.admin) {
    socket.join("admin");
    socket.emit("dashboard", dashboard);
  } else socket.join("overlay");
});

await db.$connect();
server.listen(Number(process.env.PORT ?? 4173), cloud ? "0.0.0.0" : "127.0.0.1", () => {
  const url = "http://127.0.0.1:4173";
  console.log(`Painel ERLMatador em ${url}`);
  if (process.platform === "win32" && process.argv.includes("--open")) {
    const browser = spawn("cmd.exe", ["/d", "/c", "start", "", url], { windowsHide: true, stdio: "ignore" });
    browser.on("error", () => console.log(`Abra ${url} no navegador.`));
  }
});

async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  if (active) await close(active, initialStatus);
  io.close();
  await db.$disconnect();
}
process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());
