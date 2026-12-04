import { apiFetch } from "./api";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import type { ManualGiftEntry } from "../shared/ranking";

const today = () => new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
}).format(new Date());

export function ManualGifts({ onChange }: { onChange: () => void }) {
  const [data, setData] = useState<{ entries: ManualGiftEntry[]; hasMore: boolean }>();
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState<ManualGiftEntry>();

  useEffect(() => {
    const controller = new AbortController();
    void apiFetch(`/api/manual-gifts?page=${page}`, { signal: controller.signal, cache: "no-store" }).then(async (response) => {
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (controller.signal.aborted) return;
      if (!result.entries.length && page > 0) setPage(page - 1);
      else setData(result);
    }).catch(() => {
      if (!controller.signal.aborted) setError("Não foi possível carregar os lançamentos.");
    });
    return () => controller.abort();
  }, [page, revision]);

  async function mutate(path: string, success: string, body?: object) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await apiFetch(`/api/manual-gifts${path}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.error ?? (response.status === 404 && path
          ? "Este lançamento já foi excluído." : "Não foi possível salvar a alteração."));
      }
      setMessage(success);
      onChange();
      setRevision((value) => value + 1);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Falha na operação.");
      setRevision((value) => value + 1);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const diamonds = fields.get("diamonds");
    if (await mutate("", "Lançamento registrado.", {
      user: fields.get("user"), occurredOn: fields.get("occurredOn"),
      quantity: Number(fields.get("quantity")), diamonds: diamonds === "" ? null : Number(diamonds),
    })) {
      setPage(0);
      form.reset();
    }
  }

  return (
    <section className="manual-gifts" aria-labelledby="manual-title">
      <h3 id="manual-title">Lançamentos manuais</h3>
      <p className="speech-note">Use o @ do TikTok para somar ao espectador já capturado quando o nome corresponder. A exclusão se aplica aos lançamentos desta lista.</p>
      <form className="ranking-controls" onSubmit={save}>
        <label className="speech-field">Espectador<input name="user" placeholder="@espectador" required maxLength={80} /></label>
        <label className="speech-field">Data do presente<input name="occurredOn" type="date" required defaultValue={today()} /></label>
        <label className="speech-field">Presentes<input name="quantity" type="number" required min={1} max={2147483647} defaultValue={1} /></label>
        <label className="speech-field">Diamantes (opcional)<input name="diamonds" type="number" min={0} max={2147483647} /></label>
        <Button type="submit" disabled={busy || !!deleting}>Adicionar lançamento</Button>
      </form>
      {message && <p role="status">{message}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {deleting && <div className="manual-delete" role="group" aria-label="Confirmar exclusão">
        <p>Excluir o lançamento de <strong>{deleting.user}</strong> de {deleting.occurredOn.split("-").reverse().join("/")}?</p>
        <Button disabled={busy} onClick={async () => {
          if (await mutate(`/${encodeURIComponent(deleting.id)}/delete`, "Lançamento excluído.")) setDeleting(undefined);
        }}>Confirmar exclusão</Button>
        <Button disabled={busy} variant="outline" onClick={() => setDeleting(undefined)}>Cancelar</Button>
      </div>}
      {data?.entries.length ? <div className="ranking-table">
        <table>
          <thead><tr><th>Data</th><th>Espectador</th><th>Presentes</th><th>Diamantes</th><th>Ações</th></tr></thead>
          <tbody>{data.entries.map((entry) => <tr key={entry.id}>
            <td>{entry.occurredOn.split("-").reverse().join("/")}</td><th scope="row">{entry.user}</th>
            <td>{entry.quantity}</td><td>{entry.diamonds ?? "—"}</td>
            <td><Button disabled={busy || !!deleting} variant="outline" onClick={() => setDeleting(entry)}>Excluir</Button></td>
          </tr>)}</tbody>
        </table>
      </div> : data && <p>Nenhum lançamento manual.</p>}
      {(page > 0 || data?.hasMore) && <div className="speech-actions">
        <Button variant="outline" disabled={page === 0 || busy || !!deleting} onClick={() => setPage(page - 1)}>Anterior</Button>
        <Button variant="outline" disabled={!data?.hasMore || busy || !!deleting} onClick={() => setPage(page + 1)}>Próxima</Button>
      </div>}
    </section>
  );
}
