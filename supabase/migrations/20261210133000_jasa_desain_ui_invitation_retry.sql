-- Jasa Desain UI refresh: keep actionable diagnostics for failed invitations.
begin;
alter table public.design_team_members
  add column if not exists invitation_error text not null default '';
comment on column public.design_team_members.invitation_error is
  'Diagnostic returned by the Jasa Desain invitation workflow; visible only to Jasa Desain admins.';
commit;

-- Public directory must never expose profiles whose invitation has not been accepted.
create or replace function public.get_design_public_designers(p_work_date date default current_date)
returns table (
  designer_id uuid,
  display_name text,
  specialties text[],
  active_project_count integer,
  max_concurrent_projects integer,
  availability_state text
)
language sql
stable
security definer
set search_path = public
as $$
  select tm.id, tm.display_name, tm.specialties, count(o.id)::integer,
    tm.max_concurrent_projects,
    case
      when count(o.id) >= tm.max_concurrent_projects then 'full'
      when count(o.id) > 0 and count(o.id) >= tm.max_concurrent_projects - 1 then 'limited'
      else 'available'
    end
  from public.design_team_members tm
  left join public.design_orders o
    on o.assigned_designer_id = tm.id
    and o.start_date <= p_work_date
    and o.target_completion_date >= p_work_date
    and o.status not in ('completed', 'cancelled')
  where tm.is_active = true
    and tm.is_public = true
    and tm.invitation_status = 'accepted'
  group by tm.id, tm.display_name, tm.specialties, tm.max_concurrent_projects
  order by tm.display_name;
$$;
revoke all on function public.get_design_public_designers(date) from public;
grant execute on function public.get_design_public_designers(date) to anon, authenticated;
