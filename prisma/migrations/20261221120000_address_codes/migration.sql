-- New page addresses carry a counting code (21 Dec 2026): "delhi-d101", "old-delhi-food-walk-t101",
-- "red-fort-a101", "5-days-delhi-tp101", and later photos "red-fort-i101". One row per kind holds
-- the last number given out; it only goes up, so a number is never reused. Only adds a table:
-- the live site's older code keeps working.
-- CreateTable
CREATE TABLE "address_codes" (
    "kind" VARCHAR(20) NOT NULL,
    "last" INTEGER NOT NULL,

    CONSTRAINT "address_codes_pkey" PRIMARY KEY ("kind")
);

-- The first new page of each kind gets 101.
INSERT INTO "address_codes" ("kind", "last") VALUES
    ('destination', 100),
    ('tour', 100),
    ('attraction', 100),
    ('taxiPackage', 100),
    ('image', 100);
