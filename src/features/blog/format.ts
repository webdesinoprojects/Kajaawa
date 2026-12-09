/** "2026-10-07" → "7 Oct 2026". The date is a day, not a moment, so no time zone applies. */
export const formatBlogDate = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
