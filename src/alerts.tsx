import { useCallback, useEffect, useRef, useState } from "react";
import { Gift, Heart, Share2, UserPlus } from "lucide-react";
import { apiBase, apiFetch, connectSocket } from "./api";
import { Button } from "@/components/ui/button";
import { SectionMenu } from "@/components/section-menu";
import { eventLabels, type Activity, type EventType } from "../shared/live";

type AlertType = Exclude<EventType, "chat">;
const icons = { gift: Gift, follow: UserPlus, like: Heart, share: Share2 };
const types = Object.keys(icons) as AlertType[];
const storageKey = "erlmatador-alerts-v1";
const animations = { entrada: "Deslizar", suave: "Aparecer", pulso: "Pulso", nenhuma: "Sem animação" };
const tones = { nenhum: "Sem som", curto: "Toque curto", duplo: "Toque duplo", vitoria: "Vitória", personalizado: "Áudio enviado" };
const defaultRule = { enabled: true, seconds: 3, animation: "entrada" as keyof typeof animations,
  message: "{mensagem}", tone: "nenhum" as keyof typeof tones, volume: 50 };
type Rule = typeof defaultRule;
type Alert = { event: Activity; type: AlertType; rule: Rule };

type Rules = Record<AlertType, Rule>;

function appearance(animation: unknown, message: unknown, tone: unknown, volume: unknown) {
  return {
    animation: typeof animation === "string" && Object.hasOwn(animations, animation) ? animation as Rule["animation"] : defaultRule.animation,
    message: typeof message === "string" && message.trim() ? message.slice(0, 120) : defaultRule.message,
    tone: typeof tone === "string" && Object.hasOwn(tones, tone) ? tone as Rule["tone"] : defaultRule.tone,
    volume: typeof volume === "number" && Number.isInteger(volume) && volume >= 0 && volume <= 100 ? volume : defaultRule.volume,
  };
}

function loadRules(): Rules {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(storageKey) ?? "{}"); } catch { saved = {}; }
  return Object.fromEntries(types.map((type) => {
    const rule = saved?.[type];
    return [type, {
      ...appearance(rule?.animation, rule?.message, rule?.tone ?? (type === "gift" ? "curto" : undefined), rule?.volume),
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
    const timer = window.setTimeout(() => setQueue((items) => items[0] === current ? items.slice(1) : items), current.rule.seconds * 1000);
    return () => window.clearTimeout(timer);
  }, [current]);

  const enqueueAlert = useCallback((event: Activity) => {
    if (event.type === "chat") return;
    const rule = activeRules.current[event.type];
    if (!rule.enabled) return;
    const alert = { event, type: event.type, rule };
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

let audio: AudioContext | undefined;
async function enableAudio() {
  if (!window.AudioContext) return false;
  try {
    audio ??= new AudioContext();
    await audio.resume();
    return audio.state === "running";
  } catch { return false; }
}

function playTone(rule: Rule) {
  if (!audio || audio.state !== "running" || rule.tone === "nenhum" || !rule.volume) return;
  const start = audio.currentTime;
  const frequencies = rule.tone === "vitoria" ? [523, 659, 784, 1047] : rule.tone === "duplo" ? [523, 784] : [659];
  frequencies.forEach((frequency, index) => {
    const at = start + index * 0.12;
    const oscillator = audio!.createOscillator();
    const gain = audio!.createGain();
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(rule.volume / 500, at + 0.02);
    gain.gain.linearRampToValueAtTime(0, at + 0.16);
    oscillator.connect(gain).connect(audio!.destination);
    oscillator.start(at);
    oscillator.stop(at + 0.17);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  });
}

let customPlayer: HTMLAudioElement | undefined;
let customUrl: string | undefined;
async function playAlertAudio(rule: Rule, overlay = false) {
  if (rule.tone === "nenhum" || !rule.volume) return;
  if (rule.tone !== "personalizado") { if (await enableAudio()) playTone(rule); return; }
  try {
    customPlayer?.pause();
    if (customUrl) URL.revokeObjectURL(customUrl);
    const response = overlay ? await fetch(apiBase + "/api/alert-audio/gift", {
      headers: { Authorization: `Bearer ${new URLSearchParams(location.hash.slice(1)).get("key") ?? ""}` },
    }) : await apiFetch("/api/alert-audio/gift");
    if (!response.ok) throw new Error();
    customUrl = URL.createObjectURL(await response.blob());
    customPlayer = new Audio(customUrl);
    customPlayer.volume = rule.volume / 100;
    await customPlayer.play();
  } catch { if (await enableAudio()) playTone({ ...rule, tone: "curto" }); }
}

const settingsSections = { animation: "Animação", message: "Mensagens", audio: "Áudio" };

export function AlertsPanel({ rules, update, canTest, test }: {
  rules: ReturnType<typeof loadRules>;
  update: (type: AlertType, rule: Rule) => void;
  canTest: boolean;
  test: (type: AlertType) => void;
}) {
  const [section, setSection] = useState<keyof typeof settingsSections>("animation");
  const [audioStatus, setAudioStatus] = useState("");
  const [uploading, setUploading] = useState(false);
  async function upload(file: File, rule: Rule) {
    if (file.size > 1024 * 1024) { setAudioStatus("Use um áudio de até 1 MB."); return; }
    setUploading(true);
    try {
      const content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const response = await apiFetch("/api/alert-audio/gift", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content }) });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error ?? "Não foi possível enviar o áudio.");
      update("gift", { ...rule, tone: "personalizado" });
      setAudioStatus(`Áudio enviado: ${file.name}. Atualize o link do overlay para selecionar o áudio personalizado.`);
    } catch (error) { setAudioStatus(error instanceof Error ? error.message : "Falha ao enviar áudio."); }
    finally { setUploading(false); }
  }
  return <section className="surface panel" aria-labelledby="alerts-title">
    <div className="panel-heading"><div><h2 id="alerts-title">Alertas da live</h2></div></div>
    <SectionMenu label="Configurações dos alertas" sections={settingsSections} selected={section} onSelect={setSection} />
    {section === "message" && <p className="speech-note">Use {"{nome}"} para o espectador e {"{mensagem}"} para a descrição do evento.</p>}
    {section === "audio" && <div className="speech-actions">
      <Button variant="outline" onClick={async () => setAudioStatus(await enableAudio() ? "Som habilitado no painel." : "Não foi possível habilitar o som.")}>Habilitar som no painel</Button>
      <p className="speech-note" role="status">{audioStatus}</p>
    </div>}
    <div className="alert-rules">
      {types.map((type) => {
        const Icon = icons[type];
        const rule = rules[type];
        return <fieldset className="alert-rule" key={type}>
          <legend><span className="event-icon" data-type={type}><Icon size={17} /></span>{eventLabels[type]}</legend>
          {section === "animation" && <>
          <label><input type="checkbox" checked={rule.enabled} onChange={(e) => update(type, { ...rule, enabled: e.target.checked })} /> Exibir alerta</label>
          <label className="speech-field">Animação
            <select value={rule.animation} onChange={(e) => update(type, { ...rule, animation: e.target.value as Rule["animation"] })}>
              {Object.entries(animations).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <label>Duração · {rule.seconds} s
            <input type="range" min={2} max={6} value={rule.seconds} onChange={(e) => update(type, { ...rule, seconds: e.target.valueAsNumber })} />
          </label>
          </>}
          {section === "message" && <label className="speech-field">Texto do alerta
            <input value={rule.message} maxLength={120} placeholder={defaultRule.message}
              onChange={(e) => update(type, { ...rule, message: e.target.value })} />
          </label>}
          {section === "audio" && <>
            <label className="speech-field">Som
              <select value={rule.tone} onChange={(e) => update(type, { ...rule, tone: e.target.value as Rule["tone"] })}>
                {Object.entries(tones).filter(([key]) => type === "gift" || key !== "personalizado").map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            {type === "gift" && <label className="speech-field">Enviar som personalizado (MP3, WAV ou OGG, até 1 MB)
              <input type="file" accept=".mp3,.wav,.ogg,audio/mpeg,audio/wav,audio/ogg" disabled={uploading} onChange={event => {
                const file = event.target.files?.[0];
                if (file) void upload(file, rule);
                event.target.value = "";
              }} />
            </label>}
            <Button variant="outline" disabled={uploading} onClick={() => void playAlertAudio(rule)}>Ouvir som</Button>
            <label>Volume · {rule.volume}%
              <input type="range" min={0} max={100} value={rule.volume} onChange={(e) => update(type, { ...rule, volume: e.target.valueAsNumber })} />
            </label>
          </>}
          <Button variant="outline" disabled={!canTest || !rule.enabled} onClick={() => {
            if (section === "audio") void enableAudio();
            test(type);
          }}>Testar alerta</Button>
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
  const [overlayToken, setOverlayToken] = useState<string>();
  useEffect(() => {
    const controller = new AbortController();
    void apiFetch("/api/overlay-key", { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error();
      const data = await response.json();
      setOverlayToken(data.token);
    }).catch(() => {});
    return () => controller.abort();
  }, []);
  const url = new URL("/", window.location.origin);
  url.searchParams.set("overlay", "alerts");
  if (position !== "centro") url.searchParams.set("posicao", position);
  for (const type of types) {
    const rule = rules[type];
    if (!rule.enabled || rule.seconds !== defaultRule.seconds) url.searchParams.set(type, String(rule.enabled ? rule.seconds : 0));
    if (rule.animation !== defaultRule.animation) url.searchParams.set(`${type}-animation`, rule.animation);
    if (rule.message.trim() && rule.message !== defaultRule.message) url.searchParams.set(`${type}-message`, rule.message);
    if (rule.tone !== "nenhum") {
      url.searchParams.set(`${type}-tone`, rule.tone);
      url.searchParams.set(`${type}-volume`, String(rule.volume));
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(studioUrl.href);
      setCopied(studioUrl.href);
    } catch {
      setCopied("manual");
    }
  }
  const studioUrl = new URL(url.href);
  studioUrl.hash = new URLSearchParams({ key: overlayToken ?? "", studio: "tiktok.studio" }).toString();
  const previewUrl = new URL(studioUrl.href);
  previewUrl.searchParams.set("silencioso", "1");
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
        <input readOnly value={studioUrl.href} onFocus={(event) => event.target.select()} />
      </label>
      <div className="speech-actions">
        <Button disabled={overlayToken === undefined} onClick={() => void copy()}>Copiar URL para o LIVE Studio</Button>
        {overlayToken !== undefined && <a className="overlay-preview" href={studioUrl.href} target="_blank" rel="noreferrer">Abrir overlay</a>}
      </div>
      <p className="speech-note">Ao mudar os alertas ou a posição, atualize a URL no LIVE Studio. A reprodução automática depende da fonte aceitar áudio.</p>
      <p className="speech-note" role="status">{copied === studioUrl.href ? "URL copiada." : copied === "manual" ? "Selecione e copie a URL acima." : ""}</p>
    </div>
    <h3 className="overlay-preview-title">Prévia da fonte</h3>
    {overlayToken !== undefined && <iframe className="overlay-frame" title="Prévia do overlay transparente" src={previewUrl.href} />}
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
      ...appearance(params.get(`${type}-animation`), params.get(`${type}-message`), params.get(`${type}-tone`) ?? (type === "gift" ? "curto" : undefined),
        params.has(`${type}-volume`) ? Number(params.get(`${type}-volume`)) : undefined),
      enabled: giftOnly ? type === "gift" : raw !== "0",
      seconds: Number.isInteger(seconds) && seconds >= 2 && seconds <= 6 ? seconds : defaultRule.seconds,
    }];
  })) as Rules;
}

export function LiveOverlay() {
  const { current, enqueueAlert } = useAlerts(overlayRules);
  const silent = new URLSearchParams(window.location.search).get("silencioso") === "1";
  useEffect(() => {
    if (!current || silent || current.rule.tone === "nenhum") return;
    void playAlertAudio(current.rule, true);
  }, [current, silent]);
  useEffect(() => {
    const socket = connectSocket(true);
    socket.on("activity", ({ activity }: { activity: Activity }) => enqueueAlert(activity));
    return () => { socket.disconnect(); };
  }, [enqueueAlert]);
  return <AlertDisplay alert={current} />;
}

export function AlertDisplay({ alert }: { alert?: Alert }) {
  const Icon = alert && icons[alert.type];
  return <div className="alert-display" role="status">
    {alert && Icon && <div className="live-alert" data-type={alert.type} data-animation={alert.rule.animation} key={alert.event.id}>
      <span className="live-alert-icon"><Icon size={26} aria-hidden="true" /></span>
      <div><small>{eventLabels[alert.type]}{alert.event.source === "simulator" ? " · Teste" : ""}</small>
      <strong>{alert.event.user}</strong><p>{(alert.rule.message.trim() || defaultRule.message)
        .replace(/\{(nome|mensagem)\}/g, (_token, field) => field === "nome" ? alert.event.user : alert.event.message)}</p></div>
    </div>}
  </div>;
}

export function useAlertSound(alert?: Alert) {
  useEffect(() => { if (alert) void playAlertAudio(alert.rule); }, [alert]);
}
