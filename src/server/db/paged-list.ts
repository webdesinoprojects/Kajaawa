import "server-only";
import { PAGE_SIZE, type ListQuery, type Paged } from "@/server/utils/list-query";

/**
 * One page of an admin list (enquiries, cab enquiries, experiences, audit) from
 * PostgreSQL.
 *
 * The service builds its own Prisma `where` (status tab + `containsAny()` search)
 * and passes two small queries, so each list stays fully typed by Prisma:
 *
 *   pagedList({
 *     query, statuses: ENQUIRY_STATUS_LIST,
 *     page: ({ skip, take }) => Promise.all([db.enquiry.findMany({ where, orderBy, skip, take }), db.enquiry.count({ where })]),
 *     countByStatus, // declared before the call (Prisma's groupBy types can't be inferred here):
 *                    // const countByStatus = () => db.enquiry.groupBy({ by: ["status"], _count: { _all: true } });
 *     toItem,
 *   });
 *
 * Callers check permissions first; this only reads.
 */
export async function pagedList<Row, Item, S extends string>({
  query,
  statuses,
  page,
  countByStatus,
  toItem,
}: {
  query: ListQuery<S>;
  statuses: readonly S[];
  /** This page's rows and how many rows match in all (search and tab applied). */
  page: (window: { skip: number; take: number }) => Promise<[Row[], number]>;
  /** How many rows have each status, ignoring the search (for the tab counts). */
  countByStatus: () => Promise<{ status: string; _count: { _all: number } }[]>;
  toItem: (row: Row) => Item;
}): Promise<Paged<Item>> {
  const [[rows, total], grouped] = await Promise.all([page({ skip: (query.page - 1) * PAGE_SIZE, take: PAGE_SIZE }), countByStatus()]);

  const counts: Record<string, number> = { all: 0 };
  for (const s of statuses) counts[s] = 0;
  for (const g of grouped) {
    counts[g.status] = g._count._all;
    counts.all += g._count._all;
  }

  return {
    items: rows.map(toItem),
    total,
    page: query.page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    counts,
  };
}

type Contains = { contains: string; mode: "insensitive" };

/**
 * The search box: rows where any of `fields` contains `q`, ignoring case
 * (PostgreSQL ILIKE). Spread it into a Prisma `where`. Empty `q` → no filter.
 *
 * Prisma does not escape LIKE's wildcards, so a typed "%" would match every row
 * and "_" any one character. They are escaped here, so the text is matched as typed.
 */
export function containsAny<F extends string>(q: string, fields: readonly F[]): { OR?: Partial<Record<F, Contains>>[] } {
  if (!q) return {};
  const text = escapeLike(q);
  return { OR: fields.map((field) => ({ [field]: { contains: text, mode: "insensitive" } }) as Partial<Record<F, Contains>>) };
}

/** `\`, `%` and `_` made literal for LIKE / ILIKE (PostgreSQL's default escape character is `\`). */
function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, "\\$&");
}
