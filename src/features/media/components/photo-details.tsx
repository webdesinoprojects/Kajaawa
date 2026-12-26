"use client";

/**
 * The step before an upload: each chosen photo with a preview, its description (alt
 * text, required) and its title (optional). Used by the Gallery's upload box (several
 * photos) and by the Upload button of the editors' photo fields (one photo, or many for a photo list). Nothing is
 * sent until every photo has a description; the server checks again.
 */
import { useState } from "react";
import { inputClass, labelClass, primaryButton, secondaryButton } from "@/features/admin-shell/components/ui";
import { issueFields } from "@/features/experiences/experiences-admin.schema";
import { ALT_HINT, ALT_MAX, FILE_NAME_HINT, photoTextSchema, TITLE_HINT, TITLE_MAX, type PhotoText } from "../media-admin.schema";

export type DescribedPhoto = { file: File; text: PhotoText };

type Row = { file: File; alt: string; title: string };

export function PhotoDetails({ files, onSubmit, onCancel }: { files: File[]; onSubmit: (photos: DescribedPhoto[]) => void; onCancel: () => void }) {
  const [rows, setRows] = useState<Row[]>(() => files.map((file) => ({ file, alt: "", title: "" })));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const many = rows.length > 1;

  function submit() {
    const found: Record<string, string> = {};
    const photos: DescribedPhoto[] = [];
    rows.forEach((row, i) => {
      const parsed = photoTextSchema.safeParse({ alt: row.alt, title: row.title });
      if (parsed.success) photos.push({ file: row.file, text: parsed.data });
      else for (const [field, message] of Object.entries(issueFields(parsed.error))) found[`${i}.${field}`] = message;
    });
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(`pd-${Object.keys(found)[0]!.replace(".", "-")}`)?.focus();
      return;
    }
    onSubmit(photos);
  }

  const set = (i: number, field: "alt" | "title", value: string) => {
    setRows((current) => current.map((r, j) => (j === i ? { ...r, [field]: value } : r)));
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([k]) => k !== `${i}.${field}`)));
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="font-display text-[1.05rem] font-semibold">{many ? `Describe ${rows.length} photos` : "Describe the photo"}</p>
        <p className="mt-1 text-[0.86rem] text-moss">
          Search engines and screen readers read the description instead of seeing the photo. {FILE_NAME_HINT}
        </p>
      </div>
      <ul className="flex flex-col gap-4">
        {rows.map((row, i) => (
          <li key={`${row.file.name}-${i}`} className="grid gap-4 rounded-xl border border-ink/10 p-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
            <Preview file={row.file} />
            <div className="flex min-w-0 flex-col gap-3">
              <p className="truncate text-[0.82rem] text-moss">{row.file.name}</p>
              <Field id={`pd-${i}-alt`} label="Description (alt text)" hint={ALT_HINT} error={errors[`${i}.alt`]} value={row.alt} max={ALT_MAX} onChange={(v) => set(i, "alt", v)} required />
              <Field id={`pd-${i}-title`} label="Title" hint={TITLE_HINT} error={errors[`${i}.title`]} value={row.title} max={TITLE_MAX} onChange={(v) => set(i, "title", v)} />
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={submit} className={primaryButton}>
          {many ? `Upload ${rows.length} photos` : "Upload photo"}
        </button>
        <button type="button" onClick={onCancel} className={secondaryButton}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function Field(props: { id: string; label: string; hint: string; error?: string; value: string; max: number; onChange: (value: string) => void; required?: boolean }) {
  const { id, label, hint, error, value, max, onChange, required } = props;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={labelClass}>
        {label}
        {required ? <span className="text-alert"> *</span> : <span className="font-normal text-moss"> (optional)</span>}
      </label>
      <input
        id={id}
        value={value}
        maxLength={max}
        required={required}
        // The editors' photo fields sit inside the editor's own form: Enter must not save the page.
        onKeyDown={(e) => {
          if (e.key === "Enter") e.preventDefault();
        }}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={`${id}-note`}
        className={inputClass(Boolean(error))}
      />
      <p id={`${id}-note`} className={`text-[0.8rem] ${error ? "text-alert" : "text-moss"}`}>
        {error ?? hint} {value.length > max * 0.8 ? `(${value.length}/${max})` : ""}
      </p>
    </div>
  );
}

/** A small preview of the chosen file. iPhone HEIC photos can't be shown by most browsers: their name stands in. */
function Preview({ file }: { file: File }) {
  // A local address for the file, made once; given back to the browser once the preview has loaded (it stays on screen).
  const [url] = useState(() => URL.createObjectURL(file));
  const [broken, setBroken] = useState(false);
  return (
    <div className="grid aspect-[4/3] w-full place-items-center overflow-clip rounded-lg bg-fog text-center text-[0.75rem] text-moss sm:w-32">
      {!broken ? (
        // A local preview (blob: address): next/image can't resize it.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          // Up to 100 at once: only the ones on screen are read.
          loading="lazy"
          decoding="async"
          onLoad={() => URL.revokeObjectURL(url)}
          onError={() => {
            URL.revokeObjectURL(url);
            setBroken(true);
          }}
          className="size-full object-cover"
        />
      ) : (
        <span className="px-2">No preview</span>
      )}
    </div>
  );
}
