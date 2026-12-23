-- Reports about a listing, and what an administrator decided about them.
--
-- "Taken down" keeps the status 'withdrawn', because the code that is already
-- live refuses a status it does not know. The decision beside it is what marks
-- a removal, and what stops the same garment being listed again.
--
-- Only the service role can read reports together or decide them. The website
-- checks its list of administrators first, on the server.

begin;

-- =============================================================================
-- 1. Tables
-- =============================================================================

create table if not exists public.listing_report_decisions (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.local_listings(id) on delete cascade,
  outcome text not null check (outcome in ('taken down', 'no action')),
  -- Null only once that administrator's account has been deleted.
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz not null default now()
);

create index if not exists listing_report_decisions_listing_idx
  on public.listing_report_decisions (listing_id);

-- No policy, so nobody but the service role can read who decided what.
alter table public.listing_report_decisions enable row level security;
revoke all on table public.listing_report_decisions from public, anon, authenticated;

-- A report is open until a decision covers it.
alter table public.listing_reports
  add column if not exists decision_id uuid
    references public.listing_report_decisions(id) on delete set null;

create index if not exists listing_reports_listing_idx on public.listing_reports (listing_id);
create index if not exists listing_reports_decision_idx on public.listing_reports (decision_id);

-- Column privileges keep decision_id out of reach, so a person can neither
-- close their own report nor learn what was decided. The date is set here too.
revoke all on table public.listing_reports from public, anon, authenticated;
grant select (id, listing_id, reporter_id, reason, created_at)
  on public.listing_reports to authenticated;
grant insert (listing_id, reporter_id, reason) on public.listing_reports to authenticated;

-- =============================================================================
-- 2. Private helpers
-- =============================================================================

create or replace function private.removed_after_report(p_listing_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.listing_report_decisions d
    where d.listing_id = p_listing_id and d.outcome = 'taken down'
  );
$$;

-- Taken before any listing lock, and never while holding one.
create or replace function private.lock_piece(p_piece_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  select pg_advisory_xact_lock(hashtextextended('piece ' || p_piece_id::text, 0));
$$;

-- As in 20261223090000, with the check for a garment removed after a report.
create or replace function private.check_local_listing()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- An update to null is the foreign key reacting to a deleted garment.
  if tg_op = 'INSERT'
     or (new.piece_id is distinct from old.piece_id and new.piece_id is not null)
     or new.seller_id is distinct from old.seller_id then
    if not exists (
      select 1 from public.garments g
      where g.id = new.piece_id and g.user_id = new.seller_id
    ) then
      raise exception 'forbidden';
    end if;
  end if;

  if tg_op = 'INSERT' and new.piece_id is not null then
    -- decide_listing_report() takes the same lock, so a new listing cannot slip
    -- past a removal that is under way.
    perform private.lock_piece(new.piece_id);
    if exists (
      select 1
      from public.listing_report_decisions d
      join public.local_listings l on l.id = d.listing_id
      where l.piece_id = new.piece_id and d.outcome = 'taken down'
    ) then
      raise exception 'forbidden' using detail = 'removed_after_report';
    end if;
  end if;

  if tg_op = 'INSERT'
     or new.photo_uris is distinct from old.photo_uris
     or new.seller_id is distinct from old.seller_id then
    if exists (
      select 1 from unnest(new.photo_uris) as photo(path)
      where photo.path is null
         or not starts_with(photo.path, new.seller_id::text || '/')
         or photo.path ~ '(^|/)\.{0,2}(/|$)'
    ) then
      raise exception 'invalid';
    end if;
  end if;

  if tg_op = 'INSERT' and new.status = 'live' then
    -- A date in the future would pin the listing to the top of "newest".
    new.listed_at := least(coalesce(new.listed_at, now()), now());

    -- The unique index settles a race. This gives the usual case a clear error.
    if exists (
      select 1 from public.local_listings l
      where l.piece_id = new.piece_id
        and l.status in ('live', 'reserved', 'handover arranged')
    ) then
      raise exception 'conflict';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function
  private.removed_after_report(uuid),
  private.lock_piece(uuid),
  private.check_local_listing()
from public, anon, authenticated;

-- =============================================================================
-- 3. Administrators
-- =============================================================================

-- One item for each listing with open reports, or for each decision when closed.
create or replace function public.list_listing_reports(
  p_closed boolean default false,
  p_limit integer default 20,
  p_offset integer default 0
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with cases as (
    select
      r.listing_id,
      r.decision_id,
      max(r.created_at) as reported_at,
      count(*) as report_count,
      count(distinct r.reporter_id) as people,
      array_agg(r.id order by r.created_at desc, r.id desc) as report_ids
    from public.listing_reports r
    where (r.decision_id is not null) = coalesce(p_closed, false)
    group by r.listing_id, r.decision_id
  ),
  page as (
    select
      c.*, d.outcome, d.decided_at, d.decided_by,
      row_number() over (
        order by coalesce(d.decided_at, c.reported_at) desc, c.report_ids[1]
      ) as position
    from cases c
    left join public.listing_report_decisions d on d.id = c.decision_id
    order by position
    limit least(greatest(coalesce(p_limit, 20), 1), 100)
    offset greatest(coalesce(p_offset, 0), 0)
  )
  select jsonb_build_object(
    'total', (select count(*) from cases),
    'cases', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'newest_report_id', p.report_ids[1],
          'reported_at', p.reported_at,
          'report_count', p.report_count,
          'people', p.people,
          'listing_id', l.id,
          'title', coalesce(nullif(l.title, ''), nullif(l.subcategory, ''), l.category),
          'description', l.description,
          'photo_uris', l.photo_uris,
          'status', l.status,
          'removed', private.removed_after_report(l.id),
          'seller_id', l.seller_id,
          'seller_name', s.local_name,
          'outcome', p.outcome,
          'decided_at', p.decided_at,
          'decided_by', u.email,
          'reports', (
            select jsonb_agg(
              jsonb_build_object('id', r.id, 'reason', left(r.reason, 500), 'created_at', r.created_at)
              order by r.created_at desc, r.id desc
            )
            from public.listing_reports r
            where r.id = any (p.report_ids[1:10])
          )
        ) order by p.position
      ), '[]'::jsonb)
      from page p
      join public.local_listings l on l.id = p.listing_id
      left join public.profiles s on s.user_id = l.seller_id
      left join auth.users u on u.id = p.decided_by
    )
  );
$$;

-- Decides every open report on a listing up to the one named, which is the
-- newest that the administrator saw. One that arrived later stays open, except
-- after a removal, when nothing is left to decide.
--
-- Returns the outcome that stands, so a second press or a second administrator
-- changes nothing and learns what was decided first.
--
-- A removal follows the garment: if the seller has already listed it again,
-- that listing goes as well. Open chats and a held handover end exactly as they
-- do when the seller withdraws, and nobody is told that there was a report.
create or replace function public.decide_listing_report(
  p_report_id uuid,
  p_outcome text,
  p_decided_by uuid
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_piece_id uuid;
  v_report public.listing_reports;
  v_listing public.local_listings;
  v_target public.local_listings;
  v_decision_id uuid;
begin
  if p_outcome is null or p_outcome not in ('taken down', 'no action') or p_decided_by is null then
    raise exception 'invalid';
  end if;

  select * into v_report from public.listing_reports where id = p_report_id;
  if v_report.id is null then
    raise exception 'not_found';
  end if;

  select piece_id into v_piece_id from public.local_listings where id = v_report.listing_id;
  if v_piece_id is not null then
    perform private.lock_piece(v_piece_id);
  end if;
  perform 1 from public.local_listings l
  where l.id = v_report.listing_id or l.piece_id = v_piece_id
  order by l.id
  for update;

  -- The first reads were not locked, so both rows are read again.
  select * into v_report from public.listing_reports where id = p_report_id;
  select * into v_listing from public.local_listings where id = v_report.listing_id;
  if v_report.id is null or v_listing.id is null then
    raise exception 'not_found';
  end if;
  if v_report.decision_id is not null then
    return (select d.outcome from public.listing_report_decisions d where d.id = v_report.decision_id);
  end if;

  if p_outcome = 'no action' then
    insert into public.listing_report_decisions (listing_id, outcome, decided_by)
    values (v_listing.id, p_outcome, p_decided_by)
    returning id into v_decision_id;

    update public.listing_reports r
    set decision_id = v_decision_id
    where r.listing_id = v_listing.id
      and r.decision_id is null
      and (r.created_at, r.id) <= (v_report.created_at, v_report.id);
    return p_outcome;
  end if;

  -- The buyer has the piece and both people keep their record of the sale.
  if v_listing.status = 'sold' then
    raise exception 'conflict';
  end if;

  update public.garments
  set availability = 'wearable'
  where id = v_listing.piece_id
    and user_id = v_listing.seller_id
    and availability = 'listed for sale';

  for v_target in
    select * from public.local_listings l
    where l.id = v_listing.id
       or (l.piece_id = v_listing.piece_id and l.status in ('live', 'reserved', 'handover arranged'))
    order by l.id
  loop
    if v_target.status <> 'withdrawn' then
      perform private.withdraw_listing(v_target.id);
    end if;

    insert into public.listing_report_decisions (listing_id, outcome, decided_by)
    values (v_target.id, p_outcome, p_decided_by)
    returning id into v_decision_id;

    update public.listing_reports
    set decision_id = v_decision_id
    where listing_id = v_target.id and decision_id is null;
  end loop;

  return p_outcome;
end;
$$;

revoke all on function
  public.list_listing_reports(boolean, integer, integer),
  public.decide_listing_report(uuid, text, uuid)
from public, anon, authenticated;

grant execute on function
  public.list_listing_reports(boolean, integer, integer),
  public.decide_listing_report(uuid, text, uuid)
to service_role;

-- =============================================================================
-- 4. What the seller sees
--
-- Both functions gain one value, which the live code ignores. A buyer who asks
-- for the private details always gets false.
-- =============================================================================

create or replace function public.list_my_listings(
  p_statuses text[] default null,
  p_limit integer default 48,
  p_offset integer default 0
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (
    select l.*, row_number() over (order by coalesce(l.listed_at, l.created_at) desc, l.id) as position
    from public.local_listings l
    where l.seller_id = (select auth.uid())
      and (p_statuses is null or l.status = any (p_statuses))
  ),
  page as (
    select
      m.position,
      m.id, m.piece_id, m.seller_id, m.status, m.ask_cents, m.currency, m.negotiable,
      m.title, m.brand, m.condition, m.description, m.category, m.subcategory, m.photo_uris,
      m.show_wear_count, m.wear_count_at_listing, m.size, m.suburb, m.listed_at, m.created_at,
      m.agreed_price_cents, m.sold_for_cents,
      private.removed_after_report(m.id) as removed_after_report
    from mine m
    order by m.position
    limit least(greatest(coalesce(p_limit, 48), 1), 200)
    offset greatest(coalesce(p_offset, 0), 0)
  )
  select jsonb_build_object(
    'total', (select count(*) from mine),
    'listings', (
      select coalesce(jsonb_agg(to_jsonb(p) - 'position' order by p.position), '[]'::jsonb)
      from page p
    )
  );
$$;

drop function if exists public.get_listing_private_details(uuid[]);

create function public.get_listing_private_details(p_listing_ids uuid[])
returns table (
  listing_id uuid,
  agreed_price_cents integer,
  sold_for_cents integer,
  wear_count_at_listing integer,
  removed_after_report boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    l.id,
    case when viewer.is_seller or viewer.is_holder then l.agreed_price_cents end,
    case when viewer.is_seller or viewer.is_holder then l.sold_for_cents end,
    case when viewer.is_seller or l.show_wear_count then l.wear_count_at_listing end,
    viewer.is_seller and private.removed_after_report(l.id)
  from public.local_listings l
  left join public.threads t
    on t.listing_id = l.id and t.seller_id = l.seller_id and t.buyer_id = auth.uid()
  cross join lateral (
    select
      l.seller_id = auth.uid() as is_seller,
      -- A sale made before this migration has no reserved_for_thread_id.
      t.id is not null and (
        l.reserved_for_thread_id = t.id or (l.status = 'sold' and t.state = 'completed')
      ) is true as is_holder
  ) viewer
  where l.id = any (p_listing_ids)
    and (
      viewer.is_seller
      or (
        (l.status = 'live' or t.id is not null)
        and not private.users_blocked(auth.uid(), l.seller_id)
      )
    );
$$;

revoke all on function public.get_listing_private_details(uuid[]) from public, anon, authenticated;
grant execute on function public.get_listing_private_details(uuid[]) to authenticated;

commit;
