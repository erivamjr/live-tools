CREATE TABLE "ManualGift" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "user" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "diamonds" INTEGER,
    "occurredOn" TEXT NOT NULL
);
CREATE INDEX "ManualGift_occurredOn_id_idx" ON "ManualGift"("occurredOn", "id");
