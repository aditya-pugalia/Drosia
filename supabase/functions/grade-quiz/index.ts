import { createClient } from "npm:@supabase/supabase-js@2";

const quizAnswers: Record<string, Record<string, string[]>> = {
  "quiz-1": { q1: ["A", "B", "C"], q2: ["C"], q3: ["A", "B", "D"], q4: ["A", "B", "C", "D"], q5: ["D"] },
  "quiz-2": { q1: ["C"], q2: ["A", "B", "C"], q3: ["A", "B", "C"], q4: ["A"], q5: ["A"] },
  "quiz-3": { q1: ["B"], q2: ["D"], q3: ["C"], q4: ["D"], q5: ["A", "B", "C", "D"] },
  "quiz-4": { q1: ["C"], q2: ["A", "B", "C", "D"], q3: ["D"], q4: ["A", "B", "C"], q5: ["B"] },
  "quiz-5": { q1: ["A", "B", "C"], q2: ["C"], q3: ["A", "B", "C", "D"], q4: ["A"], q5: ["A"] },
  "quiz-6": { q1: ["B"], q2: ["B"], q3: ["C"], q4: ["B"], q5: ["A", "B", "C", "D"] },
};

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

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return respond({ error: "Method not allowed." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return respond({ error: "Quiz service is not configured on the server." }, 500);
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return respond({ error: "Request body must be valid JSON." }, 400);
  }

  const quizId = body.quizId;
  const questions = typeof quizId === "string" ? quizAnswers[quizId] : undefined;
  if (!questions) return respond({ error: "Unknown quiz." }, 400);

  if (body.action === "check-question") {
    const questionId = body.questionId;
    const correctOptions = typeof questionId === "string" ? questions[questionId] : undefined;
    if (!correctOptions || !validOptions(body.selectedOptions)) {
      return respond({ error: "Invalid question answer." }, 400);
    }

    return respond({
      correct: sameOptions(body.selectedOptions, correctOptions),
      correctOptionIds: correctOptions,
    });
  }

  if (body.action !== "submit-quiz") {
    return respond({ error: "Unknown quiz action." }, 400);
  }

  const answers = body.answers;
  if (!answers || typeof answers !== "object" || Array.isArray(answers)) {
    return respond({ error: "Quiz answers are required." }, 400);
  }

  const answerMap = answers as Record<string, unknown>;
  const questionIds = Object.keys(questions);
  if (
    Object.keys(answerMap).length !== questionIds.length
    || questionIds.some((questionId) => !validOptions(answerMap[questionId]))
  ) {
    return respond({ error: "Submit one valid answer for each quiz question." }, 400);
  }

  const correctQuestionIds = questionIds.filter((questionId) =>
    sameOptions(answerMap[questionId] as string[], questions[questionId])
  );
  const score = Math.round((correctQuestionIds.length / questionIds.length) * 100);
  const passed = score >= 80;

  const authorization = request.headers.get("Authorization");
  const token = authorization?.replace(/^Bearer\s+/i, "");
  const anonymousKey = Deno.env.get("SUPABASE_ANON_KEY");
  let userId: string | null = null;
  if (token && token !== anonymousKey && token.split(".").length === 3) {
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data.user) return respond({ error: "Your session is invalid. Sign in again." }, 401);
    userId = data.user.id;

    const { data: award, error: recordError } = await admin.rpc("record_quiz_attempt", {
      p_user_id: userId,
      p_quiz_id: quizId,
      p_score: score,
    });
    if (recordError) return respond({ error: "Could not save your quiz result." }, 500);

    const totalXp = Number(award.totalXp);
    const level = getLevel(totalXp);
    return respond({
      score,
      passed,
      correctQuestionIds,
      xpAwarded: Number(award.xpAwarded),
      totalXp,
      ...level,
    });
  }

  return respond({ score, passed, correctQuestionIds });
});
