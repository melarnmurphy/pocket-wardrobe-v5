-- The optional "ID checked" badge.
--
-- An ID and a selfie go from the person to the provider and never reach this
-- database. A row holds the outcome, the date, the consent version and the
-- provider's reference. It never holds a name, a birth date, a document number
-- or an image, so please do not add a column for one.
--
-- A person can begin a check for themselves. Only the service role can record
-- an outcome, which it does after Stripe has signed the message.

begin;

create table if not exists public.identity_checks (
  user_id uuid primary key references auth.users(id) on delete cascade,
  provider text not null default 'stripe',
  provider_reference text not null check (provider_reference ~ '^[A-Za-z0-9_-]{1,255}$'),
  mode text not null check (mode in ('test', 'live')),
  status text not null default 'pending' check (status in ('pending', 'verified', 'failed')),
  failure_reason text check (failure_reason in (
    'declined', 'document_expired', 'document_unreadable', 'document_unsupported',
    'selfie_mismatch', 'under_18', 'other'
  )),
  consent_version text not null check (consent_version ~ '^[A-Za-z0-9._-]{1,40}$'),
  consented_at timestamptz not null default now(),
  decided_at timestamptz,
  constraint identity_checks_decision_check check (
    (status = 'failed') = (failure_reason is not null)
    and (status = 'pending') = (decided_at is null)
  )
);

-- A document that showed somebody to be under 18, because buying and selling is
-- for adults. This is separate from the check: a signed result counts even when
-- the person has removed or replaced that check, since both can be done while the
-- provider is still processing it. Only a later pass that matches the current
-- check in the same mode clears the finding.
create table if not exists public.under_18_findings (
  user_id uuid not null references auth.users(id) on delete cascade,
  mode text not null check (mode in ('test', 'live')),
  found_at timestamptz not null default now(),
  primary key (user_id, mode)
);

alter table public.identity_checks enable row level security;

drop policy if exists identity_checks_select_own on public.identity_checks;
create policy identity_checks_select_own on public.identity_checks
for select to authenticated using (user_id = (select auth.uid()));

revoke all on table public.identity_checks from anon, authenticated;
grant select on table public.identity_checks to authenticated;

alter table public.under_18_findings enable row level security;

drop policy if exists under_18_findings_select_own on public.under_18_findings;
create policy under_18_findings_select_own on public.under_18_findings
for select to authenticated using (user_id = (select auth.uid()));

revoke all on table public.under_18_findings from anon, authenticated;
grant select on table public.under_18_findings to authenticated;

-- The reference comes from the caller, so it proves nothing on its own. An
-- outcome is stored only when the provider names the same person, reference and
-- mode, which means that borrowing somebody else's reference gains nothing.
create or replace function public.begin_identity_check(
  p_reference text,
  p_mode text,
  p_consent_version text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_check public.identity_checks;
begin
  if v_uid is null then
    raise exception 'forbidden';
  end if;
  if p_reference is null or p_reference !~ '^[A-Za-z0-9_-]{1,255}$'
     or p_mode is null or p_mode not in ('test', 'live')
     or p_consent_version is null or p_consent_version !~ '^[A-Za-z0-9._-]{1,40}$' then
    raise exception 'invalid';
  end if;

  insert into public.identity_checks (user_id, provider_reference, mode, consent_version)
  values (v_uid, p_reference, p_mode, p_consent_version)
  on conflict (user_id) do nothing;
  if found then
    return;
  end if;

  select * into v_check from public.identity_checks where user_id = v_uid for update;
  if v_check.status = 'verified' and v_check.mode = p_mode then
    raise exception 'conflict';
  end if;
  -- A repeated request must not reopen a check that has since been decided.
  if v_check.provider_reference = p_reference and v_check.mode = p_mode then
    return;
  end if;

  update public.identity_checks
  set provider = default,
      provider_reference = p_reference,
      mode = p_mode,
      status = 'pending',
      failure_reason = null,
      consent_version = p_consent_version,
      consented_at = now(),
      decided_at = null
  where user_id = v_uid;
end;
$$;

-- Returns true when the check changed, which needs an exact match. A closed
-- account, a reference that has been replaced, the other mode and a repeat all
-- return false, because the caller should still erase the provider's copy.
--
-- A result of under 18 is kept without a match, unless a newer check has passed.
create or replace function public.record_identity_check(
  p_user_id uuid,
  p_reference text,
  p_mode text,
  p_status text,
  p_failure_reason text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_changed boolean;
begin
  if p_status is null or p_status not in ('verified', 'failed')
     or (p_status = 'failed') <> (p_failure_reason is not null) then
    raise exception 'invalid';
  end if;

  update public.identity_checks
  set status = p_status, failure_reason = p_failure_reason, decided_at = now()
  where user_id = p_user_id
    and provider_reference = p_reference
    and mode = p_mode
    and status = 'pending';
  v_changed := found;

  if v_changed and p_status = 'verified' then
    delete from public.under_18_findings where user_id = p_user_id and mode = p_mode;
  elsif p_failure_reason = 'under_18' then
    insert into public.under_18_findings (user_id, mode)
    select u.id, p_mode from auth.users u
    where u.id = p_user_id
      and not exists (
        select 1 from public.identity_checks c
        where c.user_id = u.id and c.mode = p_mode and c.status = 'verified'
      )
    on conflict (user_id, mode) do nothing;
  end if;
  return v_changed;
end;
$$;

-- Deletes the caller's check, so that a badge goes at once. A result of under 18
-- stays until a later check passes. Having nothing to remove is not an error.
create or replace function public.remove_identity_check()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_mode text;
begin
  if v_uid is null then
    raise exception 'forbidden';
  end if;
  select mode into v_mode from public.identity_checks where user_id = v_uid for update;
  if exists (
    select 1 from public.under_18_findings where user_id = v_uid and mode = v_mode
  ) then
    raise exception 'conflict';
  end if;
  delete from public.identity_checks where user_id = v_uid;
end;
$$;

-- The result gains two columns, so the function is dropped first. The mode goes
-- out with the date so that a test check can never pass for a real one.
drop function if exists public.get_public_seller(uuid);

-- Returns no row for a stranger with nothing on sale, for an unknown ID and for
-- a blocked pair, so the three cannot be told apart.
create function public.get_public_seller(p_user_id uuid)
returns table (
  user_id uuid,
  local_name text,
  suburb text,
  completed_handovers integer,
  no_shows integer,
  member_since date,
  id_check_mode text,
  id_checked_on date
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    u.id,
    p.local_name,
    case when p.show_suburb then p.suburb end,
    (
      select count(*)::integer
      from public.handovers h
      join public.threads t on t.id = h.thread_id
      join public.local_listings l on l.id = t.listing_id and l.seller_id = t.seller_id
      where h.state = 'completed' and u.id in (t.buyer_id, t.seller_id)
    ),
    (
      select count(*)::integer from public.handovers h
      where h.state = 'missed' and h.no_show_by = u.id
    ),
    u.created_at::date,
    c.mode,
    (c.decided_at at time zone 'Australia/Adelaide')::date
  from auth.users u
  left join public.profiles p on p.user_id = u.id
  left join public.identity_checks c on c.user_id = u.id and c.status = 'verified'
  where u.id = p_user_id
    and auth.uid() is not null
    and (
      u.id = auth.uid()
      or (
        not private.users_blocked(auth.uid(), u.id)
        and (
          exists (
            select 1 from public.local_listings l where l.seller_id = u.id and l.status = 'live'
          )
          or exists (
            select 1 from public.threads t
            join public.local_listings l on l.id = t.listing_id and l.seller_id = t.seller_id
            where (t.buyer_id = auth.uid() and t.seller_id = u.id)
               or (t.seller_id = auth.uid() and t.buyer_id = u.id)
          )
        )
      )
    );
$$;

revoke all on function
  public.begin_identity_check(text, text, text),
  public.remove_identity_check(),
  public.record_identity_check(uuid, text, text, text, text),
  public.get_public_seller(uuid)
from public, anon, authenticated;

grant execute on function
  public.begin_identity_check(text, text, text),
  public.remove_identity_check(),
  public.get_public_seller(uuid)
to authenticated;

grant execute on function public.record_identity_check(uuid, text, text, text, text)
to service_role;

commit;
