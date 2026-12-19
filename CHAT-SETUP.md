# ProCandidates live chat setup

The website's live chat uses Supabase Auth and Postgres. Visitors get an anonymous
session; the operator signs into the private inbox with an email magic link. The
publishable key in `chat-config.js` is designed for browser use. Never put a
service-role or secret key in this repository.

## One-time Supabase setup

1. In Supabase, open **SQL Editor → New query**.
2. Open `supabase/chat-schema.sql`, replace `REPLACE_WITH_OPERATOR_EMAIL` with
   `abdomostafa6161@gmail.com`, and run the complete SQL.
3. Go to **Authentication → Sign In / Providers** and enable **Anonymous Sign-Ins**
   for website visitors. Keep the Email provider enabled for the operator's
   passwordless sign-in.
4. In **Authentication → URL Configuration**, add this exact URL to **Redirect
   URLs**:
   `https://abdomostafa6161-design.github.io/procandidates-site/admin.html`
5. If Supabase asks for the site's base URL, set it to:
   `https://abdomostafa6161-design.github.io/procandidates-site/`

## Using the inbox

After these settings and the website deployment are complete, open
`https://abdomostafa6161-design.github.io/procandidates-site/admin.html`, enter
the allowlisted email, and follow the magic link Supabase sends. Keep this inbox
URL private. Database row-level security checks the signed-in email against the
allowlist; knowing the URL or publishable key does not grant operator access.

The visitor chat and operator inbox refresh every few seconds. Do not ask visitors
to submit passwords, payment details, national ID numbers, or other sensitive
information in chat.
