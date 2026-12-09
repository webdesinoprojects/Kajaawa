/**
 * Tells what kind of photo a file is from its first bytes (not its name or the type the
 * browser claims), and reads a photo's width and height from its header. No packages,
 * no server-only imports: the upload API and the import script both use it.
 *
 * Kinds allowed in the gallery (decision 10.30): JPG, PNG, WebP, and iPhone HEIC (turned
 * into JPG on upload). GIF, SVG and anything else are refused.
 */

export type PhotoKind = "jpg" | "png" | "webp" | "heic";

const ascii = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.subarray(from, to));

const HEIC_BRANDS = new Set(["heic", "heix", "hevc", "hevx", "heim", "heis"]);

/** The photo kind, or null when the file is not one the gallery takes. Needs the first 64 bytes or more. */
export function photoKindOf(b: Uint8Array): PhotoKind | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return "png";
  if (b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP") return "webp";
  if (b.length >= 12 && ascii(b, 4, 8) === "ftyp") {
    // An ISO "ftyp" box: the main brand, then the compatible brands, 4 letters each.
    const size = Math.min(b.length, (b[0]! << 24) | (b[1]! << 16) | (b[2]! << 8) | b[3]!);
    const brands = [ascii(b, 8, 12)];
    for (let i = 16; i + 4 <= size; i += 4) brands.push(ascii(b, i, i + 4));
    if (brands.some((brand) => HEIC_BRANDS.has(brand))) return "heic";
  }
  return null;
}

/** Width and height from a JPG, PNG or WebP header, or null if it can't be read. */
export function photoSize(b: Uint8Array): { width: number; height: number } | null {
  const kind = photoKindOf(b);
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  try {
    if (kind === "png") return { width: view.getUint32(16), height: view.getUint32(20) };
    if (kind === "webp") {
      const chunk = ascii(b, 12, 16);
      if (chunk === "VP8X") return { width: 1 + (b[24]! | (b[25]! << 8) | (b[26]! << 16)), height: 1 + (b[27]! | (b[28]! << 8) | (b[29]! << 16)) };
      if (chunk === "VP8 ") return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
      if (chunk === "VP8L") {
        const bits = view.getUint32(21, true);
        return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff) };
      }
      return null;
    }
    if (kind === "jpg") {
      // Walk the markers to the first "start of frame" (SOF0–SOF15, not DHT/JPG/DAC).
      let i = 2;
      while (i + 9 < b.length) {
        if (b[i] !== 0xff) return null;
        const marker = b[i + 1]!;
        if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01 || marker === 0xff) {
          i += marker === 0xff ? 1 : 2;
          continue;
        }
        const length = view.getUint16(i + 2);
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
          return { width: view.getUint16(i + 7), height: view.getUint16(i + 5) };
        }
        i += 2 + length;
      }
    }
  } catch {
    return null;
  }
  return null;
}
