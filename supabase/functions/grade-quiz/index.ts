import { createClient } from "npm:@supabase/supabase-js@2";

import { questionBank } from "./question-bank.js";
import { selectQuestions, publicQuestion, scoreQuestions } from "./question-selection.js";

type Question = { id: string; prompt: string; options: { id: string; text: string }[]; correct: string[]; explanation: string; lessonId: string; group: number };
const banks: Record<string, Question[]> = questionBank;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function respond(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function validOptions(value: unknown): value is string[] {
  return Array.isArray(value)
    && value.length > 0
    && value.length <= 4
    && value.every((option) => typeof option === "string" && /^[A-D]$/.test(option))
    && new Set(value).size === value.length;
}

function sameOptions(selected: string[], correct: string[]) {
  return selected.length === correct.length
    && selected.every((option) => correct.includes(option));
}

function getLevel(totalXp: number) {
  let level = 0;
  let remainingXp = totalXp;
  let nextLevelCost = 100;
  let xpAtNextLevel = nextLevelCost;

  while (remainingXp >= nextLevelCost) {
    remainingXp -= nextLevelCost;
    level += 1;
    nextLevelCost = Math.ceil(nextLevelCost * 1.25);
    xpAtNextLevel += nextLevelCost;
  }

  return { level, xpForNextLevel: nextLevelCost, xpAtNextLevel };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

const SESSION_ERRORS: Record<string, [string, number]> = {
  quiz_session_not_found: ["This quiz attempt couldn’t be found. Reload the page to start again.", 404],
  quiz_session_submitted: ["You already submitted this attempt. Reload the page to take the quiz again.", 409],
  quiz_session_expired: ["This attempt has expired. Reload the page to start again.", 410],
};

function sessionError(error: { message?: string } | null) {
  const known = Object.entries(SESSION_ERRORS).find(([code]) => error?.message?.includes(code));
  if (known) return respond({ error: known[1][0] }, known[1][1]);
  return respond({ error: "Something went wrong on our end. Please try again." }, 500);
}

async function readUser(request: Request, admin: ReturnType<typeof createClient>) {
  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (token.split(".").length !== 3) return { userId: null };
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    if (payload?.role !== "authenticated") return { userId: null };
  } catch {
    return { userId: null };
  }
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return { userId: null, invalid: true };
  return { userId: data.user.id };
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return respond({ error: "Method not allowed." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return respond({ error: "Quiz service is not configured on the server." }, 500);
  }
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return respond({ error: "Request body must be valid JSON." }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return respond({ error: "Request body must be an object." }, 400);
  }

  const user = await readUser(request, admin);
  if (user.invalid) return respond({ error: "Your session expired. Please sign in again." }, 401);
  const userId = user.userId;

  if (body.action === "claim-guest-sessions") {
    if (!userId) return respond({ error: "Sign in to save your guest progress." }, 401);
    const ids = body.sessionIds;
    if (!Array.isArray(ids) || ids.length > 60 || !ids.every(isUuid)) {
      return respond({ error: "Invalid guest progress." }, 400);
    }
    if (!ids.length) return respond({ claimed: 0 });
    const { data, error } = await admin.rpc("claim_quiz_sessions", { p_user_id: userId, p_session_ids: ids });
    if (error) return sessionError(error);
    return respond(data);
  }

  const quizId = body.quizId;
  const bank = typeof quizId === "string" && Object.hasOwn(banks, quizId) ? banks[quizId] : undefined;
  if (!bank) return respond({ error: "Unknown quiz." }, 400);

  if (body.action === "start-quiz") {
    const selected = body.questionBankVersion === 1
      ? selectQuestions(bank, Array.isArray(body.previousQuestionIds) ? body.previousQuestionIds : [])
      : bank.slice(0, 5);
    const { data, error } = await admin
      .from("quiz_sessions")
      .insert({ quiz_id: quizId, user_id: userId, questions: selected })
      .select("id")
      .single();
    if (error) return sessionError(error);
    return respond({ sessionId: data.id, questions: selected.map(publicQuestion) });
  }

  const sessionId = body.sessionId;
  if (!isUuid(sessionId)) return respond({ error: "This quiz attempt couldn’t be found. Reload the page to start again." }, 400);

  const { data: session, error: readError } = await admin
    .from("quiz_sessions")
    .select("answers, user_id, submitted_at, started_at, questions")
    .eq("id", sessionId)
    .eq("quiz_id", quizId)
    .maybeSingle();
  if (readError) return sessionError(readError);
  if (!session || (session.user_id && session.user_id !== userId)) {
    return sessionError({ message: "quiz_session_not_found" });
  }
  if (session.submitted_at) return sessionError({ message: "quiz_session_submitted" });
  if (Date.parse(session.started_at) < Date.now() - 86400000) {
    return sessionError({ message: "quiz_session_expired" });
  }
  const assigned: Question[] = session.questions ?? bank.slice(0, 5);
  const questions = Object.fromEntries(assigned.map((question) => [question.id, question]));

  if (body.action === "check-question") {
    const questionId = body.questionId;
    const question = typeof questionId === "string" ? questions[questionId] : undefined;
    const correctOptions = question?.correct;
    if (!correctOptions || !validOptions(body.selectedOptions)) {
      return respond({ error: "Invalid question answer." }, 400);
    }

    const { data: stored, error } = await admin.rpc("save_quiz_answer", {
      p_session_id: sessionId,
      p_user_id: userId,
      p_quiz_id: quizId,
      p_question_id: questionId,
      p_options: body.selectedOptions,
    });
    if (error) return sessionError(error);
    if (!validOptions(stored)) return sessionError(null);

    return respond({
      correct: sameOptions(stored, correctOptions),
      selectedOptions: stored,
      correctOptionIds: correctOptions,
      explanation: question?.explanation ?? null,
    });
  }

  if (body.action !== "submit-quiz") {
    return respond({ error: "Unknown quiz action." }, 400);
  }

  const answerMap = (session.answers ?? {}) as Record<string, unknown>;
  const questionIds = Object.keys(questions);
  if (questionIds.some((questionId) => !validOptions(answerMap[questionId]))) {
    return respond({ error: "Check every answer before you submit the quiz." }, 400);
  }

  const { score, passed, correctQuestionIds } = scoreQuestions(assigned, answerMap);

  const { data: award, error: completeError } = await admin.rpc("complete_quiz_session", {
    p_session_id: sessionId,
    p_user_id: userId,
    p_quiz_id: quizId,
    p_score: score,
  });
  if (completeError) return sessionError(completeError);

  if (award?.totalXp === null || award?.totalXp === undefined) {
    return respond({ score, passed, correctQuestionIds, sessionId });
  }
  const totalXp = Number(award.totalXp);
  return respond({
    score,
    passed,
    correctQuestionIds,
    sessionId,
    xpAwarded: Number(award.xpAwarded),
    totalXp,
    ...getLevel(totalXp),
  });
});
