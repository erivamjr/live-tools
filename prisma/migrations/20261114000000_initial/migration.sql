CREATE TABLE "LiveSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "roomId" TEXT NOT NULL,
    "account" TEXT NOT NULL,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" DATETIME
);

CREATE TABLE "LiveEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sessionId" TEXT NOT NULL,
    "platformId" TEXT,
    "type" TEXT NOT NULL,
    "user" TEXT NOT NULL,
    "userId" TEXT,
    "message" TEXT NOT NULL,
    "quantity" INTEGER,
    "diamonds" INTEGER,
    "receivedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LiveEvent_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "LiveSession" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "LiveEvent_sessionId_platformId_type_key" ON "LiveEvent"("sessionId", "platformId", "type");
CREATE INDEX "LiveEvent_sessionId_receivedAt_idx" ON "LiveEvent"("sessionId", "receivedAt");
