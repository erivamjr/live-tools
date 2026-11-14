import { useCallback, useEffect, useRef, useState } from "react";
import { Gift, Heart, Share2, UserPlus } from "lucide-react";
import { io } from "socket.io-client";
import { Button } from "@/components/ui/button";
import { eventLabels, type Activity, type EventType } from "../shared/live";

type AlertType = Exclude<EventType, "chat">;
const icons = { gift: Gift, follow: UserPlus, like: Heart, share: Share2 };
const types = Object.keys(icons) as AlertType[];
const storageKey = "erlmatador-alerts-v1";
const defaultRule = { enabled: true, seconds: 3 };
type Rule = typeof defaultRule;
type Alert = { event: Activity; type: AlertType; seconds: number };

type Rules = Record<AlertType, Rule>;

function loadRules(): Rules {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(storageKey) ?? "{}"); } catch { saved = {}; }
  return Object.fromEntries(types.map((type) => {
    const rule = saved?.[type];
    return [type, {
      enabled: rule?.enabled !== false,
      seconds: typeof rule?.seconds === "number" && rule.seconds >= 2 && rule.seconds <= 6 ? rule.seconds : defaultRule.seconds,
    }];
  })) as Record<AlertType, Rule>;
}

export function useAlerts(initialRules = loadRules) {
  const [rules, setRules] = useState(initialRules);
  const activeRules = useRef(rules);
  const [queue, setQueue] = useState<Alert[]>([]);
  const current = queue[0];
  useEffect(() => {
    if (!current) return;
    const timer = window.setTimeout(() => setQueue((items) => items.slice(1)), current.seconds * 1000);
    return () => window.clearTimeout(timer);
  }, [current]);

  const enqueueAlert = useCallback((event: Activity) => {
    if (event.type === "chat") return;
    const rule = activeRules.current[event.type];
    if (!rule.enabled) return;
    const alert = { event, type: event.type, seconds: rule.seconds };
    setQueue((items) => {
      if (items.length < 8) return [...items, alert];
      if (alert.type === "like") return items;
      const next = [...items, alert];
      const like = items.findIndex((item, index) => index > 0 && item.type === "like");
      next.splice(like > 0 ? like : 1, 1);
      return next;
    });
  }, []);

  function update(type: AlertType, rule: Rule) {
    const next = { ...activeRules.current, [type]: rule };
    activeRules.current = next;
    setRules(next);
    if (!rule.enabled) setQueue((items) => items.filter((item) => item.type !== type));
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Storage can be unavailable. */ }
  }

  return { rules, current, update, enqueueAlert };
}

export function AlertsPanel({ rules, update, canTest, test }: {
  rules: ReturnType<typeof loadRules>;
  update: (type: AlertType, rule: Rule) => void;
  canTest: boolean;
  test: (type: AlertType) => void;
}) {
  return <section className="surface panel" aria-labelledby="alerts-title">
    <div className="panel-heading"><div><h2 id="alerts-title">Alertas da live</h2><p>Escolha quais eventos aparecem no painel e por quanto tempo.</p></div></div>
    <div className="alert-rules">
      {types.map((type) => {
        const Icon = icons[type];
        const rule = rules[type];
        return <fieldset className="alert-rule" key={type}>
          <legend><span className="event-icon" data-type={type}><Icon size={17} /></span>{eventLabels[type]}</legend>
          <label><input type="checkbox" checked={rule.enabled} onChange={(e) => update(type, { ...rule, enabled: e.target.checked })} /> Exibir alerta</label>
          <label>Duração · {rule.seconds} s
            <input type="range" min={2} max={6} value={rule.seconds} onChange={(e) => update(type, { ...rule, seconds: e.target.valueAsNumber })} />
          </label>
          <Button variant="outline" disabled={!canTest || !rule.enabled} onClick={() => test(type)}>Testar alerta</Button>
        </fieldset>;
      })}
    </div>
  </section>;
}

export function OverlayPanel({ rules, canTest, test }: {
  rules: Rules;
  canTest: boolean;
  test: (type: AlertType) => void;
}) {
  const [copied, setCopied] = useState("");
  const [position, setPosition] = useState("centro");
  const url = new URL("/", window.location.origin);
  url.searchParams.set("overlay", "alerts");
  if (position !== "centro") url.searchParams.set("posicao", position);
  for (const type of types) {
    const rule = rules[type];
    if (!rule.enabled || rule.seconds !== defaultRule.seconds) url.searchParams.set(type, String(rule.enabled ? rule.seconds : 0));
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(url.href);
      setCopied(url.href);
    } catch {
      setCopied("manual");
    }
  }
  return <section className="surface panel" aria-labelledby="overlay-title">
    <div className="panel-heading"><div><h2 id="overlay-title">Overlay para o LIVE Studio</h2><p>Cole a URL na fonte Link da sua cena.</p></div></div>
    <div className="overlay-link">
      <label className="speech-field">Posição do alerta na fonte
        <select value={position} onChange={(event) => setPosition(event.target.value)}>
          <option value="centro">Centro</option>
          <option value="topo">Topo</option>
          <option value="base">Base</option>
        </select>
      </label>
      <label className="speech-field">URL da fonte
        <input readOnly value={url.href} onFocus={(event) => event.target.select()} />
      </label>
      <div className="speech-actions">
        <Button onClick={() => void copy()}>Copiar URL</Button>
        <a className="overlay-preview" href={url.href} target="_blank" rel="noreferrer">Abrir overlay</a>
      </div>
      <p className="speech-note">Em <strong>Alertas</strong>, escolha os tipos e a duração. Se mudar essas opções ou a posição, atualize a URL no LIVE Studio.</p>
      <p className="speech-note" role="status">{copied === url.href ? "URL copiada." : copied === "manual" ? "Selecione e copie a URL acima." : ""}</p>
    </div>
    <h3 className="overlay-preview-title">Prévia da fonte</h3>
    <iframe className="overlay-frame" title="Prévia do overlay transparente" src={url.href} />
    <div className="speech-actions">
      {types.map((type) => <Button key={type} variant="outline" disabled={!canTest || !rules[type].enabled}
        onClick={() => test(type)}>{eventLabels[type]}</Button>)}
    </div>
    <p className="speech-note sim-note">Os testes também aparecem nas fontes abertas no LIVE Studio.</p>
  </section>;
}

function overlayRules(): Rules {
  const params = new URLSearchParams(window.location.search);
  const giftOnly = params.get("overlay") === "gift";
  return Object.fromEntries(types.map((type) => {
    const raw = params.get(giftOnly ? "duracao" : type);
    const seconds = Number(raw);
    return [type, {
      enabled: giftOnly ? type === "gift" : raw !== "0",
      seconds: Number.isInteger(seconds) && seconds >= 2 && seconds <= 6 ? seconds : defaultRule.seconds,
    }];
  })) as Rules;
}

export function LiveOverlay() {
  const { current, enqueueAlert } = useAlerts(overlayRules);
  useEffect(() => {
    const socket = io();
    socket.on("activity", ({ activity }: { activity: Activity }) => enqueueAlert(activity));
    return () => { socket.disconnect(); };
  }, [enqueueAlert]);
  return <AlertDisplay alert={current} />;
}

export function AlertDisplay({ alert }: { alert?: Alert }) {
  const Icon = alert && icons[alert.type];
  return <div className="alert-display" role="status">
    {alert && Icon && <div className="live-alert" data-type={alert.type} key={alert.event.id}>
      <span className="live-alert-icon"><Icon size={26} aria-hidden="true" /></span>
      <div><small>{eventLabels[alert.type]}{alert.event.source === "simulator" ? " · Teste" : ""}</small>
      <strong>{alert.event.user}</strong><p>{alert.event.message}</p></div>
    </div>}
  </div>;
}
