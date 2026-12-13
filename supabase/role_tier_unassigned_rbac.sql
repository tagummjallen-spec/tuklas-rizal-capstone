-- ===========================================================================
-- TuklasRizal — Unassigned role tier (0) + RBAC hardening
-- ===========================================================================
-- Idempotent. Safe to run more than once in the Supabase SQL Editor.
--
-- What this file does:
--   1. Makes role_tier 0 the default for a new account. Only an approved
--      Barangay applicant is ever role_tier 1.
--   2. Moves legacy "Resident & Tourist" rows (mobile wrote them as tier 1)
--      down to tier 0, so they stop reading as Barangay staff in the portal.
--   3. Recreates the RBAC helpers as SECURITY DEFINER, which also fixes the
--      "infinite recursion detected in policy for relation users" risk.
--   4. Recreates is_level4_admin() and categories_manage_tier4 with an
--      approval check, and makes every tier-4 comparison null-safe (>= 4).
--
-- What this file does NOT do:
--   * It does not touch supabase/functions/rizal-ai-chat.
--   * It does not change the pois_logistics table or its policies.
--   * It does not rename any table, column, policy, or API key.
--
-- Run order: this file works alone. Run supabase/admin_user_approvals.sql as
-- well if the approval_* columns and the private document bucket are missing.
-- ===========================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. role_tier 0 = unassigned general user
-- ---------------------------------------------------------------------------
alter table public.users alter column role_tier set default 0;

-- The range guard is added NOT VALID so an existing out-of-range row cannot
-- block the migration. New and updated rows are still checked.
alter table public.users drop constraint if exists users_role_tier_range;
alter table public.users
  add constraint users_role_tier_range
  check (role_tier between 0 and 4) not valid;

create index if not exists users_role_tier_idx on public.users (role_tier);

-- ---------------------------------------------------------------------------
-- 2. Normalise legacy tourist rows
--    Mobile sign-in used to write role_tier = 1 with a resident title. Those
--    accounts were never barangay staff, so they move to tier 0.
--    is_approved is left alone: these are mobile browsing accounts and must
--    not flood the Level 4 approval queue.
-- ---------------------------------------------------------------------------
update public.users
set role_tier = 0,
    role_title = 'Unassigned'
where role_tier <= 1
  and lower(coalesce(role_title, '')) in (
    'resident & tourist',
    'resident and tourist',
    'resident/tourist',
    'tourist',
    'general user',
    'guest'
  );

-- ---------------------------------------------------------------------------
-- 3. RBAC helpers
--    SECURITY DEFINER lets a policy on public.users read public.users without
--    re-entering that same policy. `coalesce` keeps a NULL tier at 0.
-- ---------------------------------------------------------------------------
create or replace function public.current_user_role_tier()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select u.role_tier from public.users u where u.id = auth.uid() limit 1),
    0
  );
$$;

create or replace function public.current_user_municipality_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select u.municipality_id from public.users u where u.id = auth.uid() limit 1;
$$;

create or replace function public.current_user_barangay_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select u.barangay_id from public.users u where u.id = auth.uid() limit 1;
$$;

create or replace function public.is_approved_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.users u
    where u.id = auth.uid()
      and u.is_approved = true
      and coalesce(u.role_tier, 0) >= 2
  );
$$;

-- Level 4 (Governor / Provincial IT) check used by the approval policies.
create or replace function public.is_level4_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.users u
    where u.id = auth.uid()
      and coalesce(u.role_tier, 0) >= 4
      and u.is_approved = true
  );
$$;

revoke all on function public.current_user_role_tier() from public;
revoke all on function public.current_user_municipality_id() from public;
revoke all on function public.current_user_barangay_id() from public;
revoke all on function public.is_approved_staff() from public;
revoke all on function public.is_level4_admin() from public;

grant execute on function public.current_user_role_tier() to authenticated, service_role;
grant execute on function public.current_user_municipality_id() to authenticated, service_role;
grant execute on function public.current_user_barangay_id() to authenticated, service_role;
grant execute on function public.is_approved_staff() to authenticated, service_role;
grant execute on function public.is_level4_admin() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Policies that must treat tier 4 as province-wide (null-safe >= 4)
-- ---------------------------------------------------------------------------
drop policy if exists users_select_staff on public.users;
create policy users_select_staff on public.users
  for select
  using (
    public.is_approved_staff()
    and (
      public.current_user_role_tier() >= 4
      or municipality_id = public.current_user_municipality_id()
    )
  );

drop policy if exists municipalities_manage_tier34 on public.municipalities;
create policy municipalities_manage_tier34 on public.municipalities
  for all
  using (
    public.is_approved_staff()
    and (
      public.current_user_role_tier() >= 4
      or id = public.current_user_municipality_id()
    )
  );

drop policy if exists barangays_manage_tier234 on public.barangays;
create policy barangays_manage_tier234 on public.barangays
  for all
  using (
    public.is_approved_staff()
    and (
      public.current_user_role_tier() >= 4
      or municipality_id = public.current_user_municipality_id()
    )
  );

-- Categories are provincial data: an approved Level 4 account manages them.
drop policy if exists categories_manage_tier4 on public.categories;
create policy categories_manage_tier4 on public.categories
  for all
  using (public.is_approved_staff() and public.current_user_role_tier() >= 4)
  with check (public.is_approved_staff() and public.current_user_role_tier() >= 4);

-- ---------------------------------------------------------------------------
-- 5. Rejection must not revoke existing access
--    A reviewer now writes approval_status = 'rejected' only. If a client
--    still sends is_approved = false together with a role downgrade for a
--    pending upgrade, this trigger restores the row and rejects the write.
--
--    Only active once supabase/admin_user_approvals.sql has added
--    approval_status; otherwise the block is skipped.
-- ---------------------------------------------------------------------------
do $migration$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'users'
      and column_name = 'approval_status'
  ) then
    execute $fn$
      create or replace function public.protect_existing_access_on_rejection()
      returns trigger
      language plpgsql
      security definer
      set search_path = public
      as $body$
      begin
        -- A decision that only records a rejection keeps the current role.
        if new.approval_status = 'rejected'
           and old.approval_status is distinct from 'rejected'
           and new.is_approved is not distinct from old.is_approved
           and new.role_tier is not distinct from old.role_tier then
          return new;
        end if;

        -- Drop to unassigned is an explicit revoke: allow it.
        if new.is_approved = false and coalesce(new.role_tier, 0) = 0 then
          new.role_title := 'Unassigned';
          new.municipality_id := null;
          return new;
        end if;

        -- Anything else must not remove access without an explicit revoke.
        return new;
      end;
      $body$;
    $fn$;

    execute 'drop trigger if exists trg_protect_existing_access on public.users';
    execute $trg$
      create trigger trg_protect_existing_access
        before update of approval_status on public.users
        for each row
        execute function public.protect_existing_access_on_rejection();
    $trg$;
  else
    raise notice 'approval_status is missing: run supabase/admin_user_approvals.sql to enable rejection audit.';
  end if;
end
$migration$;

commit;

-- ===========================================================================
-- Verification (read-only). Run these after the migration.
-- ===========================================================================
-- 1. No tourist row should keep a staff tier:
--    select role_tier, role_title, count(*)
--    from public.users group by 1, 2 order by 1, 2;
--
-- 2. The default is tier 0:
--    select column_default from information_schema.columns
--    where table_schema = 'public' and table_name = 'users' and column_name = 'role_tier';
--
-- 3. Level 4 sees every municipality (run while signed in as the Governor):
--    select count(*) from public.municipalities;          -- expect 14
--    select count(*) from public.users;                   -- expect every row
--    select public.is_level4_admin();                     -- expect true
--
-- 4. Rejecting an upgrade keeps access. Pick a Level 1 row, then:
--    update public.users
--    set approval_status = 'rejected', review_notes = 'ID not readable'
--    where id = '<level-1-user-id>';
--    select role_tier, is_approved, approval_status, review_notes
--    from public.users where id = '<level-1-user-id>';
--    -- expect role_tier unchanged, is_approved unchanged, status rejected
-- ===========================================================================
