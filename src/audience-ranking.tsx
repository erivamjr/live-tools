import { apiFetch } from "./api";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { rankingPeriods, type RankingPeriod } from "../shared/ranking";

type Period = Exclude<RankingPeriod, "custom">;
const periods = ["day", "month", "year", "all"] as const;
const number = new Intl.NumberFormat("pt-BR");
const titles = { likes: "Ranking de curtidas", participation: "Ranking de participação" };
const details = [
  ["messages", "Mensagens"], ["gifts", "Eventos de presente"], ["follows", "Seguimentos"],
  ["shares", "Compartilhamentos"], ["likeEvents", "Eventos de curtida"],
] as const;
type Row = { key: string; user: string; likes: number; interactions: number } & Record<(typeof details)[number][0], number>;

export function AudienceRanking({ revision, mode }: { revision: number; mode: keyof typeof titles }) {
  const participation = mode === "participation";
  const [period, setPeriod] = useState<Period>("day");
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<{ period: Period; rows?: Row[] }>();

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await apiFetch(`/api/rankings/${mode}?period=${period}`, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error();
        const rows: Row[] = await response.json();
        if (!controller.signal.aborted) setResult({ period, rows });
      } catch {
        if (!controller.signal.aborted) setResult({ period });
      }
    }
    void load();
    const timer = window.setInterval(load, 10000);
    return () => { window.clearInterval(timer); controller.abort(); };
  }, [period, refresh, revision, mode]);

  const current = result?.period === period ? result : undefined;
  return <section className="surface panel" aria-labelledby="audience-title">
    <div className="panel-heading"><div><h2 id="audience-title">{titles[mode]}</h2>
      <p>{participation ? "Interações registradas do TikTok" : "Incrementos de curtidas capturados do TikTok"} · horário de Brasília</p></div></div>
    <div className="ranking-controls">
      <label className="speech-field">Período
        <select value={period} onChange={(event) => setPeriod(event.target.value as Period)}>
          {periods.map((value) => <option key={value} value={value}>{rankingPeriods[value]}</option>)}
        </select>
      </label>
      <Button variant="outline" onClick={() => setRefresh((value) => value + 1)}>Atualizar</Button>
    </div>
    {!current ? <p role="status">Carregando ranking…</p>
      : !current.rows ? <p role="alert" className="error">Não foi possível carregar o ranking. Verifique o servidor local.</p>
      : !current.rows.length ? <p role="status">{participation ? "Nenhuma interação registrada neste período." : "Nenhuma curtida registrada neste período."}</p>
      : <div className="ranking-table"><table>
        <thead><tr><th scope="col">Posição</th><th scope="col">Espectador</th><th scope="col" aria-sort="descending">{participation ? "Interações" : "Curtidas"}</th>
          {participation && details.map(([key, label]) => <th key={key} scope="col">{label}</th>)}
        </tr></thead>
        <tbody>{current.rows.map((row, index) => <tr key={row.key}>
          <td>{index + 1}</td><th scope="row">{row.user}</th><td>{number.format(participation ? row.interactions : row.likes)}</td>
          {participation && details.map(([key]) => <td key={key}>{number.format(row[key])}</td>)}
        </tr>)}</tbody>
      </table></div>}
    <p className="speech-note">{participation
      ? "Até 100 espectadores. Cada evento recebido conta uma vez. A tabela não mede tempo assistido."
      : "Até 100 espectadores. O TikTok pode agrupar ou omitir curtidas."}</p>
  </section>;
}
