create function public.find_door_ticket_by_email(p_event_id uuid, p_email text)
returns table (outcome text, attendee_name text, ticket_type_name text, ticket_code text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not exists (
    select 1 from public.events e
    where e.id = p_event_id and (
      e.created_by = (select auth.uid()) or exists (
        select 1 from public.event_staff s
        where s.event_id = e.id and s.user_id = (select auth.uid())
      )
    )
  ) then
    return query select 'access_denied'::text, null::text, null::text, null::text;
    return;
  end if;

  return query
    select t.status::text, r.attendee_name, tt.name, t.code
    from public.registrations r
    join public.tickets t on t.registration_id = r.id
    join public.ticket_types tt on tt.id = r.ticket_type_id
    where r.event_id = p_event_id
      and lower(r.attendee_email) = lower(btrim(coalesce(p_email, '')))
      and t.status in ('valid', 'used');
end;
$$;

revoke all on function public.find_door_ticket_by_email(uuid, text) from public;
grant execute on function public.find_door_ticket_by_email(uuid, text) to authenticated;
