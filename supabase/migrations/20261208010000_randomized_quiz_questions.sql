-- Save the selected questions so later edits cannot change an active attempt.
alter table public.quiz_sessions
  add column if not exists questions jsonb;

alter table public.quiz_sessions
  add constraint quiz_sessions_questions_shape check (
    questions is null or
    (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) = 5)
  );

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
  if v_session.questions is not null and not exists (
    select 1 from jsonb_array_elements(v_session.questions) as question
    where question ->> 'id' = p_question_id
  ) then
    raise exception 'quiz_question_not_assigned';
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

revoke all on function public.save_quiz_answer(uuid, uuid, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.save_quiz_answer(uuid, uuid, text, text, jsonb) to service_role;
