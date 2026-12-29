-- Tour inventory (client request, 29 Dec 2026): what a tour can run out of (tents, rooms, boats).
-- The items themselves are in the tour's content; here are their dates and what bookings hold.
CREATE TABLE "tour_stock_days" (
    "id" UUID NOT NULL,
    "tour_id" UUID NOT NULL,
    "item_id" VARCHAR(60) NOT NULL,
    "date" VARCHAR(10) NOT NULL,
    "count" INTEGER,
    "offline" INTEGER NOT NULL DEFAULT 0,
    "updated_by_id" UUID,
    "updated_by_name" VARCHAR(80),
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tour_stock_days_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "tour_holds" (
    "id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "tour_id" UUID NOT NULL,
    "item_id" VARCHAR(60) NOT NULL,
    "date" VARCHAR(10) NOT NULL,
    "qty" INTEGER NOT NULL,

    CONSTRAINT "tour_holds_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "tour_stock_days_tour_id_item_id_date_key" ON "tour_stock_days"("tour_id", "item_id", "date");
CREATE INDEX "tour_holds_tour_id_item_id_date_idx" ON "tour_holds"("tour_id", "item_id", "date");
CREATE UNIQUE INDEX "tour_holds_booking_id_date_key" ON "tour_holds"("booking_id", "date");
ALTER TABLE "tour_stock_days" ADD CONSTRAINT "tour_stock_days_tour_id_fkey" FOREIGN KEY ("tour_id") REFERENCES "tours"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tour_holds" ADD CONSTRAINT "tour_holds_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tour_holds" ADD CONSTRAINT "tour_holds_tour_id_fkey" FOREIGN KEY ("tour_id") REFERENCES "tours"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
