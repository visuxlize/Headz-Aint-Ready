# Google Sheets booking

The /book page runs on a Google Sheet. No Squire.

- Page: `app/(marketing)/book/page.tsx` shows `public/booking/index.html` in a frame.
- Backend: `google-apps-script/booking/Code.gs` (paste into the Sheet's Apps Script).
- Env: `BOOKING_API_URL` (or `NEXT_PUBLIC_BOOKING_API_URL`) = the Apps Script web app URL (ends in `/exec`). In Vercel tick Production AND Preview, then redeploy.
  Empty means demo mode: sample data, nothing saved. Preview deploys stay safe.

## Go live
1. Create a Google Sheet named "Headz Booking". Best if the shop owner's Google account owns it.
2. Extensions > Apps Script, paste `Code.gs`, run `setupBookingSheets`, approve access.
3. Deploy > New deployment > Web app. Execute as: Me. Access: Anyone. Copy the URL.
4. Add the URL as `NEXT_PUBLIC_BOOKING_API_URL` in Vercel (and `.env.local`), redeploy.
5. In the Sheet: fill barber emails on the Barber Hours tab, then menu Headz Booking > Turn on calendar sync.
6. Check "Website booking page" on the Booking Settings tab. Customer emails link to it.

## Changing the backend
Edit `Code.gs`, paste it into Apps Script, then Deploy > Manage deployments > Edit > New version.

## Notes
- Customers manage a booking at `/book?manage=TOKEN`. The token is private to each booking.
- The old Squire pieces (dashboard settings page, `lib/squire-config.ts`) are untouched and still used by the admin side.
