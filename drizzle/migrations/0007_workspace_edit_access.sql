-- ===== Projects =====
alter table public.project_collaborators add column if not exists can_edit boolean not null default false;

create or replace function public.can_edit_project(_project_id uuid, _user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.can_manage_project(_project_id, _user_id)
    or exists (
      select 1 from public.project_collaborators c
      where c.project_id = _project_id and c.user_id = _user_id and c.can_edit
    );
$$;
revoke execute on function public.can_edit_project(uuid, uuid) from public, anon;
grant execute on function public.can_edit_project(uuid, uuid) to authenticated, service_role;

drop policy if exists "Owner and admins can update project" on public.projects;
create policy "Owner, admins and editors can update project" on public.projects
  for update to authenticated
  using (public.can_edit_project(id, (select auth.uid())))
  with check (public.can_edit_project(id, (select auth.uid())));

drop policy if exists "Owner and admins can create goals" on public.project_goals;
create policy "Owner, admins and editors can create goals" on public.project_goals
  for insert to authenticated
  with check ((select auth.uid()) = user_id and public.can_edit_project(project_id, (select auth.uid())));

drop policy if exists "Owner and admins can update goals" on public.project_goals;
create policy "Owner, admins and editors can update goals" on public.project_goals
  for update to authenticated
  using (public.can_edit_project(project_id, (select auth.uid())))
  with check (public.can_edit_project(project_id, (select auth.uid())));

drop policy if exists "Owner and admins can delete goals" on public.project_goals;
create policy "Owner, admins and editors can delete goals" on public.project_goals
  for delete to authenticated
  using (public.can_edit_project(project_id, (select auth.uid())));

-- Editors change the details, never ownership, money, token or visibility.
create or replace function public.guard_project_editor_update()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  uid uuid := (select auth.uid());
  protected text[] := array['user_id','total_budget','currency','is_estimate','platform_fee_bps_override',
    'collab_platform_fee_bps','linked_token_id','linked_token_mint','linked_token_ticker','linked_token_name',
    'linked_token_image_url','devnet_treasury','team_splits_locked_at','curator_id','intake_tier',
    'backer_tokenized','is_public','public_slug'];
begin
  if uid is null or public.can_manage_project(old.id, uid) then return new; end if;
  if not exists (select 1 from public.project_collaborators c where c.project_id = old.id and c.user_id = uid and c.can_edit) then
    return new;
  end if;
  if (select jsonb_object_agg(k, v) from jsonb_each(to_jsonb(new)) as e(k, v) where k = any(protected))
     is distinct from
     (select jsonb_object_agg(k, v) from jsonb_each(to_jsonb(old)) as e(k, v) where k = any(protected)) then
    raise exception 'Editors can change the project details and roadmap only';
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_project_editor_update() from public, anon, authenticated;
drop trigger if exists guard_project_editor_update_trg on public.projects;
create trigger guard_project_editor_update_trg before update on public.projects
  for each row execute function public.guard_project_editor_update();

-- Only the project's owner hands out edit access.
create or replace function public.guard_collaborator_can_edit()
returns trigger language plpgsql security definer set search_path = public as $$
declare uid uuid := (select auth.uid());
begin
  if uid is null then return new; end if;
  if (tg_op = 'INSERT' and new.can_edit) or (tg_op = 'UPDATE' and new.can_edit is distinct from old.can_edit) then
    if not exists (select 1 from public.projects p where p.id = new.project_id and p.user_id = uid) then
      raise exception 'Only the project owner can change who may edit';
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_collaborator_can_edit() from public, anon, authenticated;
drop trigger if exists guard_collaborator_can_edit_trg on public.project_collaborators;
create trigger guard_collaborator_can_edit_trg before insert or update on public.project_collaborators
  for each row execute function public.guard_collaborator_can_edit();

-- ===== Pitches =====
create table public.pitch_edit_grants (
  pitch_id uuid not null references public.pitches(id) on delete cascade,
  user_id uuid not null,
  granted_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (pitch_id, user_id)
);
create index pitch_edit_grants_user_idx on public.pitch_edit_grants (user_id, pitch_id);
grant select, insert, delete on public.pitch_edit_grants to authenticated;
grant all on public.pitch_edit_grants to service_role;
alter table public.pitch_edit_grants enable row level security;

create or replace function public.my_pitch_edit_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select pitch_id from public.pitch_edit_grants where user_id = auth.uid();
$$;
revoke execute on function public.my_pitch_edit_ids() from public;
grant execute on function public.my_pitch_edit_ids() to anon, authenticated, service_role;

create policy "grants_read" on public.pitch_edit_grants for select to authenticated
  using (user_id = (select auth.uid())
    or pitch_id in (select id from public.pitches where creator_id = (select auth.uid())));
create policy "grants_creator_insert" on public.pitch_edit_grants for insert to authenticated
  with check (granted_by = (select auth.uid())
    and pitch_id in (select id from public.pitches where creator_id = (select auth.uid())));
create policy "grants_creator_delete" on public.pitch_edit_grants for delete to authenticated
  using (user_id = (select auth.uid())
    or pitch_id in (select id from public.pitches where creator_id = (select auth.uid())));

create or replace function public.can_edit_pitch(target uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.can_manage_pitch(target)
  or exists (
    select 1 from public.pitch_members
    where pitch_id = target and user_id = auth.uid() and role = 'editor'
  )
  or exists (
    select 1 from public.pitch_edit_grants
    where pitch_id = target and user_id = auth.uid()
  );
$$;

drop policy if exists pitches_public_read on public.pitches;
create policy pitches_public_read on public.pitches for select to anon, authenticated
  using (status = any (array['live','funded','missed'])
    or creator_id = (select auth.uid())
    or id in (select public.my_pitch_edit_ids()));

drop policy if exists milestones_read on public.pitch_milestones;
create policy milestones_read on public.pitch_milestones for select to anon, authenticated
  using (exists (select 1 from public.pitches
      where pitches.id = pitch_milestones.pitch_id
        and (pitches.status = any (array['live','funded','missed']) or pitches.creator_id = (select auth.uid())))
    or pitch_id in (select public.my_pitch_edit_ids()));

drop policy if exists members_read on public.pitch_members;
create policy members_read on public.pitch_members for select to anon, authenticated
  using (exists (select 1 from public.pitches
      where pitches.id = pitch_members.pitch_id
        and (pitches.status = any (array['live','funded','missed']) or pitches.creator_id = (select auth.uid())))
    or pitch_id in (select public.my_pitch_edit_ids()));

drop policy if exists milestones_creator_write on public.pitch_milestones;
create policy milestones_creator_write on public.pitch_milestones for insert to authenticated
  with check (public.can_edit_pitch(pitch_id));

drop policy if exists milestones_creator_update on public.pitch_milestones;
create policy milestones_creator_update on public.pitch_milestones for update to authenticated
  using (public.can_edit_pitch(pitch_id)) with check (public.can_edit_pitch(pitch_id));

drop policy if exists milestones_creator_delete on public.pitch_milestones;
create policy milestones_creator_delete on public.pitch_milestones for delete to authenticated
  using (public.can_edit_pitch(pitch_id)
    and exists (select 1 from public.pitches where pitches.id = pitch_milestones.pitch_id and pitches.status = 'draft'));

-- People with edit access change the words and the roadmap, never the money or the status.
create or replace function public.guard_pitch_editor_write()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  uid uuid := (select auth.uid());
  target uuid;
  protected text[] := array['creator_id','slug','goal_cad','deadline','rewards','status','is_demo','published_at',
    'token_mint','raise_config','investor_interest','tokenize_interest'];
begin
  if uid is null then return new; end if;
  if current_setting('rhoze.closing_pitches', true) = '1' or current_setting('rhoze.verifying', true) = '1' then
    return new;
  end if;
  target := case when tg_table_name = 'pitches' then new.id else new.pitch_id end;
  if public.can_manage_pitch(target) then return new; end if;
  if not exists (select 1 from public.pitch_edit_grants g where g.pitch_id = target and g.user_id = uid) then
    return new;
  end if;
  if tg_table_name = 'pitches' then
    if (select jsonb_object_agg(k, v) from jsonb_each(to_jsonb(new)) as e(k, v) where k = any(protected))
       is distinct from
       (select jsonb_object_agg(k, v) from jsonb_each(to_jsonb(old)) as e(k, v) where k = any(protected)) then
      raise exception 'Editors can change the pitch details and roadmap only';
    end if;
  elsif tg_op = 'INSERT' then
    if new.amount_cad is not null or new.percent_of_goal is not null or new.status <> 'planned' then
      raise exception 'Only the creator sets a phase''s funding and status';
    end if;
  else
    if new.amount_cad is distinct from old.amount_cad
      or new.percent_of_goal is distinct from old.percent_of_goal
      or new.status is distinct from old.status
      or new.pitch_id is distinct from old.pitch_id then
      raise exception 'Only the creator sets a phase''s funding and status';
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_pitch_editor_write() from public, anon, authenticated;
drop trigger if exists guard_pitch_editor_update_trg on public.pitches;
create trigger guard_pitch_editor_update_trg before update on public.pitches
  for each row execute function public.guard_pitch_editor_write();
drop trigger if exists guard_pitch_milestone_editor_trg on public.pitch_milestones;
create trigger guard_pitch_milestone_editor_trg before insert or update on public.pitch_milestones
  for each row execute function public.guard_pitch_editor_write();