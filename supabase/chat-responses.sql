-- Run once after chat-schema.sql to enable editable bilingual chat quick replies.

create table if not exists public.pc_chat_responses (
  key text primary key check (key in ('plans', 'application', 'jobs', 'english')),
  response_en text not null check (char_length(response_en) between 1 and 2000),
  response_ar text not null check (char_length(response_ar) between 1 and 2000)
);

alter table public.pc_chat_responses enable row level security;

revoke all on public.pc_chat_responses from public, anon, authenticated;
grant select, insert, update on public.pc_chat_responses to authenticated;

drop policy if exists "Authenticated users read chat quick replies"
  on public.pc_chat_responses;
create policy "Authenticated users read chat quick replies"
  on public.pc_chat_responses for select to authenticated
  using (true);

drop policy if exists "Operators add chat quick replies"
  on public.pc_chat_responses;
create policy "Operators add chat quick replies"
  on public.pc_chat_responses for insert to authenticated
  with check (public.pc_chat_is_admin());

drop policy if exists "Operators update chat quick replies"
  on public.pc_chat_responses;
create policy "Operators update chat quick replies"
  on public.pc_chat_responses for update to authenticated
  using (public.pc_chat_is_admin())
  with check (public.pc_chat_is_admin());
