export const ACCOUNT = "erlmatador";

export const eventTypes = ["chat", "gift", "follow", "like", "share"] as const;
export type EventType = (typeof eventTypes)[number];

export const eventLabels: Record<EventType, string> = {
  chat: "Mensagem", gift: "Presente", follow: "Seguidor", like: "Curtidas", share: "Compartilhamento",
};

export interface Activity {
  id: string;
  type: EventType;
  user: string;
  message: string;
  receivedAt: string;
  source: "tiktok" | "simulator";
}

export interface ConnectionStatus {
  state: "idle" | "connecting" | "live" | "offline" | "error";
  detail: string;
}

export interface Dashboard {
  status: ConnectionStatus;
  activity: Activity[];
  counts: { tiktok: number; simulator: number };
  activeSince: string | null;
}
