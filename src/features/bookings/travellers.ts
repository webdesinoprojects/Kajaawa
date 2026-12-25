/** Who a booking is for. */
export type BookedTravellers = { adults: number; children: number };

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "2 adults, 1 child": the same words in emails, My bookings and the admin. */
export const travellersLabel = (t: BookedTravellers) => [count(t.adults, "adult", "adults"), t.children ? count(t.children, "child", "children") : ""].filter(Boolean).join(", ");
