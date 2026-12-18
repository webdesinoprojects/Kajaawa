/**
 * Shared admin helpers that grew up with experiences: the publish statuses (also hotels' and
 * attractions') and `issueFields`, the plain-words field errors every editor uses. Experiences
 * themselves are edited in Admin → Tours since 18 Dec 2026. Safe for the browser.
 */
import { z } from "zod";

export const EXPERIENCE_STATUS_LIST = ["published", "draft"] as const;
export type AdminExperienceStatus = (typeof EXPERIENCE_STATUS_LIST)[number];

export const EXPERIENCE_STATUS_LABELS: Record<AdminExperienceStatus, string> = { published: "Published", draft: "Draft" };

/** zod issues → { "a.b.0.c": "message" }, first message per path, at most 50, in plain words. */
export function issueFields(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.map(String).join(".") || "_";
    if (!(key in fields)) fields[key] = plainMessage(issue);
    if (Object.keys(fields).length >= 50) break;
  }
  return fields;
}

/** zod's built-in messages ("Too small: expected string to have >=1 characters") → words an editor understands. Our own messages are kept. */
function plainMessage(issue: z.core.$ZodIssue): string {
  const last = issue.path[issue.path.length - 1];
  switch (issue.code) {
    case "too_small":
      if (issue.origin === "string") return Number(issue.minimum) <= 1 ? "Required." : `At least ${issue.minimum} characters.`;
      if (issue.origin === "array") return Number(issue.minimum) <= 1 ? "Add at least one." : `Add at least ${issue.minimum}.`;
      return `Must be ${issue.inclusive ? "at least" : "more than"} ${issue.minimum}.`;
    case "too_big":
      if (issue.origin === "string") return `At most ${issue.maximum} characters.`;
      if (issue.origin === "array") return `At most ${issue.maximum}.`;
      return `Must be ${issue.inclusive ? "at most" : "less than"} ${issue.maximum}.`;
    case "invalid_type":
      if (issue.expected === "number") return "Enter a number.";
      if (issue.expected === "string") return "Required.";
      return "Missing or the wrong kind of value.";
    case "invalid_value":
      return "Choose one of the options.";
    case "invalid_format":
      if (last === "slug") return "Use small letters, numbers and dashes only.";
      if (last === "date") return "Use the format YYYY-MM-DD, e.g. 2026-12-31.";
      return "Not in the right format.";
    default:
      return issue.message;
  }
}
