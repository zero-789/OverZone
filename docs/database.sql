-- OverZone database rules. Supabase -> SQL Editor: paste this whole file and press Run. The table you get is part 2.

-- PART 1: lock. Changes only who may read and write, never your saved work. Safe to run again. Everybody can reach only their own rows; nobody can make themselves admin.
begin;
do $$
declare p record;
begin
  for p in select policyname, tablename from pg_policies where schemaname = 'public' and tablename in ('boards', 'profiles') loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

alter table public.boards enable row level security;
revoke all on public.boards from anon, authenticated;
grant select, insert, update, delete on public.boards to authenticated;
create policy "own rows" on public.boards for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- profiles holds the admin role: people may read their own row and change nothing
do $$
begin
  if to_regclass('public.profiles') is not null then
    alter table public.profiles enable row level security;
    revoke all on public.profiles from anon, authenticated;
    grant select on public.profiles to authenticated;
    create policy "read own" on public.profiles for select to authenticated using ((select auth.uid()) = id);
  end if;
end $$;

-- a view runs with the rights of its owner and skips the rules: make every view follow them, and close stored views
do $$
declare v record;
begin
  for v in select relname, relkind from pg_class where relnamespace = 'public'::regnamespace and relkind in ('v', 'm') loop
    if v.relkind = 'v' then execute format('alter view public.%I set (security_invoker = true)', v.relname);
    else execute format('revoke all on public.%I from anon, authenticated', v.relname); end if;
  end loop;
end $$;

-- one account can't fill the free database (500 MB): 1000 rows and about 20 MB each
create or replace function public.boards_limit() returns trigger language plpgsql set search_path = '' as $$
declare n bigint; size bigint;
begin
  select count(*), coalesce(sum(pg_column_size(b.data)), 0) into n, size from public.boards b where b.user_id = new.user_id and b.key <> new.key;
  if n >= 1000 or size + pg_column_size(new.data) > 20000000 then raise exception 'account is full'; end if;
  return new;
end $$;
drop trigger if exists boards_limit on public.boards;
create trigger boards_limit before insert or update on public.boards for each row execute function public.boards_limit();
commit;


-- PART 2: check, only reads. Every line must say OK. OPEN = not safe yet, LOOK = ask before you launch.
with rel as (
  select c.oid, c.relname as name, c.relkind as kind, c.relrowsecurity as rls, coalesce(c.reloptions::text, '') ~* 'security_invoker=(true|on|1)' as invoker,
    has_table_privilege('anon', c.oid, 'select, insert, update, delete') or has_table_privilege('authenticated', c.oid, 'select, insert, update, delete') as reachable
  from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'f')
), rule as (
  select tablename as name, cmd, policyname || ' [' || cmd || ' ' || array_to_string(roles, ',') || '] ' || coalesce(qual, '') || ' / ' || coalesce(with_check, '') as text,
    coalesce(qual, '') || ' ' || coalesce(with_check, '') ~* '(auth\.uid\(\)[^=]*=|=[^=]*auth\.uid\(\))' as own
  from pg_policies where schemaname = 'public'
)
select case kind when 'v' then 'view' when 'm' then 'stored view' when 'f' then 'outside table' else 'table' end as what, name,
  case when not reachable then 'OK' when kind = 'v' then case when invoker then 'OK' else 'OPEN' end when kind in ('m', 'f') or not rls then 'OPEN'
    when exists (select 1 from rule where rule.name = rel.name and (not own or (rel.name = 'profiles' and cmd <> 'SELECT'))) then 'OPEN' else 'OK' end as result,
  case when kind = 'v' then 'a view skips the rules unless security_invoker is on' else (select string_agg(text, E'\n') from rule where rule.name = rel.name) end as details
from rel
union all
select 'function', p.proname, 'LOOK', 'runs with full rights and anyone can call it' from pg_proc p
  where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.prorettype <> 'trigger'::regtype and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
union all
select 'key', 'boards', case when exists (select 1 from pg_constraint where conrelid = 'public.boards'::regclass and contype in ('p', 'u') and pg_get_constraintdef(oid) ~ '\(user_id, key\)') then 'OK' else 'LOOK' end, 'one row for each person and key'
order by 3 desc, 1, 2;
