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

-- who is on the site: each open page calls here() with a random number, and gone() when it is closed or hidden.
-- Only an admin gets the count back. An account counts once, with any number of tabs or devices; a visitor without one counts for each page they look at
-- The account and the address (IP) stand beside it only while the page is open
create unlogged table if not exists public.online (tab uuid primary key, seen timestamptz not null default now());
alter table public.online add column if not exists who uuid, add column if not exists ip text;
alter table public.online enable row level security;
revoke all on public.online from anon, authenticated;

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'admin')
$$;

create or replace function public.here(tab uuid) returns integer language plpgsql security definer set search_path = '' as $$
declare head json := nullif(current_setting('request.headers', true), '')::json; addr text;
begin
  addr := left(coalesce(head ->> 'cf-connecting-ip', trim(split_part(head ->> 'x-forwarded-for', ',', 1))), 45);
  if random() < 0.1 then
    delete from public.online o where o.tab in (select x.tab from public.online x where x.seen < now() - interval '3 minutes' for update skip locked);
  end if;
  -- a flood of made-up numbers can't fill the database
  if (select count(*) from public.online) < 10000 then
    insert into public.online values (here.tab, now(), auth.uid(), addr)
      on conflict on constraint online_pkey do update set seen = now(), who = excluded.who, ip = excluded.ip;
  end if;
  if public.is_admin() then return (select count(distinct coalesce(o.who, o.tab)) from public.online o where o.seen > now() - interval '100 seconds'); end if;
  return null;
end $$;

-- only the page itself knows its number, so nobody can take somebody else off the list
create or replace function public.gone(tab uuid) returns void language sql security definer set search_path = '' as $$
  delete from public.online o where o.tab = gone.tab
$$;

-- the admin window: who has an account and who is here, block, delete. Each one refuses everybody who isn't the admin, and never touches an admin
create or replace function public.admin_people(find text) returns table (id uuid, email text, name text, made timestamptz, last timestamptz, blocked boolean, admin boolean, tabs integer, ip text, total bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query select u.id, u.email::text, coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', '')::text, u.created_at, u.last_sign_in_at,
      coalesce(u.banned_until > now(), false), exists (select 1 from public.profiles p where p.id = u.id and p.role = 'admin'), coalesce(o.n, 0)::integer, o.ip, count(*) over ()
    from auth.users u left join (select x.who, count(*) as n, max(x.ip) as ip from public.online x where x.seen > now() - interval '100 seconds' group by x.who) o on o.who = u.id
    where find = '' or position(lower(find) in lower(concat_ws(' ', u.email, u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name'))) > 0
    order by (o.n is not null) desc, u.created_at desc limit 200;
end $$;

create or replace function public.admin_block(who uuid, block boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() or exists (select 1 from public.profiles p where p.id = admin_block.who and p.role = 'admin') then raise exception 'not allowed'; end if;
  update auth.users u set banned_until = case when block then now() + interval '100 years' end where u.id = admin_block.who;
  if block then delete from auth.sessions s where s.user_id = admin_block.who; end if;
end $$;

create or replace function public.admin_delete(who uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() or exists (select 1 from public.profiles p where p.id = admin_delete.who and p.role = 'admin') then raise exception 'not allowed'; end if;
  delete from public.boards b where b.user_id = admin_delete.who;
  delete from public.profiles p where p.id = admin_delete.who;
  delete from auth.users u where u.id = admin_delete.who;
end $$;

-- a person deletes their own account. Refused for an admin (nobody could open the admin window) and for a blocked account (they could sign up again)
create or replace function public.delete_me() returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not allowed'; end if;
  if public.is_admin() then raise exception 'admin stays'; end if;
  if exists (select 1 from auth.users u where u.id = me and u.banned_until > now()) then raise exception 'not allowed'; end if;
  delete from public.online o where o.who = me;
  delete from public.boards b where b.user_id = me;
  delete from public.profiles p where p.id = me;
  delete from auth.users u where u.id = me; -- shared links and logins go with it
end $$;

-- a phone that is still logged in can't save new work for an account that is gone. "not valid": old rows are left as they are
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.boards'::regclass and contype = 'f' and confrelid = 'auth.users'::regclass) then
    alter table public.boards add constraint boards_owner foreign key (user_id) references auth.users (id) on delete cascade not valid;
  end if;
end $$;

-- short share links: the strategy waits here under 10 characters. Nobody can list them, and one account can keep 500 (10 MB, own map pictures count)
create table if not exists public.shared (id text primary key, user_id uuid not null references auth.users on delete cascade, code text not null, made timestamptz not null default now());
create index if not exists shared_user on public.shared (user_id);
alter table public.shared enable row level security;
revoke all on public.shared from anon, authenticated;

create or replace function public.share_plan(code text) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); short text;
begin
  if me is null or length(code) not between 20 and 600000 or code !~ '^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)?$' then raise exception 'not allowed'; end if;
  short := left(translate(encode(sha256(convert_to(me::text || code, 'UTF8')), 'base64'), '+/', '-_'), 10); -- the same strategy gives the same link
  if not exists (select 1 from public.shared s where s.id = short) then
    if (select count(*) >= 500 or coalesce(sum(length(s.code)), 0) > 10000000 from public.shared s where s.user_id = me) then raise exception 'too many links'; end if;
    insert into public.shared values (short, me, share_plan.code) on conflict do nothing;
  end if;
  return short;
end $$;

create or replace function public.open_shared(id text) returns text language sql stable security definer set search_path = '' as $$
  select s.code from public.shared s where s.id = open_shared.id
$$;

revoke all on function public.is_admin(), public.here(uuid), public.gone(uuid), public.admin_people(text), public.admin_block(uuid, boolean), public.admin_delete(uuid), public.delete_me(), public.share_plan(text), public.open_shared(text) from public, anon, authenticated;
grant execute on function public.here(uuid), public.gone(uuid), public.open_shared(text) to anon, authenticated;
grant execute on function public.admin_people(text), public.admin_block(uuid, boolean), public.admin_delete(uuid), public.delete_me(), public.share_plan(text) to authenticated;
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
  where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.proname not in ('here', 'gone', 'open_shared', 'share_plan', 'admin_people', 'admin_block', 'admin_delete', 'delete_me') and p.prorettype <> 'trigger'::regtype and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
union all
select 'key', 'boards', case when exists (select 1 from pg_constraint where conrelid = 'public.boards'::regclass and contype in ('p', 'u') and pg_get_constraintdef(oid) ~ '\(user_id, key\)') then 'OK' else 'LOOK' end, 'one row for each person and key'
union all
select 'admin', 'block and delete', case when has_table_privilege(current_user, 'auth.users', 'update') and has_table_privilege(current_user, 'auth.users', 'delete') and has_table_privilege(current_user, 'auth.sessions', 'delete') then 'OK' else 'LOOK' end, 'the admin window needs these rights'
order by 3 desc, 1, 2;
