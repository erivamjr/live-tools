-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "livesession" (
    "id" TEXT NOT NULL,
    "roomid" TEXT NOT NULL,
    "account" TEXT NOT NULL,
    "startedat" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedat" TIMESTAMP(3),

    CONSTRAINT "livesession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "liveevent" (
    "id" TEXT NOT NULL,
    "sessionid" TEXT NOT NULL,
    "platformid" TEXT,
    "type" TEXT NOT NULL,
    "user" TEXT NOT NULL,
    "userid" TEXT,
    "message" TEXT NOT NULL,
    "quantity" INTEGER,
    "diamonds" INTEGER,
    "receivedat" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "liveevent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "manualgift" (
    "id" TEXT NOT NULL,
    "user" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "diamonds" INTEGER,
    "occurredon" TEXT NOT NULL,

    CONSTRAINT "manualgift_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "liveevent_sessionid_receivedat_idx" ON "liveevent"("sessionid", "receivedat");

-- CreateIndex
CREATE UNIQUE INDEX "liveevent_sessionid_platformid_type_key" ON "liveevent"("sessionid", "platformid", "type");

-- CreateIndex
CREATE INDEX "manualgift_occurredon_id_idx" ON "manualgift"("occurredon", "id");

-- AddForeignKey
ALTER TABLE "liveevent" ADD CONSTRAINT "liveevent_sessionid_fkey" FOREIGN KEY ("sessionid") REFERENCES "livesession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
