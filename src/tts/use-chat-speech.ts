import { useCallback, useEffect, useRef, useState } from "react";
import type { Activity } from "../../shared/live";
import { announce, defaults, queueLimit, speechText, type SpeechSettings } from "./filters";

const storageKey = "erlmatador-chat-speech-v1";
const sample = "Teste de voz. Bora buscar a próxima vitória!";

function loadSettings(): SpeechSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
    return {
      voice: typeof saved.voice === "string" ? saved.voice : defaults.voice,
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

type Item = { id: string; text: string; event?: Activity };
const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;

export function useChatSpeech() {
  const [settings, setSettings] = useState(loadSettings);
  const config = useRef(settings);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [windowsVoice, setWindowsVoice] = useState(false);
  const [useWindows, setUseWindows] = useState(false);
  const windowsAvailable = useRef(false);
  const preferWindows = useRef(false);
  const request = useRef<AbortController | undefined>(undefined);
  const [enabled, setEnabled] = useState(false);
  const enabledRef = useRef(false);
  const [error, setError] = useState("");
  const [queue, setQueue] = useState<Item[]>([]);
  const waiting = useRef<Item[]>([]);
  const [current, setCurrent] = useState<Item>();
  const active = useRef<{ utterance: SpeechSynthesisUtterance; timer: number } | undefined>(undefined);

  const cancel = useCallback(() => {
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
    const controller = new AbortController();
    void fetch("/api/speech", { signal: controller.signal }).then((response) => response.json()).then((data) => {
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
    if ((!useNative && (!synth || !voice)) || !waiting.current.length) return;
    const item = waiting.current[0];
    waiting.current = waiting.current.slice(1);
    setQueue(waiting.current);
    setCurrent(item);
    function fail(failure: string) {
      enabledRef.current = false;
      setEnabled(false);
      waiting.current = [];
      setQueue([]);
      setError(failure);
    }
    function speakOnWindows() {
      const controller = new AbortController();
      request.current = controller;
      void fetch("/api/speech", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
        body: JSON.stringify({ text: item.text, rate: config.current.rate, volume: config.current.volume }),
      }).then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        if (request.current !== controller) return;
        request.current = undefined;
        setCurrent(undefined);
        playNext();
      }).catch(() => {
        if (request.current !== controller) return;
        request.current = undefined;
        setCurrent(undefined);
        fail("O Windows não conseguiu reproduzir a voz. Verifique o dispositivo de áudio e teste novamente.");
      });
    }
    if (useNative) {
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
    if ((!voicesRef.current.length && !windowsAvailable.current) || waiting.current.length >= queueLimit) return;
    if (enable) {
      enabledRef.current = true;
      setEnabled(true);
    }
    setError("");
    const { readUser, announcement } = config.current;
    const text = readUser ? announce("Fulano", sample, announcement) : sample;
    waiting.current = [...waiting.current, { id: crypto.randomUUID(), text }];
    setQueue(waiting.current);
    pump();
  }

  function disable() {
    enabledRef.current = false;
    setEnabled(false);
    clear();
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
    if (!enabledRef.current || (!voicesRef.current.length && !windowsAvailable.current) || waiting.current.length >= queueLimit) return;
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
    preferWindows.current = value;
    setUseWindows(value);
  }
  return { settings, voices, supported: Boolean(synth), windowsVoice, useWindows, selectWindows, enabled, error, queue, current, update, test, disable, clear, skip, enqueue };
}
