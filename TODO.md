# To do

## Photos: stop cutting them in cards (waiting for the client)

Added 14 Dec 2026. Built once, then reverted until the client decides.

**The problem.** Almost every photo on the site is wide (975 × 600, about 16:10).
Most card photo boxes are square (or 4:5, 3:4), so the site cuts off the left and
right of each photo to fill the box. Example: in a square tour card, a Nohkalikai
Falls photo loses the cliffs on both sides.

**Agreed approach (Fix 1), on hold.**
- Card and in-page photo boxes take the photos' own shape, 16:10, so most photos
  fit exactly with nothing cut. Cards get a little shorter.
- A photo of a different shape (tall, square, extra wide; about 26 of 309) is shown
  whole, and the leftover space is filled with a soft blurred copy of the same photo.
  Done with a `fit="whole"` option on `BlurImage` (src/ui/blur-image.tsx): same
  photo address, so it is downloaded once.
- Layouts that had to change: "Explore <destination> your way" tiles (equal 16:10
  tiles instead of the big/small mosaic), the desktop "related destinations"
  hover panels (a grid of 16:10 cards instead), the home intro photos (stacked).
- Left as they are (they fill their box behind text): the big top covers on
  destination, tour, cab, home and old-site pages, the blog header banner, and the
  tour page's round/arched photo collage.

**Places it touches (about 35 files):** tour, cab, attraction, experience, blog,
destination and package cards; photo galleries; home page photos; old-site page
cards; in-page photos in blog posts, cab pages and old-site pages.

**Separate issue, no code needed.** Covers look soft because the photos are only
975 px wide and the cover is about 1,840 px wide on a desktop. Fix: upload bigger
originals (2,000 px wide or more) through the admin.

**Decide with the client.**
1. Go ahead with Fix 1, or keep the cropping?
2. Is the blurred fill OK for odd-shaped photos?
3. Are the layout changes above OK?
