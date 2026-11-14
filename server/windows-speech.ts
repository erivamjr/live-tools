import { spawn } from "node:child_process";
import type { Express } from "express";

const script = `
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [System.Text.Encoding]::UTF8
$item = [Console]::In.ReadToEnd() | ConvertFrom-Json
Add-Type -AssemblyName System.Speech
$speaker = [System.Speech.Synthesis.SpeechSynthesizer]::new()
try {
  $voice = $speaker.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -eq 'pt-BR' } | Select-Object -First 1
  if (!$voice) { throw 'Voz pt-BR indisponivel' }
  $speaker.SelectVoice($voice.VoiceInfo.Name)
  $speaker.Rate = $item.rate
  $speaker.Volume = $item.volume
  $speaker.SetOutputToDefaultAudioDevice()
  $speaker.Speak($item.text)
} finally { $speaker.Dispose() }
`;

export function addWindowsSpeech(app: Express) {
  let speaking = false;
  app.get("/api/speech", (_req, res) => res.json({ windows: process.platform === "win32" }));
  app.post("/api/speech", (req, res) => {
    const { text, rate, volume } = req.body ?? {};
    if (process.platform !== "win32") return res.sendStatus(501);
    if (typeof text !== "string" || !text.trim() || text.length > 650 ||
        typeof rate !== "number" || rate < 0.5 || rate > 2 ||
        typeof volume !== "number" || volume < 0 || volume > 1) return res.sendStatus(400);
    if (speaking) return res.sendStatus(409);
    speaking = true;
    const child = spawn("powershell.exe", [
      "-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64"),
    ], { windowsHide: true, stdio: ["pipe", "ignore", "ignore"] });
    const timer = setTimeout(() => child.kill(), 40000);
    res.on("close", () => { if (!res.writableEnded) child.kill(); });
    child.stdin.on("error", () => child.kill());
    child.on("error", () => { if (!res.destroyed) res.sendStatus(503); });
    child.once("close", (code) => {
      clearTimeout(timer);
      speaking = false;
      if (!res.destroyed && !res.writableEnded) res.sendStatus(code === 0 ? 204 : 503);
    });
    child.stdin.end(JSON.stringify({ text, rate: Math.round(5 * Math.log2(rate)), volume: Math.round(volume * 100) }), "utf8");
  });
}
