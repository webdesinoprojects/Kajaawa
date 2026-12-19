# Handoff: keep image URLs the same as the old site (SEO)

## Why

Google Images ranks each photo by its exact address, e.g.
`https://www.kajaawa.com/wp-content/uploads/2022/07/Krang-Suri-1-cvimg.jpg`.

Today the new site:
- 301-redirects old `/wp-content/uploads/…` addresses to `/media/…`, and only for the
  ~310 photos in `src/content/media-manifest.json` (see `wordpressTarget()` in
  `src/proxy.ts`). Every other old upload, and every resized copy such as
  `-300x200.jpg`, gives 404.
- Shows photos as `/_next/image/?url=%2Fmedia%2F…&w=828&q=70`, a new address with a
  query string.
- Sends admin uploads to Cloudinary (`res.cloudinary.com/<cloud>/…`), which is
  another domain (`src/server/media/cloudinary.ts`).

So the image ranking would restart. The goal: **every old image address keeps
working unchanged, pages use those same addresses, and new uploads get the same
kind of address on our own domain.** No domain is ever written into a URL: always
store root-relative paths (`/wp-content/uploads/…`). The same build then works on
tripnova.tech now and on kajaawa.com later.

## 1. Old photos (we do this on the server, no code needed)

- Copy the whole `wp-content/uploads/` folder from the current kajaawa.com host to
  the VPS at **`/var/www/kajaawa-uploads/`**, unchanged: same year/month folders,
  same file names, including WordPress's resized copies. This is a read-only copy;
  nothing changes on WordPress.
- nginx serves it directly. Add this inside the site's `server {}` block, above
  `location /`:

  ```nginx
  location /wp-content/uploads/ {
      alias /var/www/kajaawa-uploads/;
      access_log off;
      expires 30d;
      add_header Cache-Control "public, max-age=2592000, immutable";
      # Only images and documents; never run or list anything here.
      location ~* \.(php|phtml|phar|pl|py|cgi|sh)$ { deny all; }
      autoindex off;
      try_files $uri =404;
  }
  ```

- The folder is outside the app folder, so deploys never touch it.

## 2. Code changes (for you)

### 2a. Pages must use the old addresses

- Content that points to `/media/<section>/<name>` should point to the original
  `/wp-content/uploads/YYYY/MM/<name>` instead.
  - The original year/month isn't stored anywhere today. Rebuild it from
    **`dev/old-image-urls.txt`** (sent with this note): every image address of the
    old site, 1,580 lines, copied from the old site's uploads folder on 19 Dec 2026.
    No server access is needed: those addresses already work on the test site, e.g.
    https://tripnova.tech/wp-content/uploads/2022/07/Krang-Suri-1-cvimg.jpg.
    For each file in `public/media/**`, find the line with the same file name.
    Checked: of the 310 photos in `media-manifest.json`, 305 match exactly one line,
    4 match several lines (choose by hand: the same photo uploaded twice), and 1
    has none (`hero-mountains-poster.webp`, our own video poster, so keep it in
    `/media/`).
  - Write a one-off script: content path → old path. Rewrite the JSON content and
    the database rows (tours, experiences, destinations, pages, the `media` table's
    `url`). Report any names that aren't found or that match more than one file,
    and don't guess those.
- Render these photos with their real address in `src`, not `/_next/image?url=…`.
  For example, use `next/image` with a custom loader that returns the original file
  for the largest size and WordPress's resized copy (`name-768x512.jpg` and so on)
  for smaller widths, when that copy exists. Or use `unoptimized` with a `srcset`
  of the existing WordPress sizes.
  - Without this, Google still sees `/_next/image?url=…` addresses even if the
    files are at the old paths.
  - Keep `width`/`height`, `alt` and lazy-loading as they are now.
- Keep the 301 fallback in `wordpressTarget()` only for old addresses that aren't
  in the copied folder (there should be none). Don't redirect files that exist.
- After the switch, `public/media/` copies of old photos can be deleted. Keep any
  file there that isn't an old upload (for example `/media/video/`).

### 2b. New uploads from the admin go to our server, not Cloudinary

Replace `src/server/media/cloudinary.ts` with local storage:

- Save to `UPLOADS_DIR/YYYY/MM/<name>`. `UPLOADS_DIR` is an env var, on the
  server `/var/www/kajaawa-uploads`. Use the upload's year and month, as
  WordPress did.
- **Name:** the cleaned original name: lower case, letters/numbers/dashes, keep the
  extension. If it already exists in that folder, add `-1`, `-2` and so on.
  **Never overwrite a file**: once published, an address must keep showing the
  same photo.
- **Stored URL:** `/wp-content/uploads/YYYY/MM/<name>`. This goes in `media.url`
  and in content. `publicId` is no longer needed.
- **Sizes:** at upload, make the smaller copies the pages use, named like
  WordPress's (`<name>-<w>x<h>.<ext>`), for example with `sharp`. Keep the current
  rules: longest side at most 2560 px, HEIC turned into JPG. Strip EXIF/GPS data
  from the saved files.
- **Safety:**
  - Check the real file type from its bytes (the existing `photo-text`/type
    sniffing), not the name. Allow only jpg/png/webp (and HEIC → jpg).
  - Never use the uploaded name for the folder.
  - Resolve the final path and refuse anything outside `UPLOADS_DIR`.
  - Keep the size limit and the admin permission check.
- **Delete in the admin:** keep the current "is it used anywhere"
  (`media-usage.ts`) check. Since addresses must never break, prefer refusing to
  delete a used photo. A deleted file must also remove its resized copies.
- **Backups:** this folder is now the only copy of uploaded photos. It must be
  part of the server backup (we'll set that up on the VPS).
- `next.config.ts`: the Cloudinary `remotePatterns` and `CLOUDINARY_*` env vars are
  no longer needed once nothing points to Cloudinary. If any photos were already
  uploaded to Cloudinary, download them into the folder above and rewrite their
  URLs the same way, before removing it.

## 3. How we'll check it

On tripnova.tech, before the kajaawa.com switch:

- Take every image address from the old site (the old sitemaps' image entries plus
  the `<img>` addresses on all old pages). Each one must answer 200 with an image,
  and not redirect.
- On the new pages, every `<img>`/`srcset` address of an old photo starts with
  `/wp-content/uploads/` and has no `/_next/image`.
- Upload a photo in the admin: it appears at `/wp-content/uploads/2026/12/<name>`.
  It's still there after a redeploy. Uploading the same name again gives `-1`.
