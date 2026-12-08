import { AccessPanel } from "./access-panel";
import { apiFetch } from "./api";
import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { Activity as Pulse, ArrowDown, FlaskConical, Gamepad2, Gift, Heart, MessageCircle, Radio, Share2, Unplug, UserPlus, Zap } from "lucide-react";
import { connectSocket } from "./api";
import { Button } from "@/components/ui/button";
import { SectionMenu } from "@/components/section-menu";
import { ACCOUNT, eventLabels, eventTypes, type Activity, type Dashboard } from "../shared/live";
import { ChatSpeechPanel } from "./tts/chat-speech-panel";
import { useChatSpeech } from "./tts/use-chat-speech";
import { AlertDisplay, AlertsPanel, LiveOverlay, OverlayPanel, useAlerts, useAlertSound } from "./alerts";
import { AlertGoals, useAlertGoals } from "./alert-goals";
import { GiftRanking } from "./gift-ranking";
import { LiveHistory } from "./live-history";
import { AudienceRanking } from "./audience-ranking";
import { SimulatorSequence } from "./simulator-sequence";
import "./styles.css";
import { RankingOverlay, RankingOverlayPanel } from "./ranking-overlay";

const icon = { chat: MessageCircle, gift: Gift, follow: UserPlus, like: Heart, share: Share2 };
const statusLabel = { idle: "Desconectado", connecting: "Conectando", live: "Ao vivo", offline: "Fora do ar", error: "Falha na conexão" };
const clock = new Intl.DateTimeFormat("pt-BR", { timeStyle: "medium" });
const number = new Intl.NumberFormat("pt-BR");
const sections = { connection: "Conexão", activity: "Atividade", speech: "Leitor do chat", alerts: "Alertas", goals: "Metas", overlay: "Overlay", ranking: "Ranking de presentes", likes: "Ranking de curtidas", participation: "Ranking de participação", history: "Histórico de lives", simulator: "Simulador" };
const initial: Dashboard = {
  status: { state: "idle", detail: "Aguardando o servidor local…" },
  activity: [], counts: { tiktok: 0, simulator: 0 }, activeSince: null,
};

function App() {
  const [section, setSection] = useState<keyof typeof sections>("connection");
  const [dashboard, setDashboard] = useState(initial);
  const [online, setOnline] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<Activity>();
  const [giftRevision, setGiftRevision] = useState(0);
  const [connectionRevision, setConnectionRevision] = useState(0);
  const reader = useChatSpeech(dashboard.status.state === "live");
  const { enqueue } = reader;
  const alerts = useAlerts();
  useAlertSound(alerts.current);
  const { enqueueAlert } = alerts;
  const goals = useAlertGoals();
  const { countEvent } = goals;

  useEffect(() => {
    const socket = connectSocket();
    socket.on("connect", () => { setOnline(true); setGiftRevision((revision) => revision + 1); setConnectionRevision((revision) => revision + 1); });
    socket.on("disconnect", () => setOnline(false));
    socket.on("dashboard", (data: Dashboard) => setDashboard(data));
    socket.on("activity", ({ activity, counts }: { activity: Activity; counts: Dashboard["counts"] }) => {
      setDashboard((current) => ({ ...current, counts, activity: [activity, ...current.activity].slice(0, 40) }));
      if (activity.source === "simulator" && activity.type === "chat") setPreview(activity);
      enqueue(activity);
      enqueueAlert(activity);
      countEvent(activity);
      if (activity.type === "gift" && activity.source === "tiktok") setGiftRevision((revision) => revision + 1);
    });
    return () => { socket.disconnect(); };
  }, [enqueue, enqueueAlert, countEvent]);

  useEffect(() => {
    if (!preview) return;
    const timeout = window.setTimeout(() => setPreview(undefined), 4500);
    return () => window.clearTimeout(timeout);
  }, [preview]);

  async function command(path: string, type?: string) {
    setPending(true);
    setError("");
    try {
      const response = await apiFetch(`/api/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(type ? { type } : {}),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error ?? "O servidor local recusou a operação.");
      }
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Falha ao acessar o servidor local.");
      return false;
    } finally {
      setPending(false);
    }
  }

  const { status, counts, activity, activeSince } = dashboard;
  const PreviewIcon = preview ? icon[preview.type] : Zap;
  return (
    <>
      <header className="topbar">
        <div className="shell topbar-inner">
          <div className="brand"><span className="brand-icon"><Gamepad2 size={23} /></span><div><strong>ERLMatador</strong><span>LIVE TOOLS</span></div></div>
          <div className="local"><i data-online={online} />{online ? "Servidor online" : "Servidor indisponível"}</div>
        </div>
      </header>
      <main className="shell">
        <section className="intro">
          <p className="kicker"><Radio size={15} /> TIKTOK LIVE · FORTNITE</p>
          <h1>Painel da live</h1>
        </section>

        <SectionMenu label="Menu do painel" sections={sections} selected={section} onSelect={setSection} />
        {error && <p className="error" role="alert">{error}</p>}

        {section === "connection" && <>
        <section className="connection surface" aria-labelledby="connection-title">
          <span className="connection-icon"><Radio size={27} /></span>
          <div className="connection-copy">
            <div className="connection-heading"><h2 id="connection-title">@{ACCOUNT}</h2><span className="status" data-state={online ? status.state : "idle"}>{online ? statusLabel[status.state] : "Sem servidor"}</span></div>
            <p aria-live="polite">{online ? status.detail : "Aguardando conexão com o servidor…"}</p>
          </div>
          {status.state === "live" || status.state === "connecting"
            ? <Button disabled={!online || pending} variant="outline" onClick={() => void command("disconnect")}><Unplug size={17} /> Desconectar</Button>
            : <Button disabled={!online || pending} onClick={() => void command("connect")}><Zap size={17} /> Conectar ao TikTok</Button>}
        </section>

        <section className="stats" aria-label="Resumo desde a abertura do servidor">
          <div className="surface stat"><span><Pulse size={17} /> Eventos do TikTok</span><strong>{number.format(counts.tiktok)}</strong><small>Desde a abertura do servidor</small></div>
          <div className="surface stat"><span><FlaskConical size={17} /> Eventos simulados</span><strong>{number.format(counts.simulator)}</strong><small>Desde a abertura do servidor</small></div>
          <div className="surface stat"><span><Radio size={17} /> Sessão de captura</span><strong>{activeSince ? clock.format(new Date(activeSince)) : "—"}</strong><small>{activeSince ? "Horário de início da captura" : "Nenhuma sessão ativa"}</small></div>
        </section>
        </>}

        {section === "activity" && (
          <section className="surface panel" aria-labelledby="feed-title">
            <div className="panel-heading"><span className="section-icon cyan"><Pulse size={20} /></span><div><h2 id="feed-title">Atividade recente</h2><p>Eventos recebidos nesta execução.</p></div></div>
            {activity.length ? <ul className="feed">
              {activity.map((entry) => {
                const Icon = icon[entry.type];
                return <li key={entry.id}>
                  <span className="event-icon" data-type={entry.type}><Icon size={17} /></span>
                  <div className="event-copy"><strong>{entry.user}</strong><p>{entry.message}</p></div>
                  <div className="event-meta"><time dateTime={entry.receivedAt}>{clock.format(new Date(entry.receivedAt))}</time><small>{entry.source === "tiktok" ? "TikTok" : "Simulado"}</small></div>
                </li>;
              })}
            </ul> : <div className="empty"><span><ArrowDown size={24} /></span><strong>Nenhum evento recebido</strong><p>Conecte-se à live ou envie um evento de teste.</p></div>}
          </section>
        )}

        {section === "simulator" && (
          <section className="surface panel" aria-labelledby="sim-title">
            <div className="panel-heading"><span className="section-icon"><FlaskConical size={20} /></span><div><h2 id="sim-title">Simulador de eventos</h2><p>Dispare um alerta de teste sem abrir uma live.</p></div></div>
            <div className="sim-buttons">
              {eventTypes.map((type) => {
                const Icon = icon[type];
                return <Button key={type} variant="outline" disabled={!online || pending} onClick={() => void command("simulate", type)}><Icon size={17} />{eventLabels[type]}</Button>;
              })}
            </div>
            <div className="preview" aria-live="polite">
              {preview ? <div className="preview-content" key={preview.id}><PreviewIcon size={23} /><div><strong>{preview.user}</strong><p>{preview.message}</p></div></div>
                : <p>As mensagens de teste aparecem aqui.</p>}
            </div>
            <p className="sim-note">Eventos de teste são mantidos em memória.</p>
            <SimulatorSequence online={online} pending={pending} send={(type) => command("simulate", type)} />
          </section>
        )}
        {section === "speech" && <ChatSpeechPanel reader={reader} />}
        {section === "alerts" && <AlertsPanel rules={alerts.rules} update={alerts.update} canTest={online && !pending}
          test={(type) => void command("simulate", type)} />}
        {section === "goals" && <AlertGoals goals={goals} />}
        {section === "overlay" && <OverlayPanel rules={alerts.rules} canTest={online && !pending}
          test={(type) => void command("simulate", type)} />}
        {section === "overlay" && <RankingOverlayPanel />}
        {section === "ranking" && <GiftRanking revision={giftRevision} />}
        {section === "history" && <LiveHistory />}
        {(section === "likes" || section === "participation") && <AudienceRanking key={section} mode={section} revision={connectionRevision} />}
      </main>
      {section !== "overlay" && <AlertDisplay alert={alerts.current} />}
    </>
  );
}

const params = new URLSearchParams(window.location.search);
const rankingOverlay = params.get("overlay") === "ranking";
const overlay = rankingOverlay || ["alerts", "gift"].includes(params.get("overlay") ?? "");
if (overlay) {
  document.documentElement.classList.add("live-overlay");
  document.documentElement.dataset.position = params.get("posicao") ?? "centro";
}
createRoot(document.getElementById("root")!).render(rankingOverlay ? <RankingOverlay /> : overlay ? <LiveOverlay /> : <AccessPanel><App /></AccessPanel>);
