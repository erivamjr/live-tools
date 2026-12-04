import { apiFetch } from "./api";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { eventLabels, eventTypes, type EventType } from "../shared/live";
import type { HistoryEvent, HistoryPage, HistorySession } from "../shared/history";

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "medium",
});
const format = (value: string) => dateTime.format(new Date(value));

function useHistoryPage<T>(url: string, refresh: number, poll: boolean) {
  const [result, setResult] = useState<{ url: string; data?: HistoryPage<T> }>();
  useEffect(() => {
    const controller = new AbortController();
    let running = false;
    async function load() {
      if (running) return;
      running = true;
      try {
        const response = await apiFetch(url, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error();
        const data: HistoryPage<T> = await response.json();
        if (!controller.signal.aborted) setResult({ url, data });
      } catch {
        if (!controller.signal.aborted) setResult({ url });
      } finally {
        running = false;
      }
    }
    void load();
    const timer = poll ? window.setInterval(load, 10000) : undefined;
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [url, refresh, poll]);
  return result?.url === url ? result : undefined;
}

function Pagination({ page, hasMore, change }: { page: number; hasMore: boolean; change: (page: number) => void }) {
  if (!page && !hasMore) return null;
  return <nav className="speech-actions" aria-label="Paginação do histórico">
    <Button variant="outline" disabled={!page} onClick={() => change(page - 1)}>Anterior</Button>
    <Button variant="outline" disabled={!hasMore} onClick={() => change(page + 1)}>Próxima</Button>
  </nav>;
}

function SessionEvents({ session, back }: { session: HistorySession; back: () => void }) {
  const [page, setPage] = useState(0);
  const [type, setType] = useState<EventType | "">("");
  const [refresh, setRefresh] = useState(0);
  const params = new URLSearchParams({ page: String(page) });
  if (type) params.set("type", type);
  const result = useHistoryPage<HistoryEvent>(`/api/history/${encodeURIComponent(session.id)}/events?${params}`, refresh, session.active && page === 0);
  return <>
    <div className="ranking-controls">
      <Button variant="outline" onClick={back}>Voltar às sessões</Button>
      <label className="speech-field">Tipo de evento
        <select value={type} onChange={(event) => { setType(event.target.value as EventType | ""); setPage(0); }}>
          <option value="">Todos</option>
          {eventTypes.map((value) => <option key={value} value={value}>{eventLabels[value]}</option>)}
        </select>
      </label>
      <Button variant="outline" onClick={() => setRefresh((value) => value + 1)}>Atualizar</Button>
    </div>
    <h3>Sessão de {format(session.startedAt)}</h3>
    {!result ? <p role="status">Carregando eventos…</p>
      : !result.data ? <p className="error" role="alert">Não foi possível carregar os eventos.</p>
      : !result.data.items.length ? <p role="status">Nenhum evento neste filtro.</p>
      : <div className="ranking-table"><table>
        <thead><tr><th>Data e hora</th><th>Evento</th><th>Espectador</th><th>Descrição</th></tr></thead>
        <tbody>{result.data.items.map((event) => <tr key={event.id}>
          <td>{format(event.receivedAt)}</td><td>{eventLabels[event.type] ?? event.type}</td><td>{event.user}</td><td>{event.message}</td>
        </tr>)}</tbody>
      </table></div>}
    <Pagination page={page} hasMore={result?.data?.hasMore ?? false} change={setPage} />
  </>;
}

export function LiveHistory() {
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<HistorySession>();
  const [refresh, setRefresh] = useState(0);
  const result = useHistoryPage<HistorySession>(`/api/history?page=${page}`, refresh, !selected && page === 0);
  return <section className="surface panel live-history" aria-labelledby="history-title">
    <div className="panel-heading"><div><h2 id="history-title">Histórico de lives</h2>
      <p>Sessões de captura de @erlmatador · horário de Brasília</p></div></div>
    {selected ? <SessionEvents key={selected.id} session={selected} back={() => { setSelected(undefined); setRefresh((value) => value + 1); }} /> : <>
      <div className="ranking-controls"><Button variant="outline" onClick={() => setRefresh((value) => value + 1)}>Atualizar</Button></div>
      {!result ? <p role="status">Carregando histórico…</p>
        : !result.data ? <p className="error" role="alert">Não foi possível carregar o histórico. Verifique o servidor local.</p>
        : !result.data.items.length ? <p role="status">Nenhuma sessão de captura registrada.</p>
        : <div className="ranking-table"><table>
          <thead><tr><th>Início da captura</th><th>Fim da captura</th><th>Eventos</th><th>Ações</th></tr></thead>
          <tbody>{result.data.items.map((session) => <tr key={session.id}>
            <th scope="row">{format(session.startedAt)}</th>
            <td>{session.endedAt ? format(session.endedAt) : session.active ? "Em andamento" : "Sem encerramento registrado"}</td>
            <td>{session.eventCount.toLocaleString("pt-BR")}</td>
            <td><Button variant="outline" onClick={() => setSelected(session)}>Ver eventos</Button></td>
          </tr>)}</tbody>
        </table></div>}
      <Pagination page={page} hasMore={result?.data?.hasMore ?? false} change={setPage} />
    </>}
  </section>;
}
