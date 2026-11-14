import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { rankingPeriods, type RankingPeriod } from "../shared/ranking";

type Period = Exclude<RankingPeriod, "custom">;
const periods = ["day", "month", "year", "all"] as const;
const number = new Intl.NumberFormat("pt-BR");
type Row = { key: string; user: string; likes: number };

export function AudienceRanking({ revision }: { revision: number }) {
  const [period, setPeriod] = useState<Period>("day");
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<{ period: Period; rows?: Row[] }>();

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/rankings/likes?period=${period}`, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error();
        const rows: Row[] = await response.json();
        if (!controller.signal.aborted) setResult({ period, rows });
      } catch {
        if (!controller.signal.aborted) setResult({ period });
      }
    }, 150);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [period, refresh, revision]);

  const current = result?.period === period ? result : undefined;
  return <section className="surface panel" aria-labelledby="audience-title">
    <div className="panel-heading"><div><h2 id="audience-title">Ranking de curtidas</h2>
      <p>Incrementos de curtidas capturados do TikTok · horário de Brasília</p></div></div>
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
      : !current.rows.length ? <p role="status">Nenhuma curtida registrada neste período.</p>
      : <div className="ranking-table"><table>
        <thead><tr><th scope="col">Posição</th><th scope="col">Espectador</th><th scope="col" aria-sort="descending">Curtidas</th></tr></thead>
        <tbody>{current.rows.map((row, index) => <tr key={row.key}>
          <td>{index + 1}</td><th scope="row">{row.user}</th><td>{number.format(row.likes)}</td>
        </tr>)}</tbody>
      </table></div>}
    <p className="speech-note">Até 100 espectadores. O TikTok pode agrupar ou omitir curtidas.</p>
  </section>;
}
