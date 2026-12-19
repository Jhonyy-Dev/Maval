-- 2026-12-18 hardening. Visitors (role anon) can only add comments and booking requests, within limits,
-- and every write records the sender's IP as Cloudflare saw it (CF-Connecting-IP cannot be faked;
-- X-Forwarded-For can, its first value is whatever the sender wrote).

-- Defense in depth: anon and authenticated get nothing by default; each table grants only what it needs.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from anon, authenticated, public;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated, public;

-- Comments: read by everyone, written only in these three columns.
grant select on public.comments to anon;
grant insert (project_id, user_name, content) on public.comments to anon;
grant usage on sequence public.comments_id_seq to anon;
-- Booking requests: written only in these columns (not `notified`, not `ip`), never read.
grant insert (service, day, time, timezone, name, email, visit_id, lang) on public.bookings to anon;
grant usage on sequence public.bookings_id_seq to anon;

alter table public.bookings add column if not exists ip text;
alter table public.visits add column if not exists ip text;

-- New rows only (NOT VALID): the comments already there stay as they are.
alter table public.comments drop constraint if exists comments_content_len;
alter table public.comments add constraint comments_content_len check (char_length(content) between 1 and 500) not valid;
alter table public.comments drop constraint if exists comments_project;
alter table public.comments add constraint comments_project check (project_id in ('EMMPO Landing Page', 'Portfolio Website', 'Task Management App', 'Social Media Dashboard')) not valid;
alter table public.bookings drop constraint if exists bookings_lang;
alter table public.bookings add constraint bookings_lang check (lang is null or lang in ('en', 'es')) not valid;
alter table public.bookings drop constraint if exists bookings_timezone;
alter table public.bookings add constraint bookings_timezone check (timezone is null or char_length(timezone) <= 40) not valid;

-- Private log of who wrote what, used for the limits below. Nobody but the service role reads it.
create table if not exists public.write_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  ip text,
  kind text not null
);
create index if not exists write_log_ip_at on public.write_log (ip, kind, at);
alter table public.write_log enable row level security;

-- Attacks on the AI assistant and blocked writes, reported to the owner's WhatsApp by the visits feed.
create table if not exists public.security_events (
  id bigserial primary key,
  at timestamptz not null default now(),
  ip text,
  kind text not null,
  detail text,
  visit_id uuid,
  notified boolean not null default false
);
create index if not exists security_events_pending on public.security_events (at) where not notified;
alter table public.security_events enable row level security;

create or replace function public.request_ip() returns text
language sql stable set search_path = public as $$
  select nullif(current_setting('request.headers', true)::json->>'cf-connecting-ip', '')
$$;

create or replace function public.guard_write() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_ip text := request_ip();
  v_kind text := tg_table_name;
  v_10min int;
  v_day int;
begin
  select count(*) filter (where at > now() - interval '10 minutes'), count(*)
    into v_10min, v_day
    from write_log where ip is not distinct from v_ip and kind = v_kind and at > now() - interval '1 day';
  if (v_kind = 'comments' and (v_10min >= 5 or v_day >= 30)) or (v_kind = 'bookings' and (v_10min >= 3 or v_day >= 6)) then
    -- Dropped without an error, so the event below is kept (an error would undo it too).
    insert into security_events (ip, kind, detail) values (v_ip, 'rate_' || v_kind, 'Demasiados envíos seguidos (bloqueado)');
    return null;
  end if;

  if v_kind = 'comments' then
    new.user_name := 'Usuario Anónimo';
    new.content := btrim(regexp_replace(new.content, '[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]', '', 'g'));
    if new.content ~* '(https?://|www\.|<\s*[a-z/!]|javascript:|\m[a-z0-9-]+\.(com|net|org|io|xyz|ru|top|click|link|info|biz|site|online|live|me|app|tk|ml|ga|cf|gq)\M)' then
      insert into security_events (ip, kind, detail) values (v_ip, 'comment_blocked', left(new.content, 200));
      return null;
    end if;
  elsif v_kind = 'bookings' then
    new.ip := v_ip;
    new.notified := false;
    new.name := btrim(regexp_replace(new.name, '[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF<>]', '', 'g'));
  end if;

  insert into write_log (ip, kind) values (v_ip, v_kind);
  return new;
end $$;
revoke execute on function public.guard_write() from public, anon, authenticated;
revoke execute on function public.request_ip() from public, anon, authenticated;

drop trigger if exists guard_write on public.comments;
create trigger guard_write before insert on public.comments for each row execute function public.guard_write();
drop trigger if exists guard_write on public.bookings;
create trigger guard_write before insert on public.bookings for each row execute function public.guard_write();

-- Old log rows are useless after a day.
create or replace function public.prune_write_log() returns void language sql security definer set search_path = public as $$
  delete from write_log where at < now() - interval '2 days';
$$;
revoke execute on function public.prune_write_log() from public, anon, authenticated;

notify pgrst, 'reload schema';
