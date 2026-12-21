/** Admin → Cab inventory's heading (stock by city and date, 21 Dec 2026). */
export function InventoryHeading() {
  return (
    <div className="mb-6">
      <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">Cab inventory</h1>
      <p className="mt-2 max-w-3xl text-moss">
        How many cabs each city has. Every trip that starts at one of a city&apos;s pickup points uses its cabs: a one-way trip on its pickup day, a round trip or taxi package on every day. Set a normal number for each cab, and change any date or range of dates that differs. At 0 free the website shows Sold out.
      </p>
    </div>
  );
}
