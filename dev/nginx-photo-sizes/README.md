# Photo addresses with ?w=…&h=… : the server rule

`photo.jpg?w=768&h=473` sends the stored copy `photo-768x473.jpg`. A size that isn't stored gets the
full photo. The old `-768x473` addresses keep working. Nothing on the website uses the new addresses
yet, so adding this changes nothing for visitors.

**Add and test this before deploying the website code that uses it.** Run steps 1 to 5 on the server.

## 1. Add the two files

```bash
sudo tee /etc/nginx/conf.d/kajaawa-photo-sizes.conf > /dev/null <<'EOF'
# /etc/nginx/conf.d/kajaawa-photo-sizes.conf  (shared by kajaawa.com and tripnova.tech)
# photo.jpg?w=768&h=473 sends the stored copy photo-768x473.jpg. Steps: dev/nginx-photo-sizes/README.md

# The stored copy's address; empty for every other request.
map "$uri?$args" $kj_photo_copy {
    default "";
    "~*^(?<kj_name>/(?:wp-content/uploads|images)/[^?]+?)(?:-scaled)?(?<kj_ext>\.(?:jpe?g|png|webp))\?w=(?<kj_w>[0-9]{2,4})&h=(?<kj_h>[0-9]{2,4})$" "$kj_name-${kj_w}x$kj_h$kj_ext";
}

# The same copy's place on the disk.
map $kj_photo_copy $kj_photo_file {
    default "/nonexistent";
    "~^/wp-content/uploads/(?<kj_old>.+)$" "/var/www/kajaawa-static/wp-content/uploads/$kj_old";
    "~^/images/(?<kj_new>.+)$" "/var/www/kajaawa-images/$kj_new";
}
EOF
```

```bash
sudo tee /etc/nginx/snippets/kajaawa-photo-sizes.conf > /dev/null <<'EOF'
# /etc/nginx/snippets/kajaawa-photo-sizes.conf  (included inside each site's server { } block)
# Only when that copy exists; any other size gets the full photo.
if (-f $kj_photo_file) {
    rewrite ^ $kj_photo_copy? last;
}
EOF
```

## 2. Check the folders

The server's own files (seen 2 Jan 2027): old photos in `/var/www/kajaawa-static/wp-content/uploads/`
(snippets `kajaawa-uploads-public.conf` for kajaawa.com, `kajaawa-uploads.conf` for tripnova.tech), new
ones in `/var/www/kajaawa-images/` (snippet `kajaawa-images.conf`, included by both sites).

## 3. Back up, then add one line

```bash
sudo cp -aL /etc/nginx /root/nginx-backup-$(date +%F-%H%M)
```

Both sites include `kajaawa-images.conf`, so one line at its top covers both:

```bash
sudo sed -i '1i include /etc/nginx/snippets/kajaawa-photo-sizes.conf;' /etc/nginx/snippets/kajaawa-images.conf
```

## 4. Check the settings

```bash
sudo nginx -t
```

It must say `syntax is ok` and `test is successful`. If not, don't reload: the live site keeps
running on the old settings.

## 5. Reload

```bash
sudo systemctl reload nginx
```

## 6. Test, on the laptop in the project folder

```powershell
node scripts/check-photo-sizes.mjs
```

It must end with **READY**. Don't test the new addresses in a browser before this: it would keep the
full photo under the new address for up to 30 days.

## To undo

Remove the `include` line from `/etc/nginx/snippets/kajaawa-images.conf`, then run steps 4 and 5 again. Once the website uses the new
addresses, put the previous version of the website back first, or pages load full-size photos.
