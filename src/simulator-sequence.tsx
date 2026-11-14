import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { eventLabels, eventTypes, type EventType } from "../shared/live";

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    if (signal.aborted) { resolve(); return; }
    const timer = window.setTimeout(finish, ms);
    function finish() {
      window.clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    }
    signal.addEventListener("abort", finish, { once: true });
  });
}

export function SimulatorSequence({ online, pending, send }: {
  online: boolean;
  pending: boolean;
  send: (type: EventType) => Promise<boolean>;
}) {
  const [seconds, setSeconds] = useState(4);
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState("");
  const active = useRef<AbortController | null>(null);

  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (!online) active.current?.abort();
  }, [online]);

  async function start() {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setRunning(true);
    let completion = "Sequência concluída.";
    for (const [index, type] of eventTypes.entries()) {
      if (index) await wait(seconds * 1000, controller.signal);
      if (controller.signal.aborted) break;
      setStatus(`${index + 1}/${eventTypes.length} · ${eventLabels[type]}`);
      if (!await send(type)) {
        completion = "A sequência parou porque um evento não foi enviado.";
        break;
      }
    }
    active.current = null;
    setRunning(false);
    setStatus(controller.signal.aborted ? "Sequência interrompida." : completion);
  }

  return <div className="sim-sequence">
    <h3>Sequência automática</h3>
    <p className="speech-note">Envia mensagem, presente, seguidor, curtidas e compartilhamento, nessa ordem.</p>
    <div className="ranking-controls">
      <label className="speech-field">Intervalo entre eventos
        <select value={seconds} disabled={running} onChange={(event) => setSeconds(Number(event.target.value))}>
          {[2, 4, 6, 8].map((value) => <option key={value} value={value}>{value} segundos</option>)}
        </select>
      </label>
      {running
        ? <Button variant="outline" onClick={() => active.current?.abort()}>Interromper sequência</Button>
        : <Button disabled={!online || pending} onClick={() => void start()}>Iniciar sequência</Button>}
    </div>
    <p className="speech-note" role="status">{status}</p>
  </div>;
}
