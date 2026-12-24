import type { Activity } from "../../shared/live";

export const defaults = {
  voice: "", rate: 1, volume: 1, blockLinks: true, readUser: false,
  blockedWords: "", blockedUsers: "", maxLength: 180, announcement: "{nome} disse: {mensagem}",
  geminiVoice: "", useWindows: false, autoRead: true,
  followEnabled: true,
  followAnnouncement: "Senhoras e senhores! Uma nova lenda acaba de chegar! Bem-vindo, {usuario}, à tropa do Matador!",
};

export type SpeechSettings = typeof defaults;
export const queueLimit = 20;

export function followText(user: string, template: string) {
  return (template.trim() || defaults.followAnnouncement).replace(/\{(usuario|nome)\}/g, () => user).slice(0, 650);
}

export function announce(user: string, message: string, template: string) {
  const phrase = template.trim() || defaults.announcement;
  const fullPhrase = phrase.includes("{mensagem}") ? phrase : `${phrase}: {mensagem}`;
  const text = fullPhrase.replace(/\{(nome|mensagem)\}/g, (_token, field) => field === "nome" ? user : message);
  return text.length > 650 ? `${text.slice(0, 649).trimEnd()}…` : text;
}

function fold(text: string) {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR").trim();
}

function entries(text: string) {
  return text.split(/[,\n]/).map(fold).filter(Boolean);
}

export function speechText(event: Activity, settings: SpeechSettings) {
  if (entries(settings.blockedUsers).some((user) => user.replace(/^@/, "") === fold(event.user).replace(/^@/, ""))) return null;
  if (event.type === "follow") return settings.followEnabled ? followText(event.user, settings.followAnnouncement) : null;
  if (event.type !== "chat") return null;
  const message = event.message.replace(/\s+/g, " ").trim();
  if (!/[\p{L}\p{N}]/u.test(message) || Array.from(message).length > settings.maxLength) return null;
  if (settings.blockLinks && /(?:https?:\/\/|www\.|\b[\w-]+\.(?:com|net|org|gg|io|br)\b)/i.test(message)) return null;
  if (entries(settings.blockedWords).some((word) => fold(message).includes(word))) return null;
  return settings.readUser ? announce(event.user, message, settings.announcement) : message;
}
