/**
 * Does the server understand photo.jpg?w=768&h=473 (dev/nginx-photo-sizes/README.md)? It only
 * reads public photos. Every line must say OK before the website starts using those addresses:
 *
 *   node scripts/check-photo-sizes.mjs
 */
const SITES = process.argv.length > 2 ? process.argv.slice(2) : ["https://www.kajaawa.com", "https://tripnova.tech"];
/** [full photo, width, height, its stored copy]: each folder and file type, and a "-scaled" one. */
const PHOTOS = [
  ["/wp-content/uploads/2021/12/dawki-shnongpdeng-camping-5.jpg", 300, 185, "/wp-content/uploads/2021/12/dawki-shnongpdeng-camping-5-300x185.jpg"],
  ["/wp-content/uploads/2021/12/dawki-shnongpdeng-camping-5.jpg", 768, 473, "/wp-content/uploads/2021/12/dawki-shnongpdeng-camping-5-768x473.jpg"],
  ["/wp-content/uploads/2026/02/Laitlum-Canyons-1-kaga.jpeg", 300, 185, "/wp-content/uploads/2026/02/Laitlum-Canyons-1-kaga-300x185.jpeg"],
  ["/wp-content/uploads/2021/04/Shillong-Taxi-Service.png", 300, 169, "/wp-content/uploads/2021/04/Shillong-Taxi-Service-300x169.png"],
  ["/wp-content/uploads/2026/01/Taxi-route-kaga-scaled.jpg", 300, 300, "/wp-content/uploads/2026/01/Taxi-route-kaga-300x300.jpg"],
  ["/images/raw-i104.webp", 300, 200, "/images/raw-i104-300x200.webp"],
];

async function ask(url) {
  const res = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(20_000) });
  return { status: res.status, bytes: Number(res.headers.get("content-length")), type: res.headers.get("content-type") ?? "" };
}
const kb = (r) => (r.status === 200 ? `${(r.bytes / 1024).toFixed(1)} KB` : `error ${r.status}`);

let failed = 0;
const line = (ok, text) => {
  if (!ok) failed++;
  return `  ${ok ? "OK  " : "FAIL"} ${text}`;
};

for (const site of SITES) {
  const lines = await Promise.all(
    PHOTOS.map(async ([photo, w, h, copy]) => {
      const name = `${photo.split("/").pop()}?w=${w}&h=${h}`;
      try {
        const [full, old, asked, odd] = await Promise.all([photo, copy, `${photo}?w=${w}&h=${h}`, `${photo}?w=${w}&h=${h + 1}`].map((p) => ask(site + p)));
        const good = [full, old, asked, odd].every((r) => r.status === 200 && r.type.startsWith("image/"));
        return [
          line(good && asked.bytes === old.bytes && old.bytes !== full.bytes, `${name}: got ${kb(asked)} (small copy ${kb(old)}, full photo ${kb(full)})`),
          line(odd.status === 200 && odd.bytes === full.bytes, `  a size that isn't stored gives the full photo: ${kb(odd)}`),
        ].join("\n");
      } catch (e) {
        return line(false, `${name}: ${e.message}`);
      }
    }),
  );
  console.log(`\n${site}\n${lines.join("\n")}`);
}
console.log(failed ? `\nNOT READY: ${failed} failed. Don't deploy the website code for the new photo addresses yet.` : "\nREADY: the server understands the new photo addresses on every site checked.");
process.exitCode = failed ? 1 : 0;
