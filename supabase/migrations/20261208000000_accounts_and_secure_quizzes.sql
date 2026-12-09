-- Accounts: one profile per user, made automatically when someone signs up.
-- Quizzes: every attempt is a server-side session. The first answer checked for
-- a question is locked in, and the score is worked out from those locked
-- answers, so the browser can't probe the answer key or send a fake score.

-- ---------- profiles ----------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) between 1 and 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Users read their profile" on public.profiles;
create policy "Users read their profile"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "Users update their profile" on public.profiles;
create policy "Users update their profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- students may change their name and nothing else
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;
grant all on public.profiles to service_role;

create or replace function public.touch_profile()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch
  before update on public.profiles
  for each row execute function public.touch_profile();

-- the name typed at sign-up, or the one Google / Microsoft gives us
create or replace function public.profile_name_from(meta jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(left(btrim(coalesce(meta ->> 'display_name', meta ->> 'full_name', meta ->> 'name', '')), 40), '')
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, public.profile_name_from(new.raw_user_meta_data))
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- people who signed up before this migration get a profile too
insert into public.profiles (id, display_name)
select id, public.profile_name_from(raw_user_meta_data)
from auth.users
on conflict (id) do nothing;

-- ---------- quiz sessions ----------

create table if not exists public.quiz_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,  -- null while a guest owns it
  quiz_id text not null check (quiz_id in ('quiz-1', 'quiz-2', 'quiz-3', 'quiz-4', 'quiz-5', 'quiz-6')),
  answers jsonb not null default '{}'::jsonb,                 -- { "q1": ["A"], ... }, first check wins
  score integer check (score between 0 and 100),
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  claimed_at timestamptz
);

create index if not exists quiz_sessions_user_idx on public.quiz_sessions (user_id);

-- only the grade-quiz function (service role) ever touches this table
alter table public.quiz_sessions enable row level security;
revoke all on public.quiz_sessions from anon, authenticated;
grant all on public.quiz_sessions to service_role;

-- Locks in the answer for one question and returns what is stored. If the
-- question was already checked, the first answer is returned unchanged.
create or replace function public.save_quiz_answer(
  p_session_id uuid,
  p_user_id uuid,
  p_quiz_id text,
  p_question_id text,
  p_options jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.quiz_sessions%rowtype;
begin
  select * into v_session from public.quiz_sessions where id = p_session_id for update;

  if not found
    or v_session.quiz_id <> p_quiz_id
    or (v_session.user_id is not null and v_session.user_id is distinct from p_user_id) then
    raise exception 'quiz_session_not_found';
  end if;
  if v_session.submitted_at is not null then
    raise exception 'quiz_session_submitted';
  end if;
  if v_session.started_at < now() - interval '1 day' then
    raise exception 'quiz_session_expired';
  end if;

  if v_session.answers ? p_question_id then
    return v_session.answers -> p_question_id;
  end if;

  update public.quiz_sessions
    set answers = answers || jsonb_build_object(p_question_id, p_options)
    where id = p_session_id;
  return p_options;
end;
$$;

-- Closes a session with the score the server worked out. Signed-in students
-- get the attempt recorded and any XP awarded in the same transaction.
create or replace function public.complete_quiz_session(
  p_session_id uuid,
  p_user_id uuid,
  p_quiz_id text,
  p_score integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.quiz_sessions%rowtype;
  v_owner uuid;
begin
  select * into v_session from public.quiz_sessions where id = p_session_id for update;

  if not found
    or v_session.quiz_id <> p_quiz_id
    or (v_session.user_id is not null and v_session.user_id is distinct from p_user_id) then
    raise exception 'quiz_session_not_found';
  end if;
  if v_session.submitted_at is not null then
    raise exception 'quiz_session_submitted';
  end if;

  v_owner := coalesce(v_session.user_id, p_user_id);

  update public.quiz_sessions
    set score = p_score,
        submitted_at = now(),
        user_id = v_owner,
        claimed_at = case when v_owner is null then null else now() end
    where id = p_session_id;

  if v_owner is null then
    return jsonb_build_object('xpAwarded', null, 'totalXp', null);
  end if;
  return public.record_quiz_attempt(v_owner, p_quiz_id, p_score);
end;
$$;

-- When a guest signs up, the quizzes they finished as a guest move to their
-- account. Only finished, unclaimed sessions from the last 30 days count.
create or replace function public.claim_quiz_sessions(
  p_user_id uuid,
  p_session_ids uuid[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row record;
  v_claimed integer := 0;
  v_total_xp integer := 0;
begin
  if p_user_id is null then
    raise exception 'user_required';
  end if;

  for v_row in
    update public.quiz_sessions
      set user_id = p_user_id, claimed_at = now()
      where id = any (p_session_ids)
        and user_id is null
        and submitted_at is not null
        and submitted_at > now() - interval '30 days'
      returning quiz_id, score
  loop
    perform public.record_quiz_attempt(p_user_id, v_row.quiz_id, v_row.score);
    v_claimed := v_claimed + 1;
  end loop;

  select coalesce(sum(xp_amount), 0)::integer into v_total_xp
    from public.xp_awards where user_id = p_user_id;

  return jsonb_build_object('claimed', v_claimed, 'totalXp', v_total_xp);
end;
$$;

revoke all on function public.save_quiz_answer(uuid, uuid, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.complete_quiz_session(uuid, uuid, text, integer) from public, anon, authenticated;
revoke all on function public.claim_quiz_sessions(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.save_quiz_answer(uuid, uuid, text, text, jsonb) to service_role;
grant execute on function public.complete_quiz_session(uuid, uuid, text, integer) to service_role;
grant execute on function public.claim_quiz_sessions(uuid, uuid[]) to service_role;
