-- Email alerts about conversations.
--
-- Every message, offer and handover step is already a row in public.messages,
-- so a trigger there queues the alert. The website sends the emails, because
-- it holds the provider's key, and the database decides who hears about what.
--
-- An alert waits a few minutes, and it is dropped if the person has read the
-- message by then. Somebody who has an unopened alert about a conversation gets
-- no second email for an ordinary message, only for an offer or a handover step.

begin;

-- =============================================================================
-- 1. Tables
-- =============================================================================

alter table public.profiles
  add column if not exists email_alerts boolean not null default true;

create table if not exists public.email_alerts (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null unique references public.messages(id) on delete cascade,
  thread_id uuid not null references public.threads(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'sending', 'sent', 'skipped', 'failed')),
  attempts integer not null default 0,
  due_at timestamptz not null,
  -- When the latest attempt began, then when it succeeded.
  attempted_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists email_alerts_due_idx
  on public.email_alerts (due_at) where status in ('pending', 'sending');
create index if not exists email_alerts_user_thread_idx
  on public.email_alerts (user_id, thread_id);
create index if not exists email_alerts_thread_idx on public.email_alerts (thread_id);

-- No policy, so only the service role can read or change the queue.
alter table public.email_alerts enable row level security;
revoke all on table public.email_alerts from public, anon, authenticated;

-- =============================================================================
-- 2. Queueing
-- =============================================================================

create or replace function private.queue_email_alert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.email_alerts (message_id, thread_id, user_id, due_at)
  select new.id, t.id,
    case when new.sender_id = t.buyer_id then t.seller_id else t.buyer_id end,
    now() + case when new.kind = 'text' then interval '3 minutes' else interval '1 minute' end
  from public.threads t
  where t.id = new.thread_id;
  return null;
exception when others then
  -- A message matters more than the email about it.
  raise warning 'An email alert could not be queued: %', sqlerrm;
  return null;
end;
$$;

drop trigger if exists trg_messages_queue_email_alert on public.messages;
create trigger trg_messages_queue_email_alert
after insert on public.messages
for each row execute function private.queue_email_alert();

-- =============================================================================
-- 3. Sending, for the service role only
-- =============================================================================

-- Takes the alerts that are ready, at most one for each person and conversation.
create or replace function public.claim_email_alerts(p_limit integer default 20)
returns table (
  id uuid,
  email text,
  thread_id uuid,
  event text,
  offer_cents integer,
  piece_title text,
  is_seller boolean
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  -- Two runs at once would each pick an alert for the same conversation.
  perform pg_advisory_xact_lock(hashtextextended('claim_email_alerts', 0));

  -- An attempt that never reported back is tried again. The provider gets the
  -- same idempotency key each time, so the person still receives one email.
  update public.email_alerts a
  set status = case when a.attempts >= 5 then 'failed' else 'pending' end
  where a.status = 'sending' and a.attempted_at < now() - interval '5 minutes';

  update public.email_alerts a
  set status = 'skipped'
  from public.messages m, public.threads t, auth.users u
  where a.status = 'pending' and a.due_at <= now()
    and m.id = a.message_id and t.id = a.thread_id and u.id = a.user_id
    and (
      m.read_at is not null
      or a.created_at < now() - interval '1 day'
      or (m.kind = 'offer' and m.offer_status <> 'pending')
      or u.email is null or u.email_confirmed_at is null
      or exists (select 1 from public.profiles p where p.user_id = a.user_id and not p.email_alerts)
      or private.users_blocked(t.buyer_id, t.seller_id)
      -- One person cannot flood another by making and withdrawing offers.
      or (
        select count(*) from public.email_alerts s
        where s.user_id = a.user_id and s.thread_id = a.thread_id
          and s.status = 'sent' and s.attempted_at > now() - interval '1 day'
      ) >= 10
      or (m.kind = 'text' and exists (
        select 1 from public.email_alerts s
        join public.messages sm on sm.id = s.message_id
        where s.user_id = a.user_id and s.thread_id = a.thread_id
          and s.status in ('sending', 'sent') and sm.read_at is null
      ))
    );

  -- The newest offer or handover step speaks for the others that are ready.
  with ranked as (
    select a.id, row_number() over (
      partition by a.user_id, a.thread_id order by (m.kind = 'text'), m.sent_at desc
    ) as place
    from public.email_alerts a
    join public.messages m on m.id = a.message_id
    where a.status = 'pending' and a.due_at <= now()
  )
  update public.email_alerts a set status = 'skipped'
  from ranked r where r.id = a.id and r.place > 1;

  return query
  with claimed as (
    update public.email_alerts a
    set status = 'sending', attempts = a.attempts + 1, attempted_at = now()
    where a.id in (
      select p.id from public.email_alerts p
      where p.status = 'pending' and p.due_at <= now()
      order by p.due_at
      limit least(greatest(p_limit, 1), 100)
    )
    returning a.id, a.message_id, a.thread_id, a.user_id
  )
  select c.id, u.email::text, c.thread_id,
    case when m.kind = 'system' then m.body else m.kind end,
    m.offer_cents,
    coalesce(nullif(l.title, ''), nullif(l.subcategory, ''), l.category),
    c.user_id = t.seller_id
  from claimed c
  join public.messages m on m.id = c.message_id
  join public.threads t on t.id = c.thread_id
  join public.local_listings l on l.id = t.listing_id
  join auth.users u on u.id = c.user_id;
end;
$$;

create or replace function public.finish_email_alert(p_id uuid, p_outcome text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_outcome not in ('sent', 'retry', 'failed') then
    raise exception 'invalid';
  end if;

  update public.email_alerts
  set status = case
        when p_outcome = 'retry' and attempts < 5 then 'pending'
        when p_outcome = 'retry' then 'failed'
        else p_outcome
      end,
      due_at = case when p_outcome = 'retry' then now() + attempts * interval '5 minutes' else due_at end,
      attempted_at = now()
  where id = p_id and status = 'sending';
end;
$$;

-- The link in an email carries the alert's random id, which only that person
-- has received, so turning alerts off needs no sign-in.
create or replace function public.turn_off_email_alerts(p_alert_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
begin
  select user_id into v_user_id from public.email_alerts where id = p_alert_id;
  if v_user_id is null then
    return false;
  end if;

  insert into public.profiles (user_id, email_alerts) values (v_user_id, false)
  on conflict (user_id) do update set email_alerts = false;
  return true;
end;
$$;

revoke all on function private.queue_email_alert() from public, anon, authenticated;
revoke all on function public.claim_email_alerts(integer) from public, anon, authenticated;
revoke all on function public.finish_email_alert(uuid, text) from public, anon, authenticated;
revoke all on function public.turn_off_email_alerts(uuid) from public, anon, authenticated;
grant execute on function public.claim_email_alerts(integer) to service_role;
grant execute on function public.finish_email_alert(uuid, text) to service_role;
grant execute on function public.turn_off_email_alerts(uuid) to service_role;

-- =============================================================================
-- 4. Schedule
-- =============================================================================

-- The website is called only when something is ready, so a quiet day costs nothing.
do $job$
begin
  if exists (select 1 from cron.job where jobname = 'garderobe-email-alerts') then
    perform cron.unschedule('garderobe-email-alerts');
  end if;

  perform cron.schedule(
    'garderobe-email-alerts',
    '* * * * *',
    $sql$
      select private.invoke_cron_http('/api/cron/email-alerts')
      where exists (
        select 1 from public.email_alerts
        where status in ('pending', 'sending') and due_at <= now()
          and created_at > now() - interval '1 day'
      );
    $sql$
  );
end;
$job$;

commit;
