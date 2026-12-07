create table if not exists public.lesson_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_id text not null check (
    lesson_id = any (array[
      'm1l1', 'm1l2', 'm1l3', 'm1l4',
      'm2l1', 'm2l2', 'm2l3', 'm2l4',
      'm3l1', 'm3l2', 'm3l3', 'm3l4',
      'm4l1', 'm4l2', 'm4l3', 'm4l4',
      'm5l1', 'm5l2', 'm5l3', 'm5l4', 'm5l5',
      'm6l1', 'm6l2'
    ])
  ),
  completed_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

create table if not exists public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  quiz_id text not null check (quiz_id in ('quiz-1', 'quiz-2', 'quiz-3', 'quiz-4', 'quiz-5', 'quiz-6')),
  score integer not null check (score between 0 and 100),
  passed boolean not null,
  submitted_at timestamptz not null default now(),
  check (passed = (score >= 80))
);

create index if not exists quiz_attempts_user_quiz_idx
  on public.quiz_attempts (user_id, quiz_id, submitted_at desc);

create table if not exists public.xp_awards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source_type text not null check (source_type = 'quiz_pass'),
  source_id text not null check (source_id in ('quiz-1', 'quiz-2', 'quiz-3', 'quiz-4', 'quiz-5', 'quiz-6')),
  xp_amount integer not null check (xp_amount = 100),
  awarded_at timestamptz not null default now(),
  unique (user_id, source_type, source_id)
);

alter table public.lesson_progress enable row level security;
alter table public.quiz_attempts enable row level security;
alter table public.xp_awards enable row level security;

drop policy if exists "Users read their lesson progress" on public.lesson_progress;
create policy "Users read their lesson progress"
  on public.lesson_progress for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users insert their lesson progress" on public.lesson_progress;
create policy "Users insert their lesson progress"
  on public.lesson_progress for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users update their lesson progress" on public.lesson_progress;
create policy "Users update their lesson progress"
  on public.lesson_progress for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users read their quiz attempts" on public.quiz_attempts;
create policy "Users read their quiz attempts"
  on public.quiz_attempts for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users read their XP awards" on public.xp_awards;
create policy "Users read their XP awards"
  on public.xp_awards for select
  to authenticated
  using ((select auth.uid()) = user_id);

grant usage on schema public to authenticated, service_role;
grant select, insert, update on public.lesson_progress to authenticated;
grant select on public.quiz_attempts, public.xp_awards to authenticated;
grant all on public.lesson_progress, public.quiz_attempts, public.xp_awards to service_role;

create or replace function public.record_quiz_attempt(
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
  v_xp_awarded integer := 0;
  v_total_xp integer := 0;
begin
  if p_quiz_id not in ('quiz-1', 'quiz-2', 'quiz-3', 'quiz-4', 'quiz-5', 'quiz-6') then
    raise exception 'Unknown quiz id';
  end if;

  if p_score < 0 or p_score > 100 or p_score % 20 <> 0 then
    raise exception 'Invalid quiz score';
  end if;

  insert into public.quiz_attempts (user_id, quiz_id, score, passed)
  values (p_user_id, p_quiz_id, p_score, p_score >= 80);

  if p_score >= 80 then
    insert into public.xp_awards (user_id, source_type, source_id, xp_amount)
    values (p_user_id, 'quiz_pass', p_quiz_id, 100)
    on conflict (user_id, source_type, source_id) do nothing;

    get diagnostics v_xp_awarded = row_count;
    v_xp_awarded := v_xp_awarded * 100;
  end if;

  select coalesce(sum(xp_amount), 0)::integer
    into v_total_xp
    from public.xp_awards
    where user_id = p_user_id;

  return jsonb_build_object(
    'xpAwarded', v_xp_awarded,
    'totalXp', v_total_xp
  );
end;
$$;

revoke all on function public.record_quiz_attempt(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.record_quiz_attempt(uuid, text, integer) to service_role;
