import { apiFetch } from "../api";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Activity } from "../../shared/live";
import { geminiVoices, type GeminiVoice } from "../../shared/gemini-voices";
import { announce, defaults, followText, queueLimit, speechText, type SpeechSettings } from "./filters";
import { speechRecovery } from "./recovery";

const storageKey = "erlmatador-chat-speech-v1";
const sample = "Teste de voz. Bora buscar a próxima vitória!";

function loadSettings(): SpeechSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
    return {
      voice: typeof saved.voice === "string" ? saved.voice : defaults.voice,
      geminiVoice: geminiVoices.find((name) => name === saved.geminiVoice) ?? "",
      useWindows: saved.useWindows === true,
      autoRead: saved.autoRead !== false,
      followEnabled: saved.followEnabled !== false,
      followAnnouncement: typeof saved.followAnnouncement === "string" ? saved.followAnnouncement.slice(0, 300) : defaults.followAnnouncement,
      rate: saved.rate >= 0.5 && saved.rate <= 2 ? Number(saved.rate) : defaults.rate,
      volume: saved.volume >= 0 && saved.volume <= 1 && saved.volume !== null ? Number(saved.volume) : defaults.volume,
      maxLength: saved.maxLength >= 30 && saved.maxLength <= 300 ? Number(saved.maxLength) : defaults.maxLength,
      blockLinks: saved.blockLinks !== false,
      readUser: saved.readUser === true,
      announcement: typeof saved.announcement === "string" ? saved.announcement.slice(0, 80) : defaults.announcement,
      blockedWords: typeof saved.blockedWords === "string" ? saved.blockedWords : "",
      blockedUsers: typeof saved.blockedUsers === "string" ? saved.blockedUsers : "",
    };
  } catch {
    return defaults;
  }
}

type Item = { id: string; text: string; event?: Activity; previewVoice?: GeminiVoice };
const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;

export function useChatSpeech(connected = false) {
  const [settings, setSettings] = useState(loadSettings);
  const config = useRef(settings);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [windowsVoice, setWindowsVoice] = useState(false);
  const [useWindows, setUseWindows] = useState(settings.useWindows);
  const windowsAvailable = useRef(false);
  const preferWindows = useRef(settings.useWindows);
  const [geminiVoice, setGeminiVoice] = useState<GeminiVoice | "">(settings.geminiVoice as GeminiVoice | "");
  const gemini = useRef<GeminiVoice | "">(settings.geminiVoice as GeminiVoice | "");
  const retryAt = useRef(0);
  const quotaDelay = useRef(60);
  const [geminiStatus, setGeminiStatus] = useState("");
  const request = useRef<AbortController | undefined>(undefined);
  const [enabled, setEnabled] = useState(false);
  const enabledRef = useRef(false);
  const [error, setError] = useState("");
  const [queue, setQueue] = useState<Item[]>([]);
  const waiting = useRef<Item[]>([]);
  const [current, setCurrent] = useState<Item>();
  const active = useRef<{ utterance: SpeechSynthesisUtterance; timer: number } | undefined>(undefined);
  const recoveryTimer = useRef<number | undefined>(undefined);

  const cancel = useCallback(() => {
    window.clearTimeout(recoveryTimer.current);
    recoveryTimer.current = undefined;
    const controller = request.current;
    request.current = undefined;
    controller?.abort();
    if (active.current) {
      window.clearTimeout(active.current.timer);
      active.current = undefined;
      synth?.cancel();
    }
  }, []);

  useEffect(() => {
    if (connected && config.current.autoRead) {
      enabledRef.current = true;
      setEnabled(true);
      setError("");
    }
  }, [connected]);

  useEffect(() => {
    const controller = new AbortController();
    void apiFetch("/api/speech", { signal: controller.signal }).then((response) => response.json()).then((data) => {
      windowsAvailable.current = data.windows === true;
      setWindowsVoice(windowsAvailable.current);
    }).catch(() => {});
    return () => { controller.abort(); cancel(); };
  }, [cancel]);

  useEffect(() => {
    if (!synth) return;
    const refresh = () => {
      const list = synth.getVoices().filter((voice) => voice.localService && /^pt(?:-|$)/i.test(voice.lang));
      list.sort((a, b) => Number(/^pt-br$/i.test(b.lang)) - Number(/^pt-br$/i.test(a.lang)));
      voicesRef.current = list;
      setVoices(list);
    };
    refresh();
    synth.addEventListener("voiceschanged", refresh);
    return () => {
      synth.removeEventListener("voiceschanged", refresh);
      cancel();
    };
  }, [cancel]);

  const pump = useCallback(function playNext() {
    if (active.current || request.current) return;
    const voice = (config.current.voice && voicesRef.current.find(({ voiceURI }) => voiceURI === config.current.voice))
      || voicesRef.current[0];
    const useNative = windowsAvailable.current && (preferWindows.current || !voice);
    const usingFallback = Date.now() < retryAt.current;
    const google = waiting.current[0]?.previewVoice || (usingFallback ? "" : gemini.current);
    function retryLater(delay: number) {
      window.clearTimeout(recoveryTimer.current);
      recoveryTimer.current = window.setTimeout(() => {
        recoveryTimer.current = undefined;
        if (enabledRef.current) playNext();
      }, delay);
    }
    if (!waiting.current.length) return;
    if (!google && !useNative && (!synth || !voice)) {
      retryLater(Math.max(1000, retryAt.current - Date.now()));
      return;
    }
    const item = waiting.current[0];
    waiting.current = waiting.current.slice(1);
    setQueue(waiting.current);
    setCurrent(item);
    function fail(failure: string) {
      setError(failure);
      // A provider failure must not change the user's enabled preference.
      retryLater(30000);
    }
    function speakOnWindows() {
      const controller = new AbortController();
      request.current = controller;
      void apiFetch("/api/speech", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
        body: JSON.stringify({ text: item.text, rate: config.current.rate, volume: config.current.volume }),
      }).then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        if (request.current !== controller) return;
        request.current = undefined;
        setCurrent(undefined);
        setError("");
        playNext();
      }).catch(() => {
        if (request.current !== controller) return;
        request.current = undefined;
        setCurrent(undefined);
        fail("O Windows não conseguiu reproduzir a voz. Verifique o dispositivo de áudio e teste novamente.");
      });
    }
    if (google) {
      const controller = new AbortController();
      request.current = controller;
      void (async () => {
        let url: string | undefined;
        let playback: HTMLAudioElement | undefined;
        let status = 0;
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(90000)]);
        function stopAudio() { playback?.pause(); }
        try {
          const response = await apiFetch(item.previewVoice ? "/api/speech/gemini" : "/api/speech/gemini/chat", {
            method: "POST", headers: { "Content-Type": "application/json" }, signal,
            body: JSON.stringify({ voice: google, text: item.text }),
          });
          if (!response.ok) {
            status = response.status;
            const detail = await response.json().catch(() => null);
            throw new Error(response.status === 429 ? "Cota do Gemini atingida." : detail?.error ?? "Gemini indisponível.");
          }
          url = URL.createObjectURL(await response.blob());
          signal.throwIfAborted();
          playback = new Audio(url);
          playback.volume = config.current.volume;
          playback.playbackRate = config.current.rate;
          const audio = playback;
          signal.addEventListener("abort", stopAudio, { once: true });
          await new Promise<void>((resolve, reject) => {
            audio.onended = () => resolve();
            audio.onerror = () => reject(new Error("Falha ao reproduzir o Gemini."));
            signal.addEventListener("abort", () => reject(signal.reason), { once: true });
            void audio.play().catch(reject);
          });
          if (request.current !== controller) return;
          request.current = undefined;
          if (gemini.current === google) {
            retryAt.current = 0;
            quotaDelay.current = 60;
            setGeminiStatus("");
          }
          setCurrent(undefined);
          setError("");
          playNext();
        } catch (cause) {
          if (request.current !== controller) return;
          request.current = undefined;
          if (item.previewVoice) {
            setCurrent(undefined);
            const detail = cause instanceof Error && cause.name === "NotAllowedError"
              ? "O navegador bloqueou a reprodução automática. Use Gerar amostra e clique em Reproduzir."
              : cause instanceof Error ? cause.message : "Falha ao gerar a amostra.";
            setError(`Teste de ${item.previewVoice}: ${detail}`);
            playNext();
            return;
          }
          if (gemini.current !== google) {
            waiting.current = [item, ...waiting.current].slice(0, queueLimit);
            playNext();
            return;
          }
          const { delay, nextQuotaDelay, fallback } = speechRecovery(status, quotaDelay.current, windowsAvailable.current, Boolean(synth && voicesRef.current.length));
          quotaDelay.current = nextQuotaDelay;
          retryAt.current = Date.now() + delay * 1000;
          const detail = cause instanceof Error ? cause.message : "Falha no Gemini.";
          setGeminiStatus(`${detail} ${fallback === "windows" ? "Usando o Windows." : fallback === "browser" ? "Usando a voz local do navegador." : "Aguardando para tentar novamente, sem desativar a leitura."} Nova tentativa do Google após ${delay} s.`);
          if (fallback === "windows") speakOnWindows();
          else {
            setCurrent(undefined);
            waiting.current = [item, ...waiting.current].slice(0, queueLimit);
            setQueue(waiting.current);
            if (fallback === "browser") playNext();
            else retryLater(delay * 1000);
          }
        } finally {
          signal.removeEventListener("abort", stopAudio);
          stopAudio();
          if (url) URL.revokeObjectURL(url);
        }
      })();
      return;
    }
    if (useNative || (usingFallback && windowsAvailable.current)) {
      speakOnWindows();
      return;
    }
    if (!voice || !synth) return;
    const utterance = new SpeechSynthesisUtterance(item.text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = config.current.rate;
    utterance.volume = config.current.volume;
    function finish(failure?: string) {
      if (active.current?.utterance !== utterance) return;
      window.clearTimeout(active.current.timer);
      active.current = undefined;
      setCurrent(undefined);
      if (failure) {
        synth?.cancel();
        if (windowsAvailable.current) {
          preferWindows.current = true;
          setUseWindows(true);
          setCurrent(item);
          speakOnWindows();
        } else {
          fail(failure);
        }
        return;
      }
      setError("");
      playNext();
    }
    utterance.onend = () => finish();
    utterance.onerror = ({ error: code }) => finish(
      code === "not-allowed" ? "O navegador bloqueou o áudio. Clique em Testar voz para tentar novamente."
        : `A voz falhou (${code}). Selecione outra voz ou verifique a saída de áudio.`,
    );
    active.current = { utterance, timer: window.setTimeout(() => finish("A voz não respondeu. Teste novamente."), 45000) };
    try {
      synth.speak(utterance);
    } catch {
      finish("O navegador não conseguiu iniciar a voz.");
    }
  }, []);

  function clear() {
    waiting.current = [];
    setQueue([]);
    cancel();
    setCurrent(undefined);
  }

  function test(enable = false) {
    if ((!gemini.current && !voicesRef.current.length && !windowsAvailable.current) || waiting.current.length >= queueLimit) return;
    if (enable) {
      update("autoRead", true);
      enabledRef.current = true;
      setEnabled(true);
    }
    setError("");
    if (enable && gemini.current) { pump(); return; }
    const { readUser, announcement } = config.current;
    const text = readUser ? announce("Fulano", sample, announcement) : sample;
    waiting.current = [...waiting.current, { id: crypto.randomUUID(), text, previewVoice: gemini.current || undefined }];
    setQueue(waiting.current);
    pump();
  }

  function disable() {
    update("autoRead", false);
    enabledRef.current = false;
    setEnabled(false);
    clear();
  }

  function testFollow() {
    if (waiting.current.length >= queueLimit) return;
    setError("");
    waiting.current = [...waiting.current, {
      id: crypto.randomUUID(), text: followText("Fulano", config.current.followAnnouncement),
      previewVoice: gemini.current || undefined,
    }];
    setQueue(waiting.current);
    pump();
  }

  function update<K extends keyof SpeechSettings>(key: K, value: SpeechSettings[K]) {
    config.current = { ...config.current, [key]: value };
    setSettings(config.current);
    try { localStorage.setItem(storageKey, JSON.stringify(config.current)); } catch { /* Browser storage is optional. */ }
    waiting.current = waiting.current.flatMap((item) => {
      if (!item.event) return [item];
      const text = speechText(item.event, config.current);
      return text ? [{ ...item, text }] : [];
    });
    setQueue(waiting.current);
  }

  const enqueue = useCallback((event: Activity) => {
    if (!enabledRef.current || (!gemini.current && !voicesRef.current.length && !windowsAvailable.current) || waiting.current.length >= queueLimit) return;
    const text = speechText(event, config.current);
    if (!text) return;
    waiting.current = [...waiting.current, { id: event.id, text, event }];
    setQueue(waiting.current);
    pump();
  }, [pump]);

  function skip() {
    cancel();
    setCurrent(undefined);
    pump();
  }

  function selectWindows(value: boolean) {
    update("useWindows", value);
    preferWindows.current = value;
    setUseWindows(value);
  }
  function selectGemini(value: string) {
    const voice = geminiVoices.find((name) => name === value) ?? "";
    update("geminiVoice", voice);
    gemini.current = voice;
    retryAt.current = 0;
    quotaDelay.current = 60;
    setGeminiVoice(voice);
    setGeminiStatus("");
    setError("");
    if (enabledRef.current) pump();
  }
  return { settings, voices, supported: Boolean(synth), windowsVoice, useWindows, selectWindows,
    geminiVoice, geminiStatus, selectGemini, enabled, error, queue, current, update, test, testFollow, disable, clear, skip, enqueue };
}
