import type { EventType } from "./live";

export type HistorySession = {
  id: string;
  startedAt: string;
  endedAt: string | null;
  active: boolean;
  eventCount: number;
};

export type HistoryEvent = {
  id: string;
  type: EventType;
  user: string;
  message: string;
  receivedAt: string;
};

export type HistoryPage<T> = { items: T[]; hasMore: boolean };
