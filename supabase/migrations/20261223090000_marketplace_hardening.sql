-- Local marketplace hardening.
-- Contract: docs/superpowers/specs/2026-12-23-local-marketplace-foundations-design.md
--
-- Before this migration, any signed-in user could mark another person's
-- listing as sold: a thread could name anybody as its seller, either person
-- could set both handover confirmations, and complete_handover() ran with
-- owner rights without checking its caller. This migration closes direct
-- writes to threads, messages, handovers and blocks. The functions below
-- become the only way in, and each one checks auth.uid().
--
-- Changes to existing rows, all in section 2:
--   * An active listing for a garment the seller does not own is withdrawn.
--   * When one garment has several active listings, the one that is furthest
--     along is kept and the others are withdrawn.
--   * Open threads on a listing withdrawn here are closed.
--   * When one thread has several active handovers, only the newest is kept,
--     because that is the only one the app has ever shown. An agreed plan
--     with a suggested change beside it only becomes possible here.
--   * Confirmations on unfinished handovers are reset, because either person
--     could have set both of them. The two people confirm again.
-- Photo paths are left alone. The new rule is a trigger that runs only when
-- photo_uris changes, so an old listing with a bad path can still be sold or
-- withdrawn. Buyers simply cannot open that photo.
--
-- Lock order everywhere is: pair of users, listing, thread, handover.

begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- =============================================================================
-- 1. Columns
-- =============================================================================

alter table public.local_listings
  add column if not exists title text,
  add column if not exists brand text,
  add column if not exists condition text
    check (condition is null or condition in ('new with tags', 'like new', 'good', 'worn')),
  add column if not exists agreed_price_cents integer
    check (agreed_price_cents is null or agreed_price_cents >= 0);

-- The first person to confirm may state the amount paid, and it has to be kept
-- until the second person confirms. This is a record, never a payment.
alter table public.handovers
  add column if not exists paid_cents integer
    check (paid_cents is null or paid_cents >= 0);

-- A key that the sender's app makes for each message, so that sending again
-- after a lost reply returns the first message instead of adding a second.
alter table public.messages add column if not exists idempotency_key uuid;

-- Deleting a garment used to delete its listings, and with them the thread,
-- messages and handover of a completed sale, which are the buyer's record too.
-- A listing now outlives its garment. The trigger in section 4 withdraws one
-- that is still on sale.
alter table public.local_listings alter column piece_id drop not null;
alter table public.local_listings drop constraint if exists local_listings_piece_id_fkey;
alter table public.local_listings
  add constraint local_listings_piece_id_fkey
  foreign key (piece_id) references public.garments(id) on delete set null;

-- =============================================================================
-- 2. Existing rows
-- =============================================================================

create temporary table hardening_withdrawn (listing_id uuid primary key) on commit drop;

insert into hardening_withdrawn (listing_id)
select l.id
from public.local_listings l
join public.garments g on g.id = l.piece_id
where l.status in ('live', 'reserved', 'handover arranged')
  and g.user_id <> l.seller_id;

insert into hardening_withdrawn (listing_id)
select ranked.id
from (
  select
    l.id,
    row_number() over (
      partition by l.piece_id
      order by
        case l.status when 'handover arranged' then 0 when 'reserved' then 1 else 2 end,
        (
          select min(case h.state when 'agreed' then 0 else 1 end)
          from public.threads t
          join public.handovers h on h.thread_id = t.id
          where t.listing_id = l.id and h.state in ('proposed', 'agreed')
        ) nulls last,
        (
          select max(t.last_message_at) from public.threads t
          where t.listing_id = l.id and t.state in ('open', 'handover arranged')
        ) desc nulls last,
        l.listed_at desc nulls last,
        l.id
    ) as position
  from public.local_listings l
  where l.status in ('live', 'reserved', 'handover arranged')
    and not exists (select 1 from hardening_withdrawn w where w.listing_id = l.id)
) ranked
where ranked.position > 1;

update public.handovers h
set state = 'cancelled'
from public.threads t
join hardening_withdrawn w on w.listing_id = t.listing_id
where h.thread_id = t.id and h.state in ('proposed', 'agreed');

update public.messages m
set offer_status = 'declined'
from public.threads t
join hardening_withdrawn w on w.listing_id = t.listing_id
where m.thread_id = t.id and m.kind = 'offer' and m.offer_status = 'pending';

update public.threads t
set state = 'declined'
from hardening_withdrawn w
where w.listing_id = t.listing_id and t.state in ('open', 'handover arranged');

update public.local_listings l
set status = 'withdrawn', reserved_for_thread_id = null
from hardening_withdrawn w
where w.listing_id = l.id;

update public.handovers h
set state = 'cancelled'
from (
  select id, row_number() over (partition by thread_id order by created_at desc, id) as position
  from public.handovers
  where state in ('proposed', 'agreed')
) ranked
where ranked.id = h.id and ranked.position > 1;

update public.handovers
set seller_confirmed = false, buyer_confirmed = false
where state in ('proposed', 'agreed') and (seller_confirmed or buyer_confirmed);

-- =============================================================================
-- 3. Indexes
-- =============================================================================

create unique index if not exists local_listings_one_active_per_piece_idx
  on public.local_listings (piece_id)
  where status in ('live', 'reserved', 'handover arranged');

-- An agreed plan can have one suggested change beside it, which leaves the
-- plan standing until the other person agrees to the change.
create unique index if not exists handovers_one_active_per_state_idx
  on public.handovers (thread_id, state)
  where state in ('proposed', 'agreed');

create unique index if not exists messages_idempotency_key_idx
  on public.messages (sender_id, idempotency_key)
  where idempotency_key is not null;

-- The storage policy looks a listing up by photo path.
create index if not exists local_listings_photo_uris_idx
  on public.local_listings using gin (photo_uris);

create index if not exists user_blocks_blocked_idx on public.user_blocks (blocked_id);

-- =============================================================================
-- 4. Private helpers
--
-- PostgREST does not expose this schema and API roles have no usage on it, so
-- nobody can call these directly. A policy can still use a helper, because a
-- policy resolves the function when it is created and checks only EXECUTE when
-- it runs. That is what stops a user asking "has this person blocked me?".
-- =============================================================================

create or replace function private.users_blocked(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = p_a and b.blocked_id = p_b)
       or (b.blocker_id = p_b and b.blocked_id = p_a)
  );
$$;

create or replace function private.viewer_is_blocked(p_other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.users_blocked(auth.uid(), p_other);
$$;

-- The path must sit in the seller's own folder even when an old row says
-- otherwise, so a listing can never open somebody else's photo.
create or replace function private.can_view_listing_photo(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.local_listings l
    where l.photo_uris @> array[p_name]
      and split_part(p_name, '/', 1) = l.seller_id::text
      and not private.users_blocked(auth.uid(), l.seller_id)
      and (
        l.status = 'live'
        or exists (
          select 1 from public.threads t
          where t.listing_id = l.id
            and t.seller_id = l.seller_id
            and t.buyer_id = auth.uid()
        )
      )
  );
$$;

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

drop trigger if exists trg_local_listings_check on public.local_listings;
create trigger trg_local_listings_check
before insert or update of piece_id, seller_id, photo_uris on public.local_listings
for each row execute function private.check_local_listing();

-- Locks the listing and then the thread. A caller who is not in the thread is
-- told that it does not exist. A thread that names the wrong seller, which was
-- possible before this migration, is treated the same way.
create or replace function private.lock_thread(p_thread_id uuid)
returns public.threads
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_listing_id uuid;
  v_seller_id uuid;
  v_thread public.threads;
begin
  select t.listing_id into v_listing_id
  from public.threads t
  where t.id = p_thread_id and v_uid in (t.buyer_id, t.seller_id);

  if v_listing_id is null then
    raise exception 'not_found';
  end if;

  select l.seller_id into v_seller_id
  from public.local_listings l where l.id = v_listing_id for update;

  select * into v_thread from public.threads t where t.id = p_thread_id for update;

  if v_thread.id is null
     or v_thread.seller_id is distinct from v_seller_id
     or v_thread.buyer_id = v_thread.seller_id then
    raise exception 'not_found';
  end if;

  return v_thread;
end;
$$;

-- A closed thread and a blocked pair give the same answer on purpose.
create or replace function private.require_open(p_thread public.threads)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_thread.state not in ('open', 'handover arranged')
     or private.users_blocked(p_thread.buyer_id, p_thread.seller_id) then
    raise exception 'conflict';
  end if;
end;
$$;

-- The caller must already hold the listing lock.
create or replace function private.require_available(p_thread public.threads)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.local_listings l
    where l.id = p_thread.listing_id
      and (
        (l.status = 'live' and l.reserved_for_thread_id is null)
        or (l.status in ('reserved', 'handover arranged') and l.reserved_for_thread_id = p_thread.id)
      )
  ) then
    raise exception 'conflict';
  end if;
end;
$$;

-- Notifications are written here because only the service role could insert a
-- row for another person before, and user requests no longer use that role.
create or replace function private.post_message(
  p_thread public.threads,
  p_sender uuid,
  p_kind text,
  p_body text,
  p_offer_cents integer default null,
  p_notify boolean default true,
  p_idempotency_key uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  -- clock_timestamp() keeps two messages from one transaction in order.
  v_now timestamptz := clock_timestamp();
begin
  insert into public.messages (
    thread_id, sender_id, kind, body, offer_cents, offer_status, sent_at, idempotency_key
  )
  values (
    p_thread.id, p_sender, p_kind, p_body, p_offer_cents,
    case when p_kind = 'offer' then 'pending' end, v_now, p_idempotency_key
  )
  returning id into v_id;

  update public.threads set last_message_at = v_now where id = p_thread.id;

  if p_notify then
    insert into public.app_notifications (user_id, kind, title, body, subject_kind, subject_id)
    values (
      case when p_sender = p_thread.buyer_id then p_thread.seller_id else p_thread.buyer_id end,
      case when p_kind = 'offer' then 'offer' else 'message' end,
      case when p_kind = 'offer' then 'New offer' else 'New message' end,
      case
        when p_kind <> 'offer' then p_body
        when p_offer_cents % 100 = 0 then 'Offered A$' || (p_offer_cents / 100)::text
        else 'Offered A$' || to_char(p_offer_cents / 100.0, 'FM99999999990.00')
      end,
      'thread',
      p_thread.id
    );
  end if;

  return v_id;
end;
$$;

-- Finds the message that an earlier attempt with this key sent, or null. The
-- caller must hold the thread or listing lock, so that a second attempt waits
-- for the first one. A key that comes back with different contents is a
-- mistake, and returning the first message would hide that the new one was lost.
create or replace function private.earlier_message(
  p_sender uuid,
  p_idempotency_key uuid,
  p_listing_id uuid,
  p_kind text,
  p_body text,
  p_offer_cents integer default null
)
returns public.messages
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_message public.messages;
begin
  if p_idempotency_key is null then
    return null;
  end if;

  select * into v_message from public.messages
  where sender_id = p_sender and idempotency_key = p_idempotency_key;

  if v_message.id is not null and (
    v_message.kind <> p_kind
    or v_message.body <> p_body
    or v_message.offer_cents is distinct from p_offer_cents
    or not exists (
      select 1 from public.threads t
      where t.id = v_message.thread_id and t.listing_id = p_listing_id
        and p_sender in (t.buyer_id, t.seller_id)
    )
  ) then
    raise exception 'conflict';
  end if;
  return v_message;
end;
$$;

-- Adds an offer in place of the sender's earlier one. The caller must hold the
-- listing and thread locks, and must have checked that the thread is open.
create or replace function private.post_offer(
  p_thread public.threads,
  p_sender uuid,
  p_body text,
  p_offer_cents integer,
  p_idempotency_key uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_available(p_thread);

  update public.messages
  set offer_status = 'withdrawn'
  where thread_id = p_thread.id and sender_id = p_sender
    and kind = 'offer' and offer_status = 'pending';

  return private.post_message(p_thread, p_sender, 'offer', p_body, p_offer_cents, true, p_idempotency_key);
end;
$$;

-- Puts a listing back on sale if this thread was holding it. An accepted offer
-- stops being binding at the same moment, so its status says so.
create or replace function private.release_reservation(p_thread public.threads)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.local_listings
  set status = 'live', reserved_for_thread_id = null, agreed_price_cents = null
  where id = p_thread.listing_id
    and reserved_for_thread_id = p_thread.id
    and status in ('reserved', 'handover arranged');

  update public.messages
  set offer_status = 'withdrawn'
  where thread_id = p_thread.id and kind = 'offer' and offer_status = 'accepted';
end;
$$;

-- Ends whatever is pending in a thread and sets its final state.
create or replace function private.close_thread(p_thread public.threads, p_state text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.handovers
  set state = 'cancelled'
  where thread_id = p_thread.id and state in ('proposed', 'agreed');

  update public.messages
  set offer_status = 'declined'
  where thread_id = p_thread.id and kind = 'offer' and offer_status = 'pending';

  update public.threads set state = p_state where id = p_thread.id;
end;
$$;

-- The message comes from the seller even when a buyer's confirmation caused
-- it, so the other buyers never learn who bought the piece.
create or replace function private.close_listing_threads(
  p_listing_id uuid,
  p_except_thread_id uuid,
  p_body text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_thread public.threads;
begin
  for v_thread in
    select t.* from public.threads t
    join public.local_listings l on l.id = t.listing_id and l.seller_id = t.seller_id
    where t.listing_id = p_listing_id
      and t.id is distinct from p_except_thread_id
      and t.state in ('open', 'handover arranged')
    order by t.id
    for update of t
  loop
    perform private.close_thread(v_thread, 'declined');
    perform private.post_message(v_thread, v_thread.seller_id, 'system', p_body);
  end loop;
end;
$$;

-- The caller must already hold the listing lock.
create or replace function private.withdraw_listing(p_listing_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.messages m
  set offer_status = 'withdrawn'
  from public.threads t
  where t.listing_id = p_listing_id and m.thread_id = t.id
    and m.kind = 'offer' and m.offer_status = 'accepted';

  update public.local_listings
  set status = 'withdrawn', reserved_for_thread_id = null, agreed_price_cents = null
  where id = p_listing_id;

  perform private.close_listing_threads(p_listing_id, null, 'This listing has been withdrawn.');
end;
$$;

create or replace function private.detach_listings_from_garment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_listing public.local_listings;
begin
  -- When an account is deleted the user row has already gone, the listings go
  -- with it, and a message from that user could not be stored.
  if not exists (select 1 from auth.users u where u.id = old.user_id) then
    return old;
  end if;

  for v_listing in
    select * from public.local_listings l where l.piece_id = old.id order by l.id for update
  loop
    if v_listing.status = 'draft' then
      delete from public.local_listings where id = v_listing.id;
    elsif v_listing.status in ('live', 'reserved', 'handover arranged') then
      perform private.withdraw_listing(v_listing.id);
    end if;
  end loop;

  return old;
end;
$$;

drop trigger if exists trg_garments_detach_listings on public.garments;
create trigger trg_garments_detach_listings
before delete on public.garments
for each row execute function private.detach_listings_from_garment();

-- Replaces public.complete_handover(). Only confirm_handover() calls it, with
-- the listing, thread and handover already locked and both people confirmed.
create or replace function private.complete_sale(p_thread public.threads, p_handover_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_piece_id uuid;
  v_title text;
begin
  update public.handovers
  set state = 'completed', completed_at = now()
  where id = p_handover_id and state = 'agreed' and seller_confirmed and buyer_confirmed;

  if not found then
    raise exception 'conflict';
  end if;

  update public.local_listings l
  set status = 'sold',
      sold_at = now(),
      reserved_for_thread_id = p_thread.id,
      sold_for_cents = coalesce(
        (select h.paid_cents from public.handovers h where h.id = p_handover_id),
        l.agreed_price_cents,
        l.ask_cents
      )
  where l.id = p_thread.listing_id
  returning l.piece_id, coalesce(nullif(l.title, ''), nullif(l.subcategory, ''), l.category)
  into v_piece_id, v_title;

  update public.messages
  set offer_status = 'withdrawn'
  where thread_id = p_thread.id and kind = 'offer' and offer_status = 'pending';

  update public.threads set state = 'completed' where id = p_thread.id;

  -- A soft archive keeps the wear history. The owner check means a listing
  -- can never archive somebody else's garment.
  update public.garments
  set archived_at = now(), archive_reason = 'sold locally', availability = 'wearable'
  where id = v_piece_id and user_id = p_thread.seller_id and archived_at is null;

  perform private.close_listing_threads(p_thread.listing_id, p_thread.id, 'This piece has sold.');

  insert into public.app_notifications (user_id, kind, title, body, subject_kind, subject_id)
  values (p_thread.seller_id, 'sold', 'Item sold', v_title || ' sold locally.', 'listing', p_thread.listing_id);
end;
$$;

drop function if exists public.complete_handover(uuid);

-- =============================================================================
-- 5. Threads and messages
-- =============================================================================

-- With an offer, the thread and the offer appear together or not at all, and
-- the message is the note on that offer, which may be empty.
create or replace function public.start_thread(
  p_listing_id uuid,
  p_message text,
  p_offer_cents integer default null,
  p_idempotency_key uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_body text := btrim(coalesce(p_message, ''), E' \t\r\n');
  v_listing public.local_listings;
  v_thread public.threads;
  v_earlier public.messages;
begin
  if v_uid is null then
    raise exception 'forbidden';
  end if;
  if char_length(v_body) > 2000 or p_offer_cents < 0 or (v_body = '' and p_offer_cents is null) then
    raise exception 'invalid';
  end if;

  select * into v_listing from public.local_listings where id = p_listing_id;
  if v_listing.id is null or (v_listing.status = 'draft' and v_listing.seller_id <> v_uid) then
    raise exception 'not_found';
  end if;
  if v_listing.seller_id = v_uid then
    raise exception 'forbidden';
  end if;

  -- block_user() takes the same lock, so a thread cannot slip past a block.
  perform private.lock_pair(v_uid, v_listing.seller_id);

  -- This comes before the checks below, because the first attempt passed them.
  v_earlier := private.earlier_message(
    v_uid, p_idempotency_key, p_listing_id,
    case when p_offer_cents is null then 'text' else 'offer' end, v_body, p_offer_cents
  );
  if v_earlier.id is not null then
    return v_earlier.thread_id;
  end if;

  if private.users_blocked(v_uid, v_listing.seller_id) then
    raise exception 'not_found';
  end if;

  select * into v_listing from public.local_listings where id = p_listing_id for update;
  if v_listing.id is null then
    raise exception 'not_found';
  end if;

  select * into v_thread from public.threads
  where listing_id = p_listing_id and buyer_id = v_uid
  for update;

  if v_thread.id is null then
    if v_listing.status <> 'live' then
      raise exception 'conflict';
    end if;
    insert into public.threads (listing_id, buyer_id, seller_id)
    values (p_listing_id, v_uid, v_listing.seller_id)
    returning * into v_thread;
  elsif v_thread.seller_id <> v_listing.seller_id then
    raise exception 'conflict';
  elsif v_thread.state in ('open', 'handover arranged') then
    if v_listing.status not in ('live', 'reserved', 'handover arranged') then
      raise exception 'conflict';
    end if;
  elsif v_thread.state in ('declined', 'expired', 'blocked') and v_listing.status = 'live' then
    -- The pair is not blocked now, so an old conversation can start again.
    update public.threads set state = 'open' where id = v_thread.id;
  else
    raise exception 'conflict';
  end if;

  if p_offer_cents is null then
    perform private.post_message(v_thread, v_uid, 'text', v_body, null, true, p_idempotency_key);
  else
    perform private.post_offer(v_thread, v_uid, v_body, p_offer_cents, p_idempotency_key);
  end if;
  return v_thread.id;
end;
$$;

create or replace function private.lock_pair(p_a uuid, p_b uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  select pg_advisory_xact_lock(
    hashtextextended(least(p_a, p_b)::text || greatest(p_a, p_b)::text, 0)
  );
$$;

-- A finished sale stays open for conversation, as it was before.
create or replace function public.send_thread_message(
  p_thread_id uuid,
  p_body text,
  p_idempotency_key uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_body text := btrim(coalesce(p_body, ''), E' \t\r\n');
  v_thread public.threads;
  v_earlier public.messages;
begin
  if char_length(v_body) not between 1 and 2000 then
    raise exception 'invalid';
  end if;

  v_thread := private.lock_thread(p_thread_id);
  v_earlier := private.earlier_message(
    auth.uid(), p_idempotency_key, v_thread.listing_id, 'text', v_body
  );
  if v_earlier.id is not null then
    if v_earlier.thread_id <> p_thread_id then
      raise exception 'conflict';
    end if;
    return v_earlier.id;
  end if;

  if v_thread.state not in ('open', 'handover arranged', 'completed')
     or private.users_blocked(v_thread.buyer_id, v_thread.seller_id) then
    raise exception 'conflict';
  end if;

  return private.post_message(v_thread, auth.uid(), 'text', v_body, null, true, p_idempotency_key);
end;
$$;

create or replace function public.mark_thread_read(p_thread_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_count integer;
begin
  if not exists (
    select 1 from public.threads t
    where t.id = p_thread_id and v_uid in (t.buyer_id, t.seller_id)
  ) then
    raise exception 'not_found';
  end if;

  update public.messages
  set read_at = now()
  where thread_id = p_thread_id and sender_id <> v_uid and read_at is null;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- =============================================================================
-- 6. Offers
-- =============================================================================

create or replace function public.make_offer(
  p_thread_id uuid,
  p_offer_cents integer,
  p_body text,
  p_idempotency_key uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_body text := btrim(coalesce(p_body, ''), E' \t\r\n');
  v_thread public.threads;
  v_earlier public.messages;
begin
  if p_offer_cents is null or p_offer_cents < 0 or char_length(v_body) > 2000 then
    raise exception 'invalid';
  end if;

  v_thread := private.lock_thread(p_thread_id);
  v_earlier := private.earlier_message(
    v_uid, p_idempotency_key, v_thread.listing_id, 'offer', v_body, p_offer_cents
  );
  if v_earlier.id is not null then
    if v_earlier.thread_id <> p_thread_id then
      raise exception 'conflict';
    end if;
    return v_earlier.id;
  end if;

  perform private.require_open(v_thread);
  return private.post_offer(v_thread, v_uid, v_body, p_offer_cents, p_idempotency_key);
end;
$$;

create or replace function public.respond_to_offer(p_message_id uuid, p_response text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_thread public.threads;
  v_offer public.messages;
begin
  if p_response is null or p_response not in ('accept', 'decline') then
    raise exception 'invalid';
  end if;

  select * into v_offer from public.messages where id = p_message_id and kind = 'offer';
  if v_offer.id is null then
    raise exception 'not_found';
  end if;

  v_thread := private.lock_thread(v_offer.thread_id);
  if v_offer.sender_id = v_uid then
    raise exception 'forbidden';
  end if;
  perform private.require_open(v_thread);

  -- The first read was not locked, so the status is read again.
  select * into v_offer from public.messages where id = p_message_id for update;
  if v_offer.offer_status is distinct from 'pending' or v_offer.offer_cents is null then
    raise exception 'conflict';
  end if;

  if p_response = 'decline' then
    update public.messages set offer_status = 'declined' where id = p_message_id;
    perform private.post_message(v_thread, v_uid, 'system', 'offer declined');
    return;
  end if;

  perform private.require_available(v_thread);

  -- One price stands at a time, so every other offer in this thread lapses.
  update public.messages
  set offer_status = 'withdrawn'
  where thread_id = v_thread.id and kind = 'offer'
    and offer_status in ('pending', 'accepted') and id <> p_message_id;
  update public.messages set offer_status = 'accepted' where id = p_message_id;

  update public.local_listings
  set status = case when status = 'handover arranged' then status else 'reserved' end,
      reserved_for_thread_id = v_thread.id,
      agreed_price_cents = v_offer.offer_cents
  where id = v_thread.listing_id;

  perform private.post_message(v_thread, v_uid, 'system', 'offer accepted');
end;
$$;

create or replace function public.withdraw_offer(p_message_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_thread public.threads;
  v_offer public.messages;
begin
  select * into v_offer from public.messages where id = p_message_id and kind = 'offer';
  if v_offer.id is null then
    raise exception 'not_found';
  end if;

  v_thread := private.lock_thread(v_offer.thread_id);
  if v_offer.sender_id <> v_uid then
    raise exception 'forbidden';
  end if;
  perform private.require_open(v_thread);

  update public.messages
  set offer_status = 'withdrawn'
  where id = p_message_id and offer_status = 'pending';
  if not found then
    raise exception 'conflict';
  end if;

  perform private.post_message(v_thread, v_uid, 'system', 'offer withdrawn');
end;
$$;

-- =============================================================================
-- 7. Handovers
-- =============================================================================

-- The caller must hold the listing and thread locks, and must have decided
-- that a new proposal is allowed.
create or replace function private.add_proposal(
  p_thread public.threads,
  p_place_name text,
  p_place_suburb text,
  p_place_note text,
  p_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := btrim(coalesce(p_place_name, ''), E' \t\r\n');
  v_suburb text := btrim(coalesce(p_place_suburb, ''), E' \t\r\n');
  v_note text := nullif(btrim(coalesce(p_place_note, ''), E' \t\r\n'), '');
  v_id uuid;
begin
  if char_length(v_name) not between 1 and 160
     or char_length(v_suburb) not between 1 and 120
     or char_length(v_note) > 500
     or p_at is null or not isfinite(p_at) or p_at <= now() then
    raise exception 'invalid';
  end if;

  insert into public.handovers (thread_id, place_name, place_suburb, place_note, at, proposed_by)
  values (p_thread.id, v_name, v_suburb, v_note, p_at, v_uid)
  returning id into v_id;

  perform private.post_message(
    p_thread, v_uid, 'handover proposal',
    v_name || ', ' || v_suburb || ' at '
      || to_char(p_at at time zone 'Australia/Adelaide', 'FMDy FMDD Mon YYYY, FMHH12:MI am')
  );
  return v_id;
end;
$$;

-- Starts the first plan. reschedule_handover() changes one that already exists.
create or replace function public.propose_handover(
  p_thread_id uuid,
  p_place_name text,
  p_place_suburb text,
  p_place_note text,
  p_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_thread public.threads;
begin
  v_thread := private.lock_thread(p_thread_id);
  perform private.require_open(v_thread);
  perform private.require_available(v_thread);

  if exists (
    select 1 from public.handovers h
    where h.thread_id = p_thread_id and h.state in ('proposed', 'agreed')
  ) then
    raise exception 'conflict';
  end if;

  return private.add_proposal(v_thread, p_place_name, p_place_suburb, p_place_note, p_at);
end;
$$;

-- Finds the thread for a handover, then takes every lock in order.
create or replace function private.lock_handover(p_handover_id uuid)
returns public.handovers
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_handover public.handovers;
begin
  select * into v_handover from public.handovers where id = p_handover_id;
  if v_handover.id is null then
    raise exception 'not_found';
  end if;

  perform private.lock_thread(v_handover.thread_id);
  select * into v_handover from public.handovers where id = p_handover_id for update;
  return v_handover;
end;
$$;

-- Suggests a different time or place in one step. A proposal that nobody has
-- agreed to is replaced. An agreed plan stands, and keeps holding the piece,
-- until the other person agrees to the change. The caller names the plan they
-- saw, so a change that arrived in the meantime is never replaced unseen.
create or replace function public.reschedule_handover(
  p_handover_id uuid,
  p_place_name text,
  p_place_suburb text,
  p_place_note text,
  p_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_handover public.handovers;
  v_thread public.threads;
begin
  v_handover := private.lock_handover(p_handover_id);
  select * into v_thread from public.threads where id = v_handover.thread_id;

  perform private.require_open(v_thread);
  perform private.require_available(v_thread);

  if v_handover.state = 'proposed' then
    update public.handovers set state = 'cancelled' where id = p_handover_id;
  elsif v_handover.state <> 'agreed'
     -- The meeting has happened once somebody confirms it.
     or v_handover.seller_confirmed
     or v_handover.buyer_confirmed
     or exists (
       select 1 from public.handovers h
       where h.thread_id = v_thread.id and h.state = 'proposed'
     ) then
    raise exception 'conflict';
  end if;

  return private.add_proposal(v_thread, p_place_name, p_place_suburb, p_place_note, p_at);
end;
$$;

-- Declining a suggested change leaves an agreed plan as it was.
create or replace function public.respond_to_handover(p_handover_id uuid, p_response text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_handover public.handovers;
  v_thread public.threads;
begin
  if p_response is null or p_response not in ('agree', 'decline') then
    raise exception 'invalid';
  end if;

  v_handover := private.lock_handover(p_handover_id);
  select * into v_thread from public.threads where id = v_handover.thread_id;

  if v_handover.proposed_by = v_uid then
    raise exception 'forbidden';
  end if;
  perform private.require_open(v_thread);
  if v_handover.state <> 'proposed' then
    raise exception 'conflict';
  end if;

  -- Declining a time or place does not undo an accepted offer.
  if p_response = 'decline' then
    update public.handovers set state = 'cancelled' where id = p_handover_id;
    perform private.post_message(v_thread, v_uid, 'system', 'handover declined');
    return;
  end if;

  if v_handover.at <= now() then
    raise exception 'conflict';
  end if;
  perform private.require_available(v_thread);

  -- An agreed plan gives way in the same transaction, so the hold never lapses.
  update public.handovers set state = 'cancelled'
  where thread_id = v_thread.id and state = 'agreed';
  update public.handovers set state = 'agreed' where id = p_handover_id;
  update public.threads set state = 'handover arranged' where id = v_thread.id;
  update public.local_listings
  set status = 'handover arranged', reserved_for_thread_id = v_thread.id
  where id = v_thread.listing_id;

  perform private.post_message(v_thread, v_uid, 'system', 'handover agreed');
end;
$$;

-- People often only need a new time, so an accepted offer keeps the listing
-- reserved for the same buyer. release_reservation() ends it for good. With no
-- accepted offer, the handover was the only thing holding the listing. Taking
-- back a suggested change leaves the agreed plan, while cancelling the plan
-- ends any suggested change with it.
create or replace function public.cancel_handover(p_handover_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_handover public.handovers;
  v_thread public.threads;
begin
  v_handover := private.lock_handover(p_handover_id);
  select * into v_thread from public.threads where id = v_handover.thread_id;

  perform private.require_open(v_thread);
  if v_handover.state not in ('proposed', 'agreed') then
    raise exception 'conflict';
  end if;

  if v_handover.state = 'proposed' and exists (
    select 1 from public.handovers h
    where h.thread_id = v_thread.id and h.state = 'agreed'
  ) then
    update public.handovers set state = 'cancelled' where id = p_handover_id;
    perform private.post_message(v_thread, auth.uid(), 'system', 'suggested change withdrawn');
    return;
  end if;

  update public.handovers set state = 'cancelled'
  where thread_id = v_thread.id and state in ('proposed', 'agreed');
  update public.threads set state = 'open' where id = v_thread.id;

  update public.local_listings
  set status = 'reserved'
  where id = v_thread.listing_id
    and reserved_for_thread_id = v_thread.id
    and agreed_price_cents is not null;
  if not found then
    perform private.release_reservation(v_thread);
  end if;

  perform private.post_message(v_thread, auth.uid(), 'system', 'handover cancelled');
end;
$$;

-- Once either person has confirmed that the handover took place, the two
-- accounts disagree, so a no-show is not recorded against anybody.
create or replace function public.report_no_show(p_handover_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_handover public.handovers;
  v_thread public.threads;
begin
  v_handover := private.lock_handover(p_handover_id);
  select * into v_thread from public.threads where id = v_handover.thread_id;

  perform private.require_open(v_thread);
  if v_handover.state <> 'agreed'
     or v_handover.at > now()
     or v_handover.seller_confirmed
     or v_handover.buyer_confirmed then
    raise exception 'conflict';
  end if;

  update public.handovers
  set state = 'missed',
      no_show_by = case when v_uid = v_thread.buyer_id then v_thread.seller_id else v_thread.buyer_id end,
      no_show_reported_at = now()
  where id = p_handover_id;
  update public.handovers set state = 'cancelled'
  where thread_id = v_thread.id and state = 'proposed';
  update public.threads set state = 'open' where id = v_thread.id;
  perform private.release_reservation(v_thread);
  perform private.post_message(v_thread, v_uid, 'system', 'no-show reported');
end;
$$;

-- Each person can set only their own confirmation. When both state an amount
-- and the amounts differ, neither is trusted and the agreed price is used.
create or replace function public.confirm_handover(
  p_handover_id uuid,
  p_payment_method text,
  p_paid_cents integer
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_handover public.handovers;
  v_thread public.threads;
  v_is_buyer boolean;
begin
  if p_payment_method is not null and p_payment_method not in ('cash', 'payid', 'bank transfer') then
    raise exception 'invalid';
  end if;
  if p_paid_cents < 0 then
    raise exception 'invalid';
  end if;

  v_handover := private.lock_handover(p_handover_id);
  if v_handover.state = 'completed' then
    return 'completed';
  end if;

  select * into v_thread from public.threads where id = v_handover.thread_id;
  perform private.require_open(v_thread);
  if v_handover.state <> 'agreed' then
    raise exception 'conflict';
  end if;
  perform private.require_available(v_thread);

  v_is_buyer := v_uid = v_thread.buyer_id;
  if (v_is_buyer and v_handover.buyer_confirmed) or (not v_is_buyer and v_handover.seller_confirmed) then
    return v_handover.state;
  end if;

  update public.handovers
  set buyer_confirmed = buyer_confirmed or v_is_buyer,
      seller_confirmed = seller_confirmed or not v_is_buyer,
      payment_method = coalesce(payment_method, p_payment_method),
      paid_cents = case when paid_cents <> p_paid_cents then null else coalesce(paid_cents, p_paid_cents) end
  where id = p_handover_id
  returning * into v_handover;

  -- The meeting has happened, so a suggested change no longer means anything.
  update public.handovers set state = 'cancelled'
  where thread_id = v_thread.id and state = 'proposed';

  if v_handover.buyer_confirmed and v_handover.seller_confirmed then
    -- The seller gets the "sold" notification instead of a message one.
    perform private.post_message(v_thread, v_uid, 'system', 'handover completed', null, not v_is_buyer);
    perform private.complete_sale(v_thread, p_handover_id);
    return 'completed';
  end if;

  -- A handover agreed before this migration did not reserve its listing.
  update public.local_listings
  set status = 'handover arranged', reserved_for_thread_id = v_thread.id
  where id = v_thread.listing_id;

  perform private.post_message(v_thread, v_uid, 'system', 'handover confirmed');
  return v_handover.state;
end;
$$;

-- =============================================================================
-- 8. Listings
-- =============================================================================

create or replace function public.withdraw_local_listing(p_listing_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_listing public.local_listings;
begin
  select * into v_listing from public.local_listings where id = p_listing_id for update;

  if v_listing.id is null then
    raise exception 'not_found';
  end if;
  if v_listing.seller_id is distinct from v_uid then
    if v_listing.status = 'live' and not private.users_blocked(v_uid, v_listing.seller_id) then
      raise exception 'forbidden';
    end if;
    raise exception 'not_found';
  end if;
  if v_listing.status = 'sold' then
    raise exception 'conflict';
  end if;
  if v_listing.status = 'withdrawn' then
    return;
  end if;

  update public.garments
  set availability = 'wearable'
  where id = v_listing.piece_id and user_id = v_uid and availability = 'listed for sale';

  perform private.withdraw_listing(p_listing_id);
end;
$$;

-- Ends a reservation that has no agreed handover, for example when a buyer has
-- gone quiet after an offer was accepted. An open proposal ends too, because
-- agreeing to it later would reserve the listing again.
create or replace function public.release_reservation(p_thread_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_thread public.threads;
begin
  v_thread := private.lock_thread(p_thread_id);
  perform private.require_open(v_thread);

  if not exists (
    select 1 from public.local_listings l
    where l.id = v_thread.listing_id
      and l.reserved_for_thread_id = p_thread_id
      and l.status in ('reserved', 'handover arranged')
  ) or exists (
    select 1 from public.handovers h
    where h.thread_id = p_thread_id and h.state = 'agreed'
  ) then
    raise exception 'conflict';
  end if;

  update public.handovers set state = 'cancelled'
  where thread_id = p_thread_id and state = 'proposed';
  update public.threads set state = 'open' where id = p_thread_id;
  perform private.release_reservation(v_thread);
  perform private.post_message(v_thread, auth.uid(), 'system', 'reservation released');
end;
$$;

-- API roles cannot select these three columns, because a column privilege
-- cannot depend on the row. The caller gets a row for each listing they can
-- see, and null where a value is not theirs to know.
create or replace function public.get_listing_private_details(p_listing_ids uuid[])
returns table (
  listing_id uuid,
  agreed_price_cents integer,
  sold_for_cents integer,
  wear_count_at_listing integer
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
    case when viewer.is_seller or l.show_wear_count then l.wear_count_at_listing end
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

-- Mirrors Suburb.normalise() in the Python API, so that "Norwood SA" and
-- "norwood" are counted and chosen as one suburb.
create or replace function private.suburb_key(p_suburb text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(regexp_replace(
    lower(regexp_replace(btrim(p_suburb), '\s+', ' ', 'g')),
    ',?\s*\y(sa|south australia)$', ''
  ));
$$;

-- The arguments and the result change, so the old function is dropped first. It
-- now runs with owner rights because lat and lng are no longer readable by API
-- roles, which means it has to apply the block rule itself. Listings store a
-- suburb centroid, and that is the point returned.
--
-- One JSON object holds a page of listings, the total for every filter, and a
-- count for each suburb. The suburb counts ignore the chosen suburb and the
-- page, so that the map stays complete. PostgREST cuts a set of rows off at
-- 1,000, which would make any count taken from rows wrong.
drop function if exists public.nearby_listings(numeric, numeric, numeric, integer, text);

create or replace function public.nearby_listings(
  viewer_lat numeric,
  viewer_lng numeric,
  radius_km numeric default 30,
  max_price_cents integer default null,
  sort_key text default 'closest',
  category_filter text default null,
  size_filter text default null,
  suburb_filter text default null,
  page_limit integer default 48,
  page_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_category text := lower(nullif(btrim(category_filter), ''));
  v_size text := lower(nullif(btrim(size_filter), ''));
  v_suburb text := nullif(private.suburb_key(suburb_filter), '');
  v_limit integer := least(greatest(coalesce(page_limit, 48), 1), 200);
  v_offset integer := greatest(coalesce(page_offset, 0), 0);
  -- The smallest box around the circle, with a little room for rounding. It
  -- lets the index on lat and lng discard most rows before any trigonometry.
  v_reach double precision := radius_km / 6371.0;
  v_lat_margin numeric := degrees(v_reach) + 0.0001;
  v_lng_ratio double precision := sin(least(v_reach, pi() / 2)) / greatest(cos(radians(viewer_lat)), 1e-9);
  v_lng_margin numeric := case when v_lng_ratio < 1 then degrees(asin(v_lng_ratio)) + 0.0001 else 360 end;
  v_result jsonb;
begin
  with matches as materialized (
    select c.id, c.suburb, c.ask_cents, c.listed_at, c.km
    from (
      select
        l.id, l.suburb, l.ask_cents, l.listed_at, l.seller_id,
        6371 * acos(
          least(1, greatest(-1,
            cos(radians(viewer_lat)) * cos(radians(l.lat)) *
              cos(radians(l.lng) - radians(viewer_lng)) +
            sin(radians(viewer_lat)) * sin(radians(l.lat))
          ))
        ) as km
      from public.local_listings l
      where l.status = 'live'
        and l.lat between viewer_lat - v_lat_margin and viewer_lat + v_lat_margin
        and l.lng between viewer_lng - v_lng_margin and viewer_lng + v_lng_margin
        and (max_price_cents is null or l.ask_cents <= max_price_cents)
        and (v_category is null or lower(btrim(l.category)) = v_category)
        and (v_size is null or lower(btrim(l.size)) = v_size)
    ) c
    where c.km <= radius_km
      and v_uid is not null
      and not private.users_blocked(v_uid, c.seller_id)
  ),
  places as materialized (
    select m.suburb, private.suburb_key(m.suburb) as suburb_key, count(*) as matching
    from matches m
    group by m.suburb
  ),
  -- The ID settles every tie, so that pages never repeat or skip a listing.
  page as (
    select
      m.id, m.km,
      row_number() over (
        order by
          case when sort_key = 'newest' then m.listed_at end desc nulls last,
          case when sort_key = 'price' then m.ask_cents end asc,
          m.km asc,
          m.id
      ) as position
    from matches m
    join places p on p.suburb = m.suburb
    where v_suburb is null or p.suburb_key = v_suburb
    order by position
    limit v_limit offset v_offset
  ),
  listings as (
    select
      page.position,
      l.id, l.piece_id, l.seller_id, l.status, l.ask_cents, l.currency, l.negotiable,
      coalesce(nullif(l.title, ''), nullif(l.subcategory, ''), l.category) as title,
      l.brand, l.condition, l.description, l.category, l.subcategory, l.photo_uris,
      l.show_wear_count,
      -- The seller asked for this number to stay hidden.
      case when l.show_wear_count or l.seller_id = v_uid then l.wear_count_at_listing end
        as wear_count_at_listing,
      l.size, l.suburb,
      round(page.km::numeric, 2) as distance_km,
      l.views, l.saves, l.listed_at, l.created_at
    from page
    join public.local_listings l on l.id = page.id
  )
  select jsonb_build_object(
    'total', (
      select coalesce(sum(p.matching), 0) from places p
      where v_suburb is null or p.suburb_key = v_suburb
    ),
    'suburbs', (
      select coalesce(
        jsonb_agg(jsonb_build_object('suburb', s.suburb_key, 'count', s.matching)
          order by s.matching desc, s.suburb_key),
        '[]'::jsonb
      )
      from (
        select p.suburb_key, sum(p.matching) as matching from places p group by p.suburb_key
      ) s
    ),
    'listings', (
      select coalesce(jsonb_agg(to_jsonb(r) - 'position' order by r.position), '[]'::jsonb)
      from listings r
    )
  ) into v_result;

  return v_result;
end;
$$;

-- p_brand sorts rather than filters, so the caller can still fall back to the
-- whole category. Dates are whole days and nothing identifies a listing.
-- One page of the caller's own listings in any state, newest first. The seller
-- may know every value here, which API roles cannot select from the table.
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
      m.agreed_price_cents, m.sold_for_cents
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

create or replace function public.price_comparables(p_category text, p_subcategory text, p_brand text)
returns table (kind text, price_cents integer, brand text, condition text, listed_on date)
language sql
stable
security definer
set search_path = ''
as $$
  with comparable as (
    select
      case when l.status = 'sold' then 'sold' else 'asking' end as kind,
      case when l.status = 'sold' then l.sold_for_cents else l.ask_cents end as price_cents,
      l.brand,
      l.condition,
      coalesce(l.listed_at, l.created_at)::date as listed_on
    from public.local_listings l
    where l.status in ('live', 'reserved', 'handover arranged', 'sold')
      and l.currency = 'AUD'
      and l.seller_id <> auth.uid()
      and lower(l.category) = lower(p_category)
      and (nullif(p_subcategory, '') is null or lower(l.subcategory) = lower(p_subcategory))
  ),
  ranked as (
    select c.*, row_number() over (
      partition by c.kind
      order by (lower(c.brand) = lower(p_brand)) desc nulls last, c.listed_on desc, c.price_cents
    ) as position
    from comparable c
    where c.price_cents > 0
  )
  select r.kind, r.price_cents, r.brand, r.condition, r.listed_on
  from ranked r
  where r.position <= 200
  order by r.kind, r.position;
$$;

-- =============================================================================
-- 9. People
-- =============================================================================

create or replace function public.block_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_listing_id uuid;
  v_thread public.threads;
begin
  if v_uid is null then
    raise exception 'forbidden';
  end if;
  if p_user_id is null or p_user_id = v_uid then
    raise exception 'invalid';
  end if;
  if not exists (select 1 from auth.users u where u.id = p_user_id) then
    raise exception 'not_found';
  end if;

  perform private.lock_pair(v_uid, p_user_id);

  insert into public.user_blocks (blocker_id, blocked_id)
  values (v_uid, p_user_id)
  on conflict (blocker_id, blocked_id) do nothing;

  for v_listing_id in
    select distinct t.listing_id from public.threads t
    where (t.buyer_id = v_uid and t.seller_id = p_user_id)
       or (t.buyer_id = p_user_id and t.seller_id = v_uid)
    order by t.listing_id
  loop
    perform 1 from public.local_listings l where l.id = v_listing_id for update;

    for v_thread in
      select * from public.threads t
      where t.listing_id = v_listing_id
        and t.state in ('open', 'handover arranged')
        and ((t.buyer_id = v_uid and t.seller_id = p_user_id)
          or (t.buyer_id = p_user_id and t.seller_id = v_uid))
      for update
    loop
      perform private.release_reservation(v_thread);
      perform private.close_thread(v_thread, 'blocked');
    end loop;
  end loop;
end;
$$;

-- Threads stay closed. start_thread() can reopen one if neither person has a
-- block in place.
create or replace function public.unblock_user(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.user_blocks where blocker_id = auth.uid() and blocked_id = p_user_id;
$$;

create or replace function public.list_my_threads()
returns table (
  id uuid,
  listing_id uuid,
  listing_title text,
  listing_photo text,
  listing_status text,
  ask_cents integer,
  state text,
  counterpart_id uuid,
  counterpart_name text,
  my_role text,
  last_message_body text,
  last_message_at timestamptz,
  unread_count integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    t.id,
    t.listing_id,
    coalesce(nullif(l.title, ''), nullif(l.subcategory, ''), l.category),
    l.photo_uris[1],
    l.status,
    l.ask_cents,
    t.state,
    other.id,
    p.local_name,
    case when t.buyer_id = auth.uid() then 'buyer' else 'seller' end,
    latest.body,
    t.last_message_at,
    (
      select count(*)::integer from public.messages m
      where m.thread_id = t.id and m.sender_id <> auth.uid() and m.read_at is null
    )
  from public.threads t
  join public.local_listings l on l.id = t.listing_id and l.seller_id = t.seller_id
  cross join lateral (
    select case when t.buyer_id = auth.uid() then t.seller_id else t.buyer_id end as id
  ) other
  left join public.profiles p on p.user_id = other.id
  left join lateral (
    select m.body from public.messages m
    where m.thread_id = t.id
    order by m.sent_at desc, m.id desc
    limit 1
  ) latest on true
  where auth.uid() in (t.buyer_id, t.seller_id)
  order by t.last_message_at desc, t.id;
$$;

-- Returns no row for a stranger with nothing on sale, for an unknown ID and for
-- a blocked pair, so the three cannot be told apart.
create or replace function public.get_public_seller(p_user_id uuid)
returns table (
  user_id uuid,
  local_name text,
  suburb text,
  completed_handovers integer,
  no_shows integer,
  member_since date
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
    u.created_at::date
  from auth.users u
  left join public.profiles p on p.user_id = u.id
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

-- =============================================================================
-- 10. Policies and privileges
-- =============================================================================

drop policy if exists profiles_select_via_live_listing on public.profiles;

drop policy if exists local_listings_select_live_or_own on public.local_listings;
create policy local_listings_select_live_or_own on public.local_listings
for select to authenticated using (
  seller_id = (select auth.uid())
  or (
    (
      status = 'live'
      or exists (
        select 1 from public.threads t
        where t.listing_id = local_listings.id
          and t.seller_id = local_listings.seller_id
          and t.buyer_id = (select auth.uid())
      )
    )
    and not private.viewer_is_blocked(seller_id)
  )
);

drop policy if exists local_listings_insert_own on public.local_listings;
create policy local_listings_insert_own on public.local_listings
for insert to authenticated with check (
  seller_id = (select auth.uid()) and status in ('draft', 'live')
);

-- A reserved or sold listing has another person relying on it.
drop policy if exists local_listings_update_own on public.local_listings;
create policy local_listings_update_own on public.local_listings
for update to authenticated
using (seller_id = (select auth.uid()) and status in ('draft', 'live'))
with check (seller_id = (select auth.uid()) and status in ('draft', 'live'));

-- Deleting a listing would delete its threads and handovers with it, which
-- would erase another person's messages and a recorded no-show.
drop policy if exists local_listings_delete_own on public.local_listings;
create policy local_listings_delete_own on public.local_listings
for delete to authenticated using (seller_id = (select auth.uid()) and status = 'draft');

-- Column privileges cannot subtract from a table privilege, so the table
-- privilege goes and every readable column is listed. A column added later
-- needs its own grant, and "select *" fails for API roles by design. The
-- coordinates are never readable. get_listing_private_details() gives the
-- agreed price, sold price and wear count to the people entitled to them.
revoke all on table public.local_listings from anon, authenticated;

grant select (
  id, piece_id, seller_id, status, ask_cents, currency, negotiable,
  title, brand, condition, description, category, subcategory, photo_uris, show_wear_count,
  size, suburb, views, saves, listed_at, reserved_for_thread_id, sold_at, blocked_reason, photos_required, created_at, updated_at
) on public.local_listings to authenticated;

grant insert (
  id, piece_id, seller_id, status, ask_cents, currency, negotiable, title, brand, condition,
  description, category, subcategory, photo_uris, show_wear_count, wear_count_at_listing,
  size, suburb, lat, lng, listed_at, blocked_reason, photos_required
) on public.local_listings to authenticated;

grant update (
  ask_cents, negotiable, title, brand, condition, description, photo_uris, show_wear_count, size
) on public.local_listings to authenticated;

grant delete on public.local_listings to authenticated;

drop policy if exists threads_insert_buyer on public.threads;
drop policy if exists threads_update_participant on public.threads;
drop policy if exists messages_insert_participant on public.messages;
drop policy if exists messages_update_participant on public.messages;
drop policy if exists handovers_insert_participant on public.handovers;
drop policy if exists handovers_update_participant on public.handovers;
drop policy if exists user_blocks_insert_own on public.user_blocks;
drop policy if exists user_blocks_delete_own on public.user_blocks;

-- Select stays with authenticated, because Realtime checks it for each
-- subscriber before it sends a new message.
revoke all on table public.threads, public.messages, public.handovers, public.user_blocks
  from anon, authenticated;
grant select on table public.threads, public.messages, public.handovers, public.user_blocks
  to authenticated;

drop policy if exists wear_events_insert_own on public.wear_events;
create policy wear_events_insert_own on public.wear_events
for insert with check (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.garments g
    where g.id = wear_events.garment_id and g.user_id = (select auth.uid())
  )
);

-- Without the same check here, an update could move an event to another
-- person's garment after a valid insert.
drop policy if exists wear_events_update_own on public.wear_events;
create policy wear_events_update_own on public.wear_events
for update using ((select auth.uid()) = user_id)
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.garments g
    where g.id = wear_events.garment_id and g.user_id = (select auth.uid())
  )
);

drop policy if exists "listing photos read by buyers" on storage.objects;
create policy "listing photos read by buyers"
on storage.objects
for select
to authenticated
using (
  bucket_id in ('garment-originals', 'garment-cutouts')
  and private.can_view_listing_photo(name)
);

-- Supabase grants new functions to anon directly, so revoking from public
-- alone is not enough (see migration 040).
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.viewer_is_blocked(uuid) to authenticated;
grant execute on function private.can_view_listing_photo(text) to authenticated;

revoke all on function
  public.start_thread(uuid, text, integer, uuid),
  public.send_thread_message(uuid, text, uuid),
  public.make_offer(uuid, integer, text, uuid),
  public.respond_to_offer(uuid, text),
  public.withdraw_offer(uuid),
  public.propose_handover(uuid, text, text, text, timestamptz),
  public.reschedule_handover(uuid, text, text, text, timestamptz),
  public.respond_to_handover(uuid, text),
  public.cancel_handover(uuid),
  public.report_no_show(uuid),
  public.confirm_handover(uuid, text, integer),
  public.withdraw_local_listing(uuid),
  public.release_reservation(uuid),
  public.get_listing_private_details(uuid[]),
  public.mark_thread_read(uuid),
  public.block_user(uuid),
  public.unblock_user(uuid),
  public.list_my_threads(),
  public.get_public_seller(uuid),
  public.list_my_listings(text[], integer, integer),
  public.price_comparables(text, text, text),
  public.nearby_listings(numeric, numeric, numeric, integer, text, text, text, text, integer, integer),
  public.increment_local_listing_views(uuid)
from public, anon;

grant execute on function
  public.start_thread(uuid, text, integer, uuid),
  public.send_thread_message(uuid, text, uuid),
  public.make_offer(uuid, integer, text, uuid),
  public.respond_to_offer(uuid, text),
  public.withdraw_offer(uuid),
  public.propose_handover(uuid, text, text, text, timestamptz),
  public.reschedule_handover(uuid, text, text, text, timestamptz),
  public.respond_to_handover(uuid, text),
  public.cancel_handover(uuid),
  public.report_no_show(uuid),
  public.confirm_handover(uuid, text, integer),
  public.withdraw_local_listing(uuid),
  public.release_reservation(uuid),
  public.get_listing_private_details(uuid[]),
  public.mark_thread_read(uuid),
  public.block_user(uuid),
  public.unblock_user(uuid),
  public.list_my_threads(),
  public.get_public_seller(uuid),
  public.list_my_listings(text[], integer, integer),
  public.price_comparables(text, text, text),
  public.nearby_listings(numeric, numeric, numeric, integer, text, text, text, text, integer, integer),
  public.increment_local_listing_views(uuid)
to authenticated;

commit;
