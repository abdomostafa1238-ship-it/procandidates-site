# ProCandidates live chat setup

The website's live chat uses Supabase Auth and Postgres. Visitors get an anonymous
session; the operator signs into the private inbox with an email magic link. The
publishable key in `chat-config.js` is designed for browser use. Never put a
service-role or secret key in this repository.

## One-time Supabase setup

1. In Supabase, open **SQL Editor → New query**.
2. Open `supabase/chat-schema.sql`, replace `REPLACE_WITH_OPERATOR_EMAIL` with
   `abdomostafa6161@gmail.com`, and run the complete SQL.
3. Open a new SQL query, paste and run the contents of
   `supabase/chat-responses.sql`. This adds the bilingual quick-reply editor to
   the operator inbox.
4. Go to **Authentication → Sign In / Providers** and enable **Anonymous Sign-Ins**
   for website visitors. Keep the Email provider enabled for the operator's
   passwordless sign-in.
5. In **Authentication → URL Configuration**, add this exact URL to **Redirect
   URLs**:
   `https://abdomostafa1238-ship-it.github.io/procandidates-site/admin.html`
6. If Supabase asks for the site's base URL, set it to:
   `https://abdomostafa1238-ship-it.github.io/procandidates-site/`

## Enable AI chat replies and human handoff

The AI runs in a Supabase Edge Function. The OpenAI key is a server-side secret;
never put it in `chat-config.js` or any other website file.

1. In the Supabase SQL Editor, run `supabase/chat-ai-migration.sql` once. This
   allows the Edge Function to store AI replies in the existing chat thread.
2. In Supabase **Project Settings → Edge Functions → Secrets**, add
   `OPENAI_API_KEY` with your OpenAI API key. The function also uses Supabase's
   built-in server environment variables. Set a usage limit in your OpenAI
   account to control API spending.
3. Deploy `supabase/functions/chat-reply` using the Supabase CLI from the
   repository root:
   `supabase functions deploy chat-reply --project-ref glismbrflxqqsysbqtlo`
4. Wait for the GitHub Pages deployment of the website changes to finish.

The assistant answers using the published ProCandidates program details. If a
visitor asks for a person, the assistant marks the conversation for human
handoff; visitors can also tap **Talk to a person**. Those chats are flagged in
the admin inbox, and subsequent visitor messages wait for an operator reply.
The function also limits each visitor to one AI reply request every five
seconds. OpenAI usage is billed separately; set a spending limit in your OpenAI
account.

Each page load starts a fresh conversation for the current anonymous visitor.
Refreshing starts a new chat; previous conversations remain in the admin inbox
and are not deleted.

## Using the inbox

After these settings and the website deployment are complete, open
`https://abdomostafa1238-ship-it.github.io/procandidates-site/admin.html`, enter
the allowlisted email, and follow the magic link Supabase sends. Keep this inbox
URL private. Database row-level security checks the signed-in email against the
allowlist; knowing the URL or publishable key does not grant operator access.

Use **Edit chat quick replies** in the inbox to change the English and Arabic
responses for plans, applications, job opportunities, and the English course.
These are fixed quick replies, not AI-generated answers. Save changes in the
inbox; visitors will receive the updated text when they next tap a topic.

The visitor chat and operator inbox refresh every few seconds. Do not ask visitors
to submit passwords, payment details, national ID numbers, or other sensitive
information in chat.
