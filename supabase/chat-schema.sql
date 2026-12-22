-- Run this once in the Supabase SQL Editor.
-- Replace the placeholder with the email used to sign in to the operator inbox.

create table if not exists public.pc_chat_admins (
  email text primary key check (position('@' in email) > 1)
);

insert into public.pc_chat_admins (email)
values ('REPLACE_WITH_OPERATOR_EMAIL')
on conflict (email) do nothing;

create table if not exists public.pc_chat_conversations (
  id uuid primary key default gen_random_uuid(),
  visitor_id uuid not null references auth.users(id) on delete cascade,
  human_requested boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.pc_chat_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.pc_chat_conversations(id) on delete cascade,
  sender text not null check (sender in ('visitor', 'operator', 'assistant')),
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists pc_chat_conversations_visitor_created_idx
  on public.pc_chat_conversations (visitor_id, created_at desc);
create index if not exists pc_chat_messages_conversation_created_idx
  on public.pc_chat_messages (conversation_id, created_at);

alter table public.pc_chat_admins enable row level security;
alter table public.pc_chat_conversations enable row level security;
alter table public.pc_chat_messages enable row level security;

create or replace function public.pc_chat_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1
    from public.pc_chat_admins
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

revoke all on function public.pc_chat_is_admin() from public, anon;
grant execute on function public.pc_chat_is_admin() to authenticated;

revoke all on public.pc_chat_admins from public, anon, authenticated;
grant select, insert on public.pc_chat_conversations to authenticated;
grant update (human_requested) on public.pc_chat_conversations to authenticated;
grant select, insert on public.pc_chat_messages to authenticated;

drop policy if exists "Visitors and operators read permitted conversations"
  on public.pc_chat_conversations;
create policy "Visitors and operators read permitted conversations"
  on public.pc_chat_conversations for select to authenticated
  using (visitor_id = auth.uid() or public.pc_chat_is_admin());

drop policy if exists "Visitors create their own conversations"
  on public.pc_chat_conversations;
create policy "Visitors create their own conversations"
  on public.pc_chat_conversations for insert to authenticated
  with check (visitor_id = auth.uid());

drop policy if exists "Visitors request a human response"
  on public.pc_chat_conversations;
create policy "Visitors request a human response"
  on public.pc_chat_conversations for update to authenticated
  using (visitor_id = auth.uid())
  with check (visitor_id = auth.uid());

drop policy if exists "Visitors and operators read permitted messages"
  on public.pc_chat_messages;
create policy "Visitors and operators read permitted messages"
  on public.pc_chat_messages for select to authenticated
  using (
    public.pc_chat_is_admin()
    or exists (
      select 1
      from public.pc_chat_conversations c
      where c.id = conversation_id and c.visitor_id = auth.uid()
    )
  );

drop policy if exists "Visitors and operators send permitted messages"
  on public.pc_chat_messages;
create policy "Visitors and operators send permitted messages"
  on public.pc_chat_messages for insert to authenticated
  with check (
    (
      sender = 'visitor'
      and sender_id = auth.uid()
      and exists (
        select 1
        from public.pc_chat_conversations c
        where c.id = conversation_id and c.visitor_id = auth.uid()
      )
    )
    or
    (
      sender = 'operator'
      and sender_id = auth.uid()
      and public.pc_chat_is_admin()
    )
  );
