import "server-only";

/**
 * How far each city's cabs are filled (cabs are filled by dates only, client decision 26 Dec 2026).
 * After its last filled date a cab has none, so the website shows Send query for it: staff are
 * warned before that on Cab inventory, the Dashboard and the sidebar.
 */
import type { SessionUser } from "@/features/auth/server/auth.service";
import { hasPermission } from "@/server/auth/permissions";
import { getDb } from "@/server/db/prisma";
import { businessToday, shiftIsoDate } from "@/ui/business-date";
import { WARN_EXTRA_DAYS, WARN_MAX_WINDOW, type RunningOut } from "../cab-inventory.types";
import { getCabFares } from "./cab-fares.service";

type Run = { cityId: string; vehicleId: string; last: string; count: number };

/**
 * For every cab of every city, the last date before its first date with no number, counting from
 * today; when today itself has none, the last date it had, or the end of its first dates to come.
 * `count` is the number on that date. Cabs never filled are left out.
 */
export async function filledUntil(today = businessToday()): Promise<Run[]> {
  return getDb().$queryRaw<Run[]>`
    select distinct on (a.city_id, a.vehicle_id) a.city_id as "cityId", a.vehicle_id as "vehicleId", a.date as "last", a.count
    from cab_city_stock_changes a
    left join cab_city_stock_changes t on t.city_id = a.city_id and t.vehicle_id = a.vehicle_id and t.date = ${today}
    where (t.id is null or a.date >= ${today})
      and not exists (
        select 1 from cab_city_stock_changes n
        where n.city_id = a.city_id and n.vehicle_id = a.vehicle_id and n.date = to_char(a.date::date + 1, 'YYYY-MM-DD')
      )
    order by a.city_id, a.vehicle_id, a.date < ${today} desc, case when a.date < ${today} then a.date end desc, a.date asc`;
}

/**
 * The cabs that need new dates: customers can already pick (or soon will) a day past their last one.
 * A cab whose last number is 0 was set to none on purpose, so it isn't listed. Null without access.
 */
export async function cabsRunningOut(user: SessionUser): Promise<RunningOut | null> {
  if (!hasPermission(user, "cab_inventory:view")) return null;
  const today = businessToday();
  const db = getDb();
  const [runs, cities, vehicles, { settings }] = await Promise.all([
    filledUntil(today),
    db.cabStockCity.findMany({ select: { id: true, name: true } }),
    db.cabVehicle.findMany({ where: { active: true }, select: { id: true, name: true } }),
    getCabFares(),
  ]);
  const limit = shiftIsoDate(today, { days: Math.min(settings.maxAdvanceDays, WARN_MAX_WINDOW) + WARN_EXTRA_DAYS });
  const cityName = new Map(cities.map((c) => [c.id, c.name]));
  const cabName = new Map(vehicles.map((v) => [v.id, v.name]));
  const cabs = runs
    .filter((r) => r.count > 0 && r.last < limit && cabName.has(r.vehicleId) && cityName.has(r.cityId))
    .map((r) => ({ cityId: r.cityId, city: cityName.get(r.cityId)!, cab: cabName.get(r.vehicleId)!, last: r.last, ended: r.last < today }))
    .sort((a, b) => a.last.localeCompare(b.last) || a.city.localeCompare(b.city) || a.cab.localeCompare(b.cab));
  return { cabs, daysAhead: settings.maxAdvanceDays };
}
