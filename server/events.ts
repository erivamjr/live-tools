import { randomUUID } from "node:crypto";
import type { Activity, EventType } from "../shared/live";

export function simulate(type: EventType): Activity {
  const examples: Record<EventType, [string, string]> = {
    chat: ["pixel_rafa", "Bora buscar a próxima vitória!"],
    gift: ["luna.gg", "Enviou Rosa ×3"],
    follow: ["storm_br", "Começou a seguir o canal"],
    like: ["duo_do_caos", "Enviou 25 curtidas"],
    share: ["ninja_do_lobby", "Compartilhou a live"],
  };
  const [user, message] = examples[type];
  return { id: randomUUID(), type, user, message, receivedAt: new Date().toISOString(), source: "simulator" };
}

const stringValue = (value: unknown) => typeof value === "string" && value.trim() ? value.trim() : undefined;
const positiveInt = (value: unknown) =>
  typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 2_147_483_647 ? value : undefined;

export function normalize(type: EventType, data: Record<string, unknown>) {
  const user = data.user as Record<string, unknown> | undefined;
  const common = data.common as Record<string, unknown> | undefined;
  const gift = (data.giftDetails ?? data.gift) as Record<string, unknown> | undefined;
  const quantity = positiveInt(type === "gift" ? data.repeatCount : type === "like" ? (data.count ?? data.likeCount) : undefined);
  const unitDiamonds = positiveInt(gift?.diamondCount ?? data.diamondCount);
  const giftType = gift?.giftType ?? gift?.type ?? data.giftType;
  if (type === "gift" && giftType === 1 && data.repeatEnd !== true && data.repeatEnd !== 1) return null;

  const chatText = stringValue(data.content) ?? stringValue(data.comment);
  if (type === "chat" && !chatText) return null;
  const messages: Record<EventType, string> = {
    chat: chatText ?? "",
    gift: `Enviou ${stringValue(gift?.giftName ?? gift?.name ?? data.giftName) ?? "um presente"}${quantity ? ` ×${quantity}` : ""}`,
    like: quantity ? `Enviou ${quantity} curtida(s)` : "Enviou curtidas",
    follow: "Começou a seguir o canal",
    share: "Compartilhou a live",
  };

  return {
    type,
    platformId: stringValue(common?.msgId ?? data.msgId),
    user: stringValue(user?.displayId ?? user?.uniqueId ?? data.uniqueId) ?? stringValue(user?.nickname ?? data.nickname) ?? "Espectador",
    userId: stringValue(user?.userId ?? user?.id ?? data.userId),
    message: messages[type].slice(0, 1000),
    quantity,
    diamonds: type === "gift" && unitDiamonds && quantity ? positiveInt(unitDiamonds * quantity) : undefined,
    receivedAt: new Date(),
  };
}
