-- Two wardrobe fixes that sit apart from the marketplace rules.
--
-- 1. When a wear event moved from one garment to another, only the new garment
--    was recalculated, so the old one kept its wear count and last worn date.
-- 2. Duplicate matching suggested garments that the user had deleted.
--
-- Neither change edits existing rows. A garment whose count is already stale
-- corrects itself the next time one of its wear events changes.

begin;

create or replace function public.sync_garment_wear_stats_from_events()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_garment_id uuid;
begin
  -- union removes the duplicate when the garment has not changed. The order
  -- stops two opposite moves from locking the garments in opposite orders.
  for v_garment_id in
    select affected.garment_id
    from (
      select new.garment_id as garment_id where tg_op <> 'DELETE'
      union
      select old.garment_id where tg_op <> 'INSERT'
    ) affected
    order by affected.garment_id
  loop
    -- An aggregate without "group by" returns one row even for no events, so a
    -- garment left with no wears goes back to zero and a null date.
    update public.garments g
    set wear_count = stats.wear_count,
        last_worn_at = stats.last_worn_at,
        updated_at = now()
    from (
      select count(*)::integer as wear_count, max(we.worn_at) as last_worn_at
      from public.wear_events we
      where we.garment_id = v_garment_id
    ) stats
    where g.id = v_garment_id;

    perform public.recalculate_garment_cost_per_wear(v_garment_id);
  end loop;

  return coalesce(new, old);
end;
$$;

create or replace function public.match_garments_by_embedding(
  query_embedding vector(768),
  match_user_id uuid,
  match_threshold float default 0.92,
  match_count int default 3
)
returns table (
  id uuid,
  title text,
  category text,
  similarity float
)
language sql stable
as $$
  select
    id, title, category,
    1 - (embedding <=> query_embedding) as similarity
  from public.garments
  where user_id = match_user_id
    and embedding is not null
    and archived_at is null
    and deleted_at is null
    and 1 - (embedding <=> query_embedding) > match_threshold
  order by embedding <=> query_embedding
  limit match_count;
$$;

commit;
