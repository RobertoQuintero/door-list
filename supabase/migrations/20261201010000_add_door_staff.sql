create table public.event_staff (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create index event_staff_user_id_idx on public.event_staff (user_id);
alter table public.event_staff enable row level security;
revoke all on table public.event_staff from anon, authenticated;

create function public.get_door_events()
returns table (
  event_id uuid,
  title text,
  starts_at timestamptz,
  place text,
  max_capacity integer,
  registered_count integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.title, e.starts_at, e.place, e.max_capacity,
    count(r.id)::integer
  from public.events e
  left join public.registrations r on r.event_id = e.id
  where e.status = 'published'
    and (
      e.created_by = (select auth.uid())
      or exists (
        select 1 from public.event_staff s
        where s.event_id = e.id and s.user_id = (select auth.uid())
      )
    )
  group by e.id
  order by e.starts_at;
$$;

revoke all on function public.get_door_events() from public;
grant execute on function public.get_door_events() to authenticated;

create function public.add_door_staff(p_event_id uuid, p_email text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
begin
  if not exists (
    select 1 from public.events e
    where e.id = p_event_id and e.created_by = (select auth.uid())
  ) then
    return 'access_denied';
  end if;

  select u.id into v_user_id
  from auth.users u
  where lower(u.email) = lower(btrim(coalesce(p_email, '')))
  limit 1;
  if v_user_id is null then
    return 'not_found';
  end if;

  insert into public.event_staff (event_id, user_id)
  values (p_event_id, v_user_id)
  on conflict do nothing;
  return 'added';
end;
$$;

revoke all on function public.add_door_staff(uuid, text) from public;
grant execute on function public.add_door_staff(uuid, text) to authenticated;

create or replace function public.check_in_ticket(
  p_event_id uuid,
  p_code text,
  p_commit boolean default false
)
returns table (
  outcome text,
  attendee_name text,
  ticket_type_name text,
  ticket_code text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ticket record;
  v_code text := lower(btrim(coalesce(p_code, '')));
begin
  if (select auth.uid()) is null or not exists (
    select 1 from public.events e
    where e.id = p_event_id
      and (
        e.created_by = (select auth.uid())
        or exists (
          select 1 from public.event_staff s
          where s.event_id = e.id and s.user_id = (select auth.uid())
        )
      )
  ) then
    return query select 'access_denied'::text, null::text, null::text, null::text;
    return;
  end if;

  if v_code !~ '^[0-9a-f]{64}$' then
    return query select 'not_found'::text, null::text, null::text, null::text;
    return;
  end if;

  if p_commit then
    select t.id, t.status, r.attendee_name, tt.name as type_name, t.code
    into v_ticket
    from public.tickets t
    join public.registrations r on r.id = t.registration_id
    join public.ticket_types tt on tt.id = r.ticket_type_id
    where r.event_id = p_event_id and t.code = v_code
    for update of t;
  else
    select t.id, t.status, r.attendee_name, tt.name as type_name, t.code
    into v_ticket
    from public.tickets t
    join public.registrations r on r.id = t.registration_id
    join public.ticket_types tt on tt.id = r.ticket_type_id
    where r.event_id = p_event_id and t.code = v_code;
  end if;

  if not found or v_ticket.status = 'revoked' then
    return query select 'not_found'::text, null::text, null::text, null::text;
  elsif v_ticket.status = 'used' then
    return query select 'used'::text, v_ticket.attendee_name, v_ticket.type_name, v_ticket.code;
  else
    if p_commit then
      update public.tickets set status = 'used' where id = v_ticket.id;
    end if;
    return query select 'valid'::text, v_ticket.attendee_name, v_ticket.type_name, v_ticket.code;
  end if;
end;
$$;
