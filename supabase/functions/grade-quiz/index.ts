import { createClient } from "npm:@supabase/supabase-js@2";

const quizAnswers: Record<string, Record<string, string[]>> = {
  "quiz-1": { q1: ["A", "B", "C"], q2: ["C"], q3: ["A", "B", "D"], q4: ["A", "B", "C", "D"], q5: ["D"] },
  "quiz-2": { q1: ["C"], q2: ["A", "B", "C"], q3: ["A", "B", "C"], q4: ["A"], q5: ["A"] },
  "quiz-3": { q1: ["B"], q2: ["D"], q3: ["C"], q4: ["D"], q5: ["A", "B", "C", "D"] },
  "quiz-4": { q1: ["C"], q2: ["A", "B", "C", "D"], q3: ["D"], q4: ["A", "B", "C"], q5: ["B"] },
  "quiz-5": { q1: ["A", "B", "C"], q2: ["C"], q3: ["A", "B", "C", "D"], q4: ["A"], q5: ["A"] },
  "quiz-6": { q1: ["B"], q2: ["B"], q3: ["C"], q4: ["B"], q5: ["A", "B", "C", "D"] },
};

// Shown after an answer is checked, so a wrong answer always says why.
const explanations: Record<string, Record<string, string>> = {
  "quiz-1": {
    "q1": "AI is good at “thinking” tasks like recognizing patterns, understanding language, and solving problems. Building hardware is physical work that people and factory machines do, not AI itself.",
    "q2": "Narrow AI is built for one specific job, like recommending videos or running a voice assistant, and it’s the only type that actually exists today. General AI and superintelligence are still just ideas.",
    "q3": "AGI is hypothetical, but if it existed, it could handle lots of different tasks at about the level of a person. Being stuck on one specific task describes narrow AI, which is the opposite of AGI.",
    "q4": "All four use AI. Hospitals use it to look at medical scans, schools use it to explain subjects, map apps use it to plan routes, and streaming apps use it to recommend shows.",
    "q5": "Traditional programs follow rules that people write, but many AI systems learn patterns from data instead, like a spam filter that learns from examples. The other answers are false because AI does process information, and it runs on all kinds of devices."
  },
  "quiz-2": {
    "q1": "Computers work with numbers, so text, images, and sound have to be converted into a format the model can process first. Nothing gets deleted, shared, or printed.",
    "q2": "Training means learning patterns from data, adjusting internal parameters, and reducing errors. The training data is what the model learns from, so it doesn’t just get deleted.",
    "q3": "A neural network is software made of connected nodes that work together to recognize patterns. It isn’t built out of physical wires.",
    "q4": "Deep learning means using neural networks with multiple layers. Having more layers lets the network find more complicated patterns.",
    "q5": "A language model writes by predicting the next piece of text over and over, based on patterns it learned in training. It doesn’t type, ignore its training, or copy someone else’s answers."
  },
  "quiz-3": {
    "q1": "Google Gemini is an AI chatbot, so you can type or talk to it and it answers in normal language. Excel, a TV remote, and a basic calculator just follow fixed rules.",
    "q2": "Chatbots can answer questions and explain information. They can’t do physical work, and they’re meant to support teachers, not replace them.",
    "q3": "Making practice questions is a good way to study. Turning in AI answers without checking them, skipping the learning, and sharing private information are all ways of misusing AI.",
    "q4": "Image generators turn a written description, called a prompt, into new pictures or videos. They don’t repair, install, or organize anything.",
    "q5": "All four are right. Productivity tools can help with writing, brainstorming, summarizing documents, and organizing schedules."
  },
  "quiz-4": {
    "q1": "How you word a prompt changes how relevant and useful the answer is. It doesn’t affect the computer’s speed, and it can’t guarantee the answer is right, so you still need to check it.",
    "q2": "All four are right. The role, task, context, and output details tell the AI who to be, what to do, what background to use, and how to lay out the answer.",
    "q3": "The long prompt gives a role (biology tutor), a task (explain DNA replication), context (simple language), and an output format (numbered steps). The other prompts are too vague to get a useful answer.",
    "q4": "Practice questions, organized study materials, and feedback on your writing all help you learn. Letting AI replace your own thinking defeats the whole point.",
    "q5": "Prompt iteration means changing your prompt, checking the result, and repeating until the answer is actually useful. If you ask the same question without changing anything, you’ll usually get a similar answer."
  },
  "quiz-5": {
    "q1": "Bias can come from unfair training data, data that leaves some groups out, and biases that were already in older records. Clear and fair testing actually helps reduce bias instead of causing it.",
    "q2": "A hallucination is when AI confidently says something that’s false or made up. That’s why you should check important facts with reliable sources.",
    "q3": "All four are right. Passwords, financial information, private school records, and sensitive personal details should stay out of chatbots, because what you type might be stored or reviewed.",
    "q4": "Turning in AI work as if it’s all yours can break your school’s academic integrity rules, and you also miss out on actually learning. It has nothing to do with whether AI or the internet works.",
    "q5": "AI isn’t always correct or reliable, so a person needs to review important decisions and take responsibility for them. That doesn’t mean AI is useless or that people should stop using technology."
  },
  "quiz-6": {
    "q1": "AI is expected to keep getting better at understanding complicated information and solving hard problems. It will still need data, and it will be used for a lot more than entertainment.",
    "q2": "As AI gets more powerful, people need to think about how safe and reliable it is and how it affects society, not just how much it costs or what it looks like.",
    "q3": "AI is more likely to take over certain tasks and help workers with research and analysis than to wipe out every job or have no effect at all.",
    "q4": "The World Economic Forum’s Future of Jobs Report 2025 expects technology skills, especially AI and big data, to grow the fastest in importance by 2030.",
    "q5": "All four are right. Critical thinking, creativity, communication, and tech literacy all help you adapt as jobs change."
  }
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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

// Database errors we raise on purpose, turned into messages a student can act on.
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

// The publishable key (or the old anon JWT) means a guest. Anything that looks
// like a signed-in user's token must check out, or the request is refused.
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

  const user = await readUser(request, admin);
  if (user.invalid) return respond({ error: "Your session expired. Please sign in again." }, 401);
  const userId = user.userId;

  // A guest who just made an account brings their finished quizzes along.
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
  const questions = typeof quizId === "string" ? quizAnswers[quizId] : undefined;
  if (!questions) return respond({ error: "Unknown quiz." }, 400);

  // Every attempt starts here. The id is random, so nobody can guess another student's attempt.
  if (body.action === "start-quiz") {
    const { data, error } = await admin
      .from("quiz_sessions")
      .insert({ quiz_id: quizId, user_id: userId })
      .select("id")
      .single();
    if (error) return sessionError(error);
    return respond({ sessionId: data.id });
  }

  const sessionId = body.sessionId;
  if (!isUuid(sessionId)) return respond({ error: "This quiz attempt couldn’t be found. Reload the page to start again." }, 400);

  // The first answer checked for a question is locked in. Checking again,
  // even with different choices, grades the answer that was locked in.
  if (body.action === "check-question") {
    const questionId = body.questionId;
    const correctOptions = typeof questionId === "string" ? questions[questionId] : undefined;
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
      explanation: explanations[quizId as string]?.[questionId as string] ?? null,
    });
  }

  if (body.action !== "submit-quiz") {
    return respond({ error: "Unknown quiz action." }, 400);
  }

  // The score comes only from the answers this session locked in, never from the browser.
  const { data: session, error: readError } = await admin
    .from("quiz_sessions")
    .select("answers, user_id, submitted_at")
    .eq("id", sessionId)
    .eq("quiz_id", quizId)
    .maybeSingle();
  if (readError) return sessionError(readError);
  if (!session || (session.user_id && session.user_id !== userId)) {
    return sessionError({ message: "quiz_session_not_found" });
  }
  if (session.submitted_at) return sessionError({ message: "quiz_session_submitted" });

  const answerMap = (session.answers ?? {}) as Record<string, unknown>;
  const questionIds = Object.keys(questions);
  if (questionIds.some((questionId) => !validOptions(answerMap[questionId]))) {
    return respond({ error: "Check every answer before you submit the quiz." }, 400);
  }

  const correctQuestionIds = questionIds.filter((questionId) =>
    sameOptions(answerMap[questionId] as string[], questions[questionId])
  );
  const score = Math.round((correctQuestionIds.length / questionIds.length) * 100);
  const passed = score >= 80;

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
