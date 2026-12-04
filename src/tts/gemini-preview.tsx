import { apiFetch } from "../api";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { geminiVoices, type GeminiVoice } from "../../shared/gemini-voices";

export function GeminiPreview({ volume, rate }: { volume: number; rate: number }) {
  const [voice, setVoice] = useState<GeminiVoice>("Kore");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [sample, setSample] = useState<{ blob: Blob; voice: GeminiVoice }>();
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!sample) return;
    const objectUrl = URL.createObjectURL(sample.blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [sample]);

  async function generate() {
    setPending(true);
    setError("");
    setSample(undefined);
    setUrl("");
    try {
      const response = await apiFetch("/api/speech/gemini", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ voice }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.error ?? "A rota de teste está indisponível. Verifique se o servidor foi atualizado.");
      }
      setSample({ blob: await response.blob(), voice });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Falha ao gerar amostra.");
    } finally {
      setPending(false);
    }
  }

  return <fieldset className="alert-rule">
    <legend>Teste de voz do Google Gemini</legend>
    <p className="speech-note">Gera uma frase fixa em português do Brasil para comparar as vozes antes de escolher a do chat.</p>
    <label className="speech-field">Voz do Google
      <select value={voice} disabled={pending} onChange={(event) => setVoice(event.target.value as GeminiVoice)}>
        {geminiVoices.map((name) => <option key={name}>{name}</option>)}
      </select>
    </label>
    <Button variant="outline" disabled={pending} onClick={() => void generate()}>{pending ? "Gerando amostra…" : "Gerar amostra"}</Button>
    {error && <p role="alert" className="error">{error}</p>}
    {sample && url && <div>
      <p role="status" className="speech-note">Amostra de {sample.voice} pronta. Clique em reproduzir.</p>
      <audio controls src={url} aria-label={`Amostra de ${sample.voice}`} ref={(node) => {
        if (node) { node.volume = volume; node.playbackRate = rate; }
      }} />
    </div>}
  </fieldset>;
}
