import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import type { Activity, EventType } from "../shared/live";

const metrics = {
  gift: "Eventos de presente", follow: "Novos seguidores", like: "Eventos de curtida", share: "Compartilhamentos",
};
type Metric = keyof typeof metrics;
const key = "erlmatador-alert-goals-v1";
const defaults = { gift: 10, follow: 10, like: 20, share: 5 };
const zero = { gift: 0, follow: 0, like: 0, share: 0 };
const format = new Intl.NumberFormat("pt-BR");
function isMetric(type: EventType): type is Metric { return type !== "chat"; }

function loadTargets() {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
    const targets = { ...defaults };
    for (const type of Object.keys(metrics) as Metric[]) {
      const value = saved?.[type];
      if (Number.isInteger(value) && value >= 0 && value <= 100000) targets[type] = value;
    }
    return targets;
  } catch { return defaults; }
}

export function useAlertGoals() {
  const [targets, setTargets] = useState(loadTargets);
  const [counts, setCounts] = useState(zero);
  const countEvent = useCallback(({ type, source }: Activity) => {
    if (source !== "tiktok" || !isMetric(type)) return;
    setCounts((current) => ({ ...current, [type]: current[type] + 1 }));
  }, []);
  function save(next: typeof defaults) {
    setTargets(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Storage can be unavailable. */ }
  }
  return { targets, counts, countEvent, save, reset: () => setCounts(zero) };
}

export function AlertGoals({ goals }: { goals: ReturnType<typeof useAlertGoals> }) {
  const [message, setMessage] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const types = Object.keys(metrics) as Metric[];
  return <section className="surface panel" aria-labelledby="goals-title">
    <div className="panel-heading"><div><h2 id="goals-title">Metas da live</h2>
      <p>O progresso conta eventos reais recebidos com o painel aberto, desde a abertura ou o último reset.</p>
    </div></div>
    <form onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const targets = { ...goals.targets };
      for (const type of types) targets[type] = Number(data.get(type));
      goals.save(targets);
      setMessage("Metas salvas.");
    }}>
      <div className="alert-rules">
        {types.map((type) => {
          const count = goals.counts[type];
          const target = goals.targets[type];
          return <fieldset key={type} className="alert-rule">
            <legend>{metrics[type]}</legend>
            <label className="speech-field">Meta (0 desativa)
              <input type="number" name={type} min={0} max={100000} defaultValue={target} required />
            </label>
            {!!target && <>
              <progress className="goal-progress" aria-label={metrics[type]} value={Math.min(count, target)} max={target} />
              <p>{format.format(count)} / {format.format(target)}{count >= target ? " · Meta atingida" : ""}</p>
            </>}
          </fieldset>;
        })}
      </div>
      <div className="speech-actions goal-actions">
        <Button type="submit">Salvar metas</Button>
        {confirmReset ? <>
          <Button variant="outline" onClick={() => { goals.reset(); setConfirmReset(false); setMessage("Progresso zerado."); }}>Confirmar reset</Button>
          <Button variant="outline" onClick={() => setConfirmReset(false)}>Cancelar</Button>
        </> : <Button variant="outline" onClick={() => setConfirmReset(true)}>Zerar progresso</Button>}
      </div>
      <p className="speech-note" role="status">{message}</p>
    </form>
    <p className="speech-note">Um combo finalizado ou um lote de curtidas conta como um evento.</p>
  </section>;
}
