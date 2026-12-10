# Customer accounts plan (email OTP + My bookings)

Status (10 Dec 2026): **Phase 1 done** (tables, OTP rules, login cookie, account API). **Phase 2 done** (the code
email, checked in the owner's inbox). **Phase 3 done** (login page, /account/, header button). **Phase 4 done** (the code
inside the four booking forms; bookings need a login). **Phase 5 done** (My bookings list). **Phase 6 done** (a
booking's page, Pay now, My details). **Phase 7 done** (the customer account on each admin booking). **All seven phases
are built.** Not deployed yet; launch needs the client's domain verified in Resend so codes reach customers.

Asked for by the client: customers can see their bookings, and log in by a one-time code. Built **before** step 6 of BOOKING_AND_PAYMENT.md (refunds), so "Cancel booking" and driver
details (step 6a) can live in the customer's booking page.

---

## 1. The flow (decided 10 Dec 2026)

- **No signup to visit.** Every page stays open to everyone (and to Google).
- **No login before choosing.** The customer picks a tour / cab / package / experience as today.
- **The code is asked inside the booking.** After typing their email in the booking form they click "Verify email",
  get a 6-digit code by **email**, type it, and only then see the Pay button. That one step proves the email is
  theirs, creates their account (or logs them in) and puts the booking in their profile.
- **Logged in already?** Name, email and phone are filled in; no code; straight to Pay.
- **"My bookings"** in the header opens a login page (email → code) and then the profile.
- **Email OTP first** (decided 10 Dec 2026). SMS OTP needs DLT registration in India; it can be added later the same way.

The customer login is separate from the admin login: its own tables and cookie, so a customer can never reach the admin.

---

## 2. Phases

### Part 1: email OTP login

| Phase | Work | Done when |
|---|---|---|
| **1. Database + OTP rules** (backend only) | Tables `customers`, `customer_sessions`, `email_otps`; `bookings.customerId`. Routes `POST /api/account/otp/send/`, `POST /api/account/otp/verify/`, `GET /api/account/me/`, `POST /api/account/logout/`. Code valid 10 min, used once, 5 wrong tries end it, resend after 60 s, at most ~5 codes an hour per email plus a limit per IP, stored hashed | Through the API: send a code; 5 wrong tries → blocked; right code → logged in; same code again → refused |
| **2. The OTP email** | "Your Kajaawa code: 482913", valid 10 minutes, "ignore it if it wasn't you". Sent **straight through Resend**, not the BullMQ queue (a login can't wait for the worker) | The code arrives in seconds (only to the Resend account owner until the client's domain is verified) |
| **3. Login page + header** | `/account/login/`: email → "Send code" → 6 boxes → logged in → profile. Header "My bookings" (shows the name when logged in), logout. Login state read in the browser, so the content pages stay static | Log in / out in the browser; the build still shows tour pages as static |
| **4. OTP inside the booking forms** | The cab Review sheet, taxi package, experience and tour forms get "Verify email" → code → Pay; logged-in customers skip it. `POST /api/bookings/` refuses a booking without a logged-in customer and saves it under that customer | Each of the 4 kinds booked once logged out (with a code) and once logged in (no code); a booking without login → refused |

### Part 2: the customer's profile

| Phase | Work | Done when |
|---|---|---|
| **5. My bookings list** | `/account/`: Upcoming / Past / Cancelled. Card: ref, what was booked, date, paid, balance, status. **Older bookings linked by email** on first login. Expired unpaid ones hidden | A customer sees all their bookings in the right tab and never anyone else's |
| **6. Booking detail + my details** | `/account/bookings/<ref>/`: trip lines, travellers, payment and Cashfree id, balance and how it's paid, office phone; "Pay now" for an unfinished payment still on hold. "My details": name and phone (the email is the login) | Someone else's ref → not found; edited details are filled in on the next booking |
| **7. Admin side** | Booking detail shows the customer account and links to their other bookings; optional Customers list (search by email or phone) | Staff can see all bookings of one customer |

Afterwards: step 6 (refunds) adds "Cancel booking" to the Phase 6 page; step 6a adds driver details there.

---

## 3. Decisions that come up (asked when we reach them)

| Phase | Question | Suggested |
|---|---|---|
| 1 | How long a customer login lasts | 30 days |
| 4 | May the booking email differ from the login email (booking for someone else)? | **Decided: no, the login email, locked** |
| 4 | Save a booking's name and phone to the account? | **Decided: no; the next form starts from the last booking's** |
| 5 | Show bookings made with an email before that email was ever verified? | **Decided: yes, matched by email** |
| 7 | A Customers list in the admin, or only the link on each booking? | **Decided: only the box on each booking** |

---

## 4. Edge cases

- **Wrong code many times / code guessing.** 5 wrong tries end the code; limits per email and per IP on sending.
- **Asking for codes for someone else's email (spamming their inbox).** Resend only after 60 s, ~5 an hour per email.
- **Code used twice, or an old code.** Each code works once and for 10 minutes; a new code ends the old one.
- **Email typed in capitals or with spaces.** Saved trimmed and in lower case (as bookings already are).
- **Logged out in another tab while booking.** The server refuses the booking; the form asks for the code again.
- **Leaked database.** Codes and session tokens are stored only as hashes.

---

## 5. Progress

**Phase 1 done (10 Dec 2026).** Decided: a customer login lasts **30 days**.

- **Database** (migration `20261210042434_customer_accounts`): `customers` (email unique, name and phone empty
  until they book, last login), `customer_sessions` (token hash, 30-day expiry, IP, browser), `email_otps` (email,
  code hash, expiry, wrong tries, used at), and `bookings.customer_id` (empty for older bookings; Phase 5 links them by
  email) with indexes on `customer_id` and `email`.
- **Code** (`src/features/account/server/account.service.ts`): `sendLoginCode`, `verifyLoginCode`, `getCustomer`,
  `logoutCustomer`. Rules in `src/config/account.ts` (`LOGIN_CODE`, `CUSTOMER_SESSION_DAYS`). The code is stored as
  SHA-256 of `otp:<email>:<expiry>:<code>` and compared in constant time; a newer code ends the older ones; the
  "1 a minute / 5 an hour per email" limits are counted in the database (survive a restart), plus in-memory limits per IP
  (20 codes an hour, 30 checks per 15 minutes); a code that couldn't be emailed is ended at once (503). Codes are deleted
  after a day; expired sessions on each login.
- **Cookie** (`src/server/auth/customer-session.ts`): `kajaawa_session`, HttpOnly, 30 days, `SameSite=lax` (not
  strict like the admin: the customer must stay logged in when Cashfree sends them back to `/booking/<ref>/`). POST
  routes refuse other websites (`assertSameOrigin`).
- **Routes:** `POST /api/account/otp/send/` `{ email }`, `POST /api/account/otp/verify/` `{ email, code }`,
  `GET /api/account/me/`, `POST /api/account/logout/`.
- **Email:** a first, simple code email (`src/server/email/templates/login-code.ts`), sent directly through Resend.
  Phase 2 finishes it.

Checked on a production build (24 checks): bad email → 422; another website → 403; a code sent to Resend's test address
and stored only as a hash; asking again at once → 429; wrong codes say "4 tries left" … "1 try left", the 5th ends the
code; a right code typed with a space logs in and makes the account; cookie HttpOnly, lax, 30 days; `me` shows the
customer; the same code again → refused; a second login keeps one account and ends the browser's old session; an expired
code → refused; a 6th code in an hour → 429; logout clears the cookie and deletes the session row. Test rows deleted.
Note: a running `npm run dev` started before this change has the old database client; restart it.

**Phase 2 done (10 Dec 2026).** The owner checked the real email in their inbox: it arrived and looks right. Decided: **the code goes at the start of the subject**
("482913 is your Kajaawa code"), so a phone notification shows it and Gmail offers "Copy".
`src/server/email/templates/login-code.ts`: brand line, "Your Kajaawa code", "Use this code to log in or to confirm your
booking", the code in a large box, "works for 10 minutes, don't share it, staff will never ask for it", "didn't ask?
ignore it", and a help line with the office phone and WhatsApp from Site settings (left out if they can't be read; the
code is still sent). Hidden preview text for the inbox list; a plain-text copy with the code spaced out. Sent straight
through Resend, not the queue.
Checked: type check, lint, production build; one real code sent through `POST /api/account/otp/send/` to the Resend
account owner's inbox (Resend accepted it, about 3 s including the first request). Still the `resend.dev` sandbox
sender: customers get codes only after the client's domain is verified in Resend (launch step).

**Phase 3 done (10 Dec 2026).** Decided: the header uses a **person
icon** (option A): logged out, 👤 (plus "My bookings" from 1024px up) → the login page, coming back to the page the
customer was on; logged in, a filled circle with their first letter (plus their first name) → a menu with their email,
My bookings and Log out.
- `/account/login/`: email → "Send code" → the code in 6 boxes (one real input: paste and phone autofill work; the 6th
  digit logs in by itself) → back to `?next=` (only a path on this site, never the login page) or `/account/`. Shows the
  server's messages ("That code is wrong. 4 tries left."), "Change email", and "send a new code (53 s)". Someone already
  logged in goes straight on.
- `/account/`: "Hi, <first name>", the email, "Your bookings will appear here" (Phase 5), Log out. Logged out → the login
  page, coming back here.
- Both pages are static (`○` in the build) and never indexed; the login state is read in the browser
  (`src/features/account/account-client.ts`, one `/api/account/me/` request per page load, shared). Kept out of the
  sitemap: `accountPaths` in `src/content/served-paths.ts` (the proxy knows them; an admin page can't take those addresses).
- Files: `src/features/account/components/` (`code-login.tsx`, reused by the booking forms in Phase 4; `login-view.tsx`,
  `account-home.tsx`, `account-button.tsx`), `src/app/account/`, `UserIcon` in `src/ui/icons.tsx`, the button in
  `site-header.tsx`.

Checked in the browser (dev server): the header shows "My bookings"; it opens the login page with `?next=/tours/`; empty
email → "Enter a valid email address."; a code sent to Resend's test address; a wrong code → "4 tries left" (the field
keeps focus); the right code → back on /tours/ with "D · delivered" in the header; the menu shows the email, My bookings
(opens /account/) and Log out (logs out, stays on the page, header back to "My bookings"); /account/ logged out → the
login page with `?next=/account/`. Production build passes. Test account deleted.

**Header widths** (decided 10 Dec 2026: hide "Blog" on narrow phones). Measured with the new button, the header didn't
fit at several widths, so: "Blog" is hidden **under 480px** (420px was my first estimate; measured, Blog only fits
next to the button from about 480px); the bigger tablet header (Home link, wide gaps, larger text and logo) starts at
**768px instead of 640px** (it already overflowed at 640–700px before this change: the search icon ended at 659px on a
640px screen); the button's words ("My bookings" / the name) show **from 1024px**; under 400px the search and account
buttons are 36px, under 360px 32px with a slightly smaller logo and tighter link padding. Checked logged out at 320, 340,
360, 375, 414, 479, 480, 640, 767, 768, 1023 and 1024px, and logged in with a 20-letter name at 375 and 1024px: every
width fits. Production build passes; `/account/`, `/account/login/`, `/tours/` and `/cars/` are static. Test accounts
deleted.

**Phase 4 done (10 Dec 2026).** Decided: **the booking email is the login email, locked** (option A: someone booking for
their parents types the parents' name and phone; the confirmation and the booking stay with the account), and **a
booking's name and phone are never saved to the account** (option B: the next booking form starts from the last
booking's name and phone instead, so the header never shows a traveller's name as the customer's).
- **Server:** `POST /api/bookings/` needs a logged-in customer (401 "Please verify your email with a code to book.")
  and refuses other websites (403). `createBooking(raw, clientKey, customer)` replaces whatever email the browser sent
  with the login email before the check and saves `customerId`. A repeated submission only answers the customer who made
  it (another customer → 409, never someone else's payment page). `GET /api/account/me/` and the verify reply carry
  `lastBooking` (name and phone of the newest booking).
- **Forms:** the cab Review sheet, taxi package, experience and tour forms use `BookingEmail` + `useBookingAccount`
  (`src/features/account/components/booking-email.tsx`) instead of the email field. Logged out: "Email (for your
  confirmation)" → "Verify email" → the code → "Verify"; Pay before that → "Verify your email first". Logged in: the
  email locked with a tick, "Not you? Log out", "Verified. Your confirmation and the booking go to this account."; empty
  name and phone filled from the last booking (never over what was typed). If the server says the login ended (401),
  the form says "Please verify your email again" and shows the code step (`forgetCustomer`, `needsLogin` in
  `start-checkout.ts`). `CodeLogin` no longer has a `<form>` of its own (a form can't sit inside the booking form): Enter
  and its buttons never submit the booking.

Checked: API (12 checks): not logged in → 401; another website → 403; logged in → booked with a Cashfree session, saved
under the customer with the login email though another was typed; the same submission again → the same booking; the same
submission from another customer → 409; no email in the body is fine; `lastBooking` = the last booking's name and phone
while the account's name stays empty; none before a first booking. Browser (dev server): tour logged out → Pay →
"Verify your email first"; Enter in the email field sent the code without submitting; the code → email locked → Pay →
Cashfree sandbox for ₹23,250 (saved under the account). Taxi package logged in → name and phone filled, email locked →
Cashfree ₹750. Experience drawer logged in → filled and locked; "Not you? Log out" → the email step back, header logged
out, typed name kept. Cab Review sheet logged out → verified inside the sheet → name and phone filled → Cashfree ₹675
(the "2 unpaid bookings per phone" limit showed first, as it should, until the earlier test bookings were deleted).
Login ended while the tour form was open → Pay → "Please verify your email again" and the email step. Type check, lint,
production build pass. Test bookings and account deleted.
Not done: pressing Pay in the experience drawer (its payment path is the shared one), and a real sandbox UPI payment.

**Phase 5 done (10 Dec 2026).** Decided: **older guest bookings show, matched by email** (option A: the login code proves
the customer owns that inbox, which already has those bookings' confirmation emails).
- **Server:** `linkGuestBookings` (`src/features/account/server/account-bookings.service.ts`) joins bookings with no
  account and the same email to the customer, on each login and before each list (so customers already logged in get
  them too). `GET /api/account/bookings/` (401 when logged out) → `listCustomerBookings`: the customer's bookings as
  cards (`src/features/account/account-bookings.types.ts`): ref, kind, tab, status, title, item, label, date, time, end
  date, people, total, pay now, paid, balance, and the hold's end for one waiting for payment. Tabs: Cancelled; Past =
  completed or its last day before today (India time); otherwise Upcoming. Hidden: expired ones and unpaid ones whose hold
  ran out. Upcoming soonest first; Past and Cancelled newest first. Nothing office-only (notes, phone, payment ids).
- **Page** (`account-home.tsx`): "My bookings", "Hi, <first name> · <email>", Log out; Upcoming / Past / Cancelled with
  counts (opens on Past when nothing is upcoming); each card: kind, status dot, title, cab / tier / package and people,
  date (and end date), money ("₹675 paid · ₹2,025 to the driver", "₹18,000 paid · ₹42,000 before the trip", "₹675 to
  pay to confirm · Held for you until 12:02 pm", "paid in full"), the ref and View. Empty tab: a line with links to
  tours and cabs. A card opens `/booking/<ref>/` until Phase 6 gives it a page in the account. The page stays static.

Checked: API (13 checks) with seeded bookings: logged out → 401; an old guest booking was joined at login and shows in
Upcoming; a 4-day tour → Upcoming with "2 adults, 1 child" and its end date; completed → Past; confirmed but its day
passed → Past; cancelled → Cancelled; waiting (still held) → Upcoming, nothing paid, hold end given; expired and run-out
unpaid → hidden; another email's booking → never shown; upcoming soonest first; no office-only fields. Browser:
desktop and a 375px phone (no sideways scroll); Past and Cancelled tabs list the right bookings. The waiting dot was
green like Confirmed, now grey. Type check, lint, production build pass. Test data deleted.
Note: a confirmed trip whose day has passed shows "Confirmed" under Past until the nightly sweep marks it completed.

**Phase 6 done (10 Dec 2026).** No new decisions (what the page shows was in the plan).
- **A booking's page** `/account/bookings/<ref>/` (`account-booking.tsx`; renders at visit time like `/booking/<ref>/`,
  the booking read in the browser): back to My bookings; kind, status, title, cab / tier and people, date, ref; **Trip**
  (route, cab and seats, return, pickup / drop address, flight, the customer's note, or the tour's duration, type and
  price per person, the package); **Traveller** (name, phone, email typed for this booking); **Payment** (experience
  price lines, total with the fare note, paid online, balance and where it's paid; each payment with amount, method,
  time and Cashfree payment id; extra-km / extra-hour charges and free cancellation for cabs); **Need to change or
  cancel?** with the office's phone and a WhatsApp link quoting the ref (cancelling online comes with step 6 of
  BOOKING_AND_PAYMENT.md). A booking still held: "Pay ₹675 to confirm. We're holding it for you until 12:28 pm." and
  **Pay ₹675 now** (Cashfree again; if the hold ran out meanwhile the page shows the booking as it now is). Not paid in
  time: "This booking wasn't paid in time, so it was released and nothing was charged."
  API: `GET /api/account/bookings/<ref>/` (`getCustomerBooking`: 401 logged out; someone else's, unknown or badly formed
  ref → the same 404) and `POST /api/account/bookings/<ref>/pay/` (`resumeBookingPayment` in `bookings.service.ts`: the
  same answer as booking, `payment: null` once it can't be paid; 403 from another website; 404 not theirs).
  `startCheckout(body, url)` serves both. List cards now open this page.
- **My details** `/account/details/` (`account-details.tsx`, static): name and mobile number (either may be emptied;
  the phone is saved as 10 digits, "+91 98765 43210" → 9876543210), the email shown but not editable ("This is how you
  log in"). `PATCH /api/account/me/` (`updateCustomerDetails`, `detailsSchema`): 422 with field messages, 403 from another
  website. Saving tells the header at once. Bookings keep their own names; the booking form still starts from the last
  booking (Phase 4, option B). Linked from My bookings and the header menu.
- Shared formatting moved to `src/features/account/booking-format.ts`.

Checked: API (23 checks): logged out → 401; own booking → trip lines, traveller, the payment with method and Cashfree id,
extras, free cancellation, office phone, no office note; another customer's / unknown / badly formed ref → 404; expired
→ "not paid in time"; Pay now: another website → 403, another customer's → 404, already confirmed → no payment page,
held → a Cashfree session, again → the same session; My details: bad phone → 422, another website → 403, saved trimmed
with the phone as 10 digits, `me` shows the name while the next form still starts from the last booking, the booking
keeps its own name, both fields can be emptied. Browser: list → booking page; Pay now → Cashfree sandbox ₹675; expired
page; My details save → header "A · Amit"; bad phone message; a 375px phone with no sideways scroll ("Balance , to the
driver" had a gap from the number spacing and the ref broke over two lines: both fixed). Type check, lint, production
build pass. Test data deleted.
Found while testing: Cashfree only makes an order with more than 15 minutes left (why holds are at least 16 minutes).
A held booking always got its order when it was made, so Pay now reuses it; only a test booking made by hand without one
hit this.

**Phase 7 done (10 Dec 2026).** Decided: **no separate Customers list** (option A): staff find people through bookings,
whose search already takes an email or phone; a list can be added later if the client asks.
- The admin booking page's **Customer** section gets a **Customer account** box (view only): the account email
  ("logged in by email code"), the customer's own name and phone from My details (when set), account since and last
  login, and **All N bookings of this customer** (the Bookings list, All tab, searched by that email), or "This is their
  only booking." A guest booking not joined yet: "Booked as a guest, before customer accounts. It joins the customer's
  account when they log in with this email." `AdminBooking.account` in `bookings-admin.types.ts`, filled by `getBooking`
  (`bookings-admin.service.ts`); the admin API returns it too.

Checked (9 checks, as a temporary admin made for the test and deleted after, not the owner's login): the page shows the
box with the email, own name and phone, since and last login, and "All 3 bookings of this customer"; the link searches
the list by that email and it lists exactly those 3 (not the guest booking with another email); a guest booking shows
the "joins at login" line; the admin API has the account. Type check, lint, production build pass. Test data deleted.
