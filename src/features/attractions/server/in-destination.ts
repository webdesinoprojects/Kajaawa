import "server-only";

/** Attractions listed in a destination: it is their main one, or another they tick (several since 1 Jan 2027). For a `where`. */
export const inDestination = (slug: string) => ({ OR: [{ destinationSlug: slug }, { content: { path: ["destinations"], array_contains: [slug] } }] });
