import { useEffect, useState } from "react";
import { Trophy } from "lucide-react";
import { apiBase, apiFetch } from "./api";
import { Button } from "./components/ui/button";
import { rankingMetrics, type GiftRank, type RankingMetric } from "../shared/ranking";

export function RankingOverlayPanel() {
  const [limit, setLimit] = useState(() => Math.max(1, Math.min(10, Number(localStorage.getItem("ranking-overlay-limit")) || 5)));
  const [metric, setMetric] = useState<RankingMetric>(() => localStorage.getItem("ranking-overlay-metric") === "gifts" ? "gifts" : "diamonds");
  const [token, setToken] = useState<string>();
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void apiFetch("/api/overlay-key", { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error();
      setToken((await response.json()).token);
    }).catch(() => { if (!controller.signal.aborted) setNotice("Não foi possível gerar o link. Reabra este menu para tentar novamente."); });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    localStorage.setItem("ranking-overlay-limit", String(limit));
    localStorage.setItem("ranking-overlay-metric", metric);
  }, [limit, metric]);
  const url = new URL("/", window.location.origin);
  url.search = new URLSearchParams({ overlay: "ranking", limit: String(limit), metric }).toString();
  url.hash = new URLSearchParams({ key: token ?? "", studio: "tiktok.studio" }).toString();
  return <section className="surface panel">
    <div className="panel-heading"><div><h2>Overlay do ranking mensal</h2><p>Mostre os líderes do mês aos espectadores. Atualização automática a cada 15 segundos.</p></div></div>
    <div className="overlay-link">
      <label className="speech-field">Pessoas no ranking
        <select value={limit} onChange={event => { setLimit(Number(event.target.value)); setNotice(""); }}>
          {Array.from({ length: 10 }, (_, index) => <option key={index + 1} value={index + 1}>Top {index + 1}</option>)}
        </select>
      </label>
      <label className="speech-field">Classificar por
        <select value={metric} onChange={event => { setMetric(event.target.value as RankingMetric); setNotice(""); }}>
          {Object.entries(rankingMetrics).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label className="speech-field">URL do ranking<input readOnly value={token === undefined ? "" : url.href} onFocus={event => event.target.select()} /></label>
      <div className="speech-actions">
        <Button disabled={token === undefined} onClick={() => void navigator.clipboard.writeText(url.href).then(() => setNotice("URL copiada."), () => setNotice("Selecione e copie a URL acima."))}>Copiar URL do ranking</Button>
        {token !== undefined && <a href={url.href} target="_blank" rel="noreferrer">Abrir ranking</a>}
      </div>
      <p className="speech-note">Mês atual no horário de Brasília, incluindo lançamentos manuais e sem eventos simulados. Para premiar por valor, use Diamantes, a mesma classificação do painel. Ao mudar estas opções, copie o novo link para a fonte Link no LIVE Studio.</p>
      <p className="speech-note">Sugestão de fonte: 480 × {170 + limit * 66} px.</p>
      <p role="status">{notice}</p>
    </div>
    {token !== undefined && <iframe className="overlay-frame" style={{ height: 170 + limit * 66 }} title="Prévia do ranking mensal" src={url.href} />}
  </section>;
}

export function RankingOverlay() {
  const [data, setData] = useState<{ rows: GiftRank[]; month: string }>();
  const [failed, setFailed] = useState(false);
  const params = new URLSearchParams(location.search);
  const metric = params.get("metric") === "gifts" ? "gifts" : "diamonds";
  const limit = Math.max(1, Math.min(10, Math.trunc(Number(params.get("limit")) || 5)));
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const key = new URLSearchParams(location.hash.slice(1)).get("key") ?? "";
        const response = await fetch(`${apiBase}/api/overlay/gift-ranking?limit=${limit}&metric=${metric}`, {
          headers: { Authorization: `Bearer ${key}` }, signal: controller.signal, cache: "no-store",
        });
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (!controller.signal.aborted) { setData(result); setFailed(false); }
      } catch { if (!controller.signal.aborted) setFailed(true); }
      finally { if (!controller.signal.aborted) timer = setTimeout(() => void refresh(), 15000); }
    }
    void refresh();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [limit, metric]);
  return <section className="monthly-ranking" aria-label="Ranking mensal de presentes">
    <header><Trophy aria-hidden="true" /><div><small>ERLMATADOR · TOP {limit}</small><h1>Ranking de presentes</h1><p>{data?.month ?? "Este mês"}</p></div></header>
    {data && !failed && <ol>{data.rows.map((row, index) => <li key={row.key} data-place={index + 1}>
      <span className="ranking-place">{index + 1}</span><strong title={row.user}>{row.user}</strong>
      <span className="ranking-value">{row[metric]?.toLocaleString("pt-BR") ?? "—"}<small>{metric === "gifts" ? "presentes" : "diamantes"}</small></span>
    </li>)}</ol>}
    <p className="ranking-message" role="status">{failed ? "Ranking temporariamente indisponível. Reconectando…" : !data ? "Carregando ranking…" : !data.rows.length ? "O primeiro lugar pode ser seu!" : "Quem vai conquistar o topo?"}</p>
  </section>;
}
