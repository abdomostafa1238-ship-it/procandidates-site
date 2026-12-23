-- Run once in the Supabase SQL Editor after chat-schema.sql.
-- AI replies are inserted by the server-side chat-reply Edge Function.

alter table public.pc_chat_messages
  drop constraint if exists pc_chat_messages_sender_check;

alter table public.pc_chat_messages
  add constraint pc_chat_messages_sender_check
  check (sender in ('visitor', 'operator', 'assistant'));

create table if not exists public.pc_chat_ai_rate_limits (
  visitor_id uuid primary key references auth.users(id) on delete cascade,
  last_request_at timestamptz not null
);

alter table public.pc_chat_ai_rate_limits enable row level security;
revoke all on public.pc_chat_ai_rate_limits from public, anon, authenticated;

create or replace function public.pc_chat_claim_ai_reply(p_visitor_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  claimed boolean;
begin
  insert into public.pc_chat_ai_rate_limits (visitor_id, last_request_at)
  values (p_visitor_id, now())
  on conflict (visitor_id) do update
    set last_request_at = excluded.last_request_at
    where public.pc_chat_ai_rate_limits.last_request_at < now() - interval '5 seconds'
  returning true into claimed;

  return coalesce(claimed, false);
end;
$$;

revoke all on function public.pc_chat_claim_ai_reply(uuid) from public, anon, authenticated;
grant usage on schema public to service_role;
grant execute on function public.pc_chat_claim_ai_reply(uuid) to service_role;
grant select, update on public.pc_chat_conversations to service_role;
grant select, insert on public.pc_chat_messages to service_role;
