import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import type { Express } from "express";
import { geminiVoices, type GeminiVoice } from "../shared/gemini-voices";

const model = "gemini-2.5-flash-preview-tts";
const sample = "Olá! Aqui é o ERLMatador. Bora buscar a próxima vitória no Fortnite!";

function apiKey() {
  if (process.env.GEMINI_API_KEY?.trim()) return process.env.GEMINI_API_KEY.trim();
  try {
    return parseEnv(readFileSync(new URL("../.env", import.meta.url), "utf8")).GEMINI_API_KEY?.trim();
  } catch {
    return undefined;
  }
}

export async function generateGeminiSample(key: string, voice: GeminiVoice, request = fetch) {
  const response = await request(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(30000),
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ parts: [{ text: `Leia em português do Brasil, com energia: ${sample}` }] }],
      generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } },
    }),
  });
  if (!response.ok) return { status: response.status } as const;
  const result = await response.json();
  const part = result.candidates?.[0]?.content?.parts?.find((item: { inlineData?: { data?: unknown } }) =>
    typeof item.inlineData?.data === "string" && item.inlineData.data.length > 0);
  if (!part) return { status: 502 } as const;
  const pcm = Buffer.from(part.inlineData.data, "base64");
  if (!pcm.length || pcm.length % 2 || pcm.length > 2_880_000) return { status: 502 } as const;
  const header = Buffer.alloc(44);
  header.write("RIFF"); header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVEfmt ", 8); header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(24000, 24); header.writeUInt32LE(48000, 28);
  header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
  header.write("data", 36); header.writeUInt32LE(pcm.length, 40);
  return { audio: Buffer.concat([header, pcm]) } as const;
}

export function addGeminiSpeech(app: Express) {
  let pending = false;
  app.get("/api/speech/gemini", (_req, res) => res.set("Cache-Control", "no-store").json({ configured: Boolean(apiKey()) }));
  app.post("/api/speech/gemini", async (req, res) => {
    const { voice } = req.body ?? {};
    if (!geminiVoices.includes(voice)) return res.status(400).json({ error: "Escolha uma voz Gemini válida." });
    const key = apiKey();
    if (!key) return res.status(503).json({ error: "Configure GEMINI_API_KEY no arquivo .env local." });
    if (pending) return res.status(409).json({ error: "Aguarde a amostra em andamento." });
    pending = true;
    try {
      const result = await generateGeminiSample(key, voice);
      if (result.audio) return res.set("Cache-Control", "no-store").type("audio/wav").send(result.audio);
      if (result.status === 429) return res.status(429).json({ error: "Limite de uso do Gemini atingido. Confira a cota no AI Studio." });
      return res.status(502).json({ error: `O Gemini não retornou áudio (HTTP ${result.status}). Confira a chave e o acesso ao modelo.` });
    } catch {
      return res.status(502).json({ error: "Não foi possível acessar o Gemini. Verifique a internet e tente novamente." });
    } finally {
      pending = false;
    }
  });
}
