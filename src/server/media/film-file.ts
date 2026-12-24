/**
 * Tells what kind of film a file is from its bytes (not its name), and whether browsers can
 * play it. Taken: MP4 with H.264, VP9 or AV1 picture, and WebM. Refused with a reason: iPhone
 * .mov files and HEVC ("High Efficiency") films, which many browsers can't show.
 */
export type FilmKind = "mp4" | "webm";
export type FilmCheck = { ok: true; kind: FilmKind } | { ok: false; message: string };

const HOW = "Save it as an MP4 (H.264) and try again.";
const refused = (message: string): FilmCheck => ({ ok: false, message });

/** An MP4's `moov` box (the film's index: which codecs it uses), wherever it is in the file; null if there is none. */
function moovOf(b: Buffer): Buffer | null {
  let at = 0;
  while (at + 8 <= b.length) {
    let size = b.readUInt32BE(at);
    if (size === 1 && at + 16 <= b.length) size = Number(b.readBigUInt64BE(at + 8));
    if (size === 0) size = b.length - at;
    if (size < 8 || at + size > b.length) return null; // cut off or damaged
    if (b.toString("latin1", at + 4, at + 8) === "moov") return b.subarray(at, at + size);
    at += size;
  }
  return null;
}

export function checkFilm(b: Buffer): FilmCheck {
  if (b.length >= 4 && b.readUInt32BE(0) === 0x1a45dfa3) {
    return b.subarray(0, 128).includes("webm") ? { ok: true, kind: "webm" } : refused(`This is an MKV film, which browsers can't play. ${HOW}`);
  }
  if (b.length < 12 || b.toString("latin1", 4, 8) !== "ftyp") return refused("Not a film this site takes. Use an MP4 or WebM file.");
  if (b.toString("latin1", 8, 12) === "qt  ") return refused(`This is a .mov film (iPhone or Mac), which many browsers can't play. ${HOW}`);
  const moov = moovOf(b);
  if (!moov) return refused("This film couldn't be read. It may be damaged; try another file.");
  if (["avc1", "avc3", "vp09", "av01"].some((codec) => moov.includes(codec))) return { ok: true, kind: "mp4" };
  if (["hvc1", "hev1"].some((codec) => moov.includes(codec))) return refused(`This film is saved in HEVC (High Efficiency), which many browsers can't play. ${HOW}`);
  return refused(`Browsers can't play this kind of MP4. ${HOW}`);
}
