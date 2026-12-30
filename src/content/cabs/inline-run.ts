import { z } from "zod";

/** Links inside cab text: our own pages, web pages, phone and email. Nothing else (no `javascript:`). */
export const link = z
  .string()
  .min(1)
  .max(2000)
  .refine((href) => /^(?:\/|#|https?:\/\/|mailto:|tel:)/i.test(href), "Start the link with /, https://, mailto: or tel:.");

/** A piece of text in a paragraph, list item or FAQ answer, optionally bold or a link. */
export const inlineRun = z.object({ text: z.string().max(5000), bold: z.boolean().optional(), href: link.optional() });
