/**
 * After a form fails its check: bring the first problem into view and put the cursor in it.
 * The error messages are drawn by React on its next render, so this waits for that (the
 * old "focus right after setErrors" found nothing, which is why the first press of Pay
 * seemed to do nothing and only the second one jumped to the fields).
 */
export function revealFirstError(form: HTMLElement | null) {
  if (!form) return;
  const find = () =>
    form.querySelector<HTMLElement>('[aria-invalid="true"]') ??
    form.querySelector<HTMLElement>('[id$="-err"], [data-field-error]')?.closest<HTMLElement>("p, div, fieldset, label") ??
    null;
  // Two frames: React commits the new errors in the first, the browser lays them out in the second.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const el = find();
      if (!el) return;
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      if (el.matches("input, textarea, select, button, [tabindex]")) el.focus({ preventScroll: true });
    }),
  );
}
