/**
 * Staff management forms, shared by the browser (instant feedback) and the API
 * (the real gate). Uses `zod/mini` because it ships to the browser.
 *
 * Roles and permissions are only checked for shape here: the real lists live in
 * src/server/auth/permissions.ts (server only), and the staff service rejects
 * anything not on them.
 */
import * as z from "zod/mini";

export const STAFF_LIMITS = { name: 80, email: 254, permissions: 40 } as const;

const name = z
  .string()
  .check(z.trim(), z.minLength(1, "Enter a name."), z.maxLength(STAFF_LIMITS.name, `Keep the name under ${STAFF_LIMITS.name} characters.`));

const email = z.pipe(
  z.string().check(z.trim(), z.toLowerCase(), z.maxLength(STAFF_LIMITS.email, "Enter a valid email address.")),
  z.email("Enter a valid email address."),
);

const role = z.enum(["admin", "staff"], "Choose a role.");

/** e.g. ["enquiries:view", "cab_enquiries:edit"]. The service checks each one is real. */
const permissions = z
  .array(z.string().check(z.regex(/^[a-z_]+:(view|edit_own|edit)$/, "Unknown permission.")))
  .check(z.maxLength(STAFF_LIMITS.permissions, "Too many permissions."));

export const createStaffSchema = z.object({
  name,
  email,
  role,
  /** Ignored for admins, who can do everything. */
  permissions: z._default(permissions, []),
});

/** Change any of these; at least one. Email can't be changed (it's the login). */
export const updateStaffSchema = z
  .object({
    name: z.optional(name),
    role: z.optional(role),
    permissions: z.optional(permissions),
    active: z.optional(z.boolean("Must be true or false.")),
  })
  .check(z.refine((v) => Object.values(v).some((x) => x !== undefined), "Nothing to change."));

export type CreateStaffInput = z.input<typeof createStaffSchema>;
export type UpdateStaffInput = z.input<typeof updateStaffSchema>;
export type StaffField = "name" | "email" | "role" | "permissions" | "active";

/** Maps validation issues to one message per field (the first one wins). Form-level issues go under "form". */
export function staffFieldErrors(error: z.core.$ZodError): Partial<Record<StaffField | "form", string>> {
  const out: Partial<Record<StaffField | "form", string>> = {};
  for (const issue of error.issues) {
    const key = (issue.path[0] as StaffField | undefined) ?? "form";
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}
