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
    where e.id = p_event_id and e.created_by = (select auth.uid())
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

revoke all on function public.check_in_ticket(uuid, text, boolean) from public;
grant execute on function public.check_in_ticket(uuid, text, boolean) to authenticated;
