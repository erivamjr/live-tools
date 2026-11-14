import { useEffect, useState } from "react";
import { Gift } from "lucide-react";
import { Button } from "@/components/ui/button";
import { rankingMetrics, rankingPeriods, type GiftRank, type RankingMetric, type RankingPeriod } from "../shared/ranking";

const format = new Intl.NumberFormat("pt-BR");
const total = (value: number | null) => value === null ? "—" : format.format(value);

export function GiftRanking({ revision }: { revision: number }) {
  const [period, setPeriod] = useState<RankingPeriod>("day");
  const [metric, setMetric] = useState<RankingMetric>("diamonds");
  const [refresh, setRefresh] = useState(0);
  const [rows, setRows] = useState<GiftRank[]>();
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/rankings/gifts?period=${period}&metric=${metric}`, {
          signal: controller.signal, cache: "no-store",
        });
        if (!response.ok) throw new Error(String(response.status));
        const data: GiftRank[] = await response.json();
        if (controller.signal.aborted) return;
        setRows(data);
        setError("");
      } catch {
        if (controller.signal.aborted) return;
        setRows(undefined);
        setError("Não foi possível carregar o ranking. Verifique o servidor local e tente atualizar.");
      }
    }, 100);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [period, metric, refresh, revision]);

  return (
    <section className="surface panel" aria-labelledby="gift-ranking-title">
      <div className="panel-heading"><span className="section-icon"><Gift size={20} /></span>
        <div><h2 id="gift-ranking-title">Ranking de presentes</h2><p>Presentes capturados de @erlmatador · horário de Brasília</p></div>
      </div>
      <div className="ranking-controls">
        <label className="speech-field">Período
          <select value={period} onChange={(event) => { setRows(undefined); setPeriod(event.target.value as RankingPeriod); }}>
            {Object.entries(rankingPeriods).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label className="speech-field">Classificar por
          <select value={metric} onChange={(event) => { setRows(undefined); setMetric(event.target.value as RankingMetric); }}>
            {Object.entries(rankingMetrics).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <Button variant="outline" onClick={() => setRefresh((value) => value + 1)}>Atualizar</Button>
      </div>
      {error ? <p className="error" role="alert">{error}</p> : !rows ? <p role="status">Carregando ranking…</p>
        : rows.length === 0 ? <p role="status">Nenhum presente capturado neste período.</p>
        : <>
          <div className="ranking-table">
            <table>
              <thead><tr><th scope="col">Posição</th><th scope="col">Espectador</th>
                <th scope="col" aria-sort={metric === "diamonds" ? "descending" : undefined}>Diamantes</th>
                <th scope="col" aria-sort={metric === "gifts" ? "descending" : undefined}>Presentes</th>
              </tr></thead>
              <tbody>{rows.map((row, index) => <tr key={row.key}>
                <td>{index + 1}</td><th scope="row">{row.user}</th><td>{total(row.diamonds)}</td><td>{total(row.gifts)}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <p className="speech-note">Até 100 espectadores. Os totais somam os valores informados pelo TikTok. O traço indica um total indisponível.</p>
        </>}
    </section>
  );
}
