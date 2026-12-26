/** Admin → Cab inventory's heading (stock by city and date, 21 Dec 2026). */
export function InventoryHeading() {
  return (
    <div className="mb-6">
      <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Cab inventory</h1>
      <p className="mt-2 max-w-3xl text-moss">
        Pick or add a city, then fill in its cabs and extra charges. Every trip that starts anywhere in the city uses its cabs and its extra charges. With at least 1 cab free the website shows Book now; at 0 it shows Send query, by itself.
      </p>
    </div>
  );
}
