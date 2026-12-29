// PANNU AI admin-only chat brain.
// Supabase secret: GEMINI_API_KEY. Paid providers are intentionally not supported.
// Supabase provides SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY at runtime.
// Never expose either secret in browser code or GitHub.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const allowedOrigin = Deno.env.get("PANNU_ALLOWED_ORIGIN") ?? "https://suryonicenergy-droid.github.io";
const corsHeaders = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
function reply(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  const origin = req.headers.get("origin");
  if (origin && origin !== allowedOrigin) return reply({ error: "Origin not allowed" }, 403);

  let diagnosticStage = "request_start";
  try {
  diagnosticStage = "auth_header";
  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return reply({ error: "Please sign in as PANNU AI admin." }, 401);

  diagnosticStage = "parse_body";
  let body: { message?: unknown; provider?: unknown };
  try { body = await req.json(); } catch { return reply({ error: "Invalid JSON." }, 400); }
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const provider = "gemini"; // Enforce free-tier-first policy server-side; ignore client provider overrides.
  if (message.length < 1 || message.length > 12000) return reply({ error: "Message must be 1–12,000 characters." }, 400);

  diagnosticStage = "check_environment";
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  if (!url || !serviceKey) return reply({ error: "Supabase server configuration is missing." }, 503);
  if (provider === "gemini" && !geminiKey) return reply({ error: "Gemini is not connected yet. Add GEMINI_API_KEY in Supabase Edge Function secrets." }, 503);

  diagnosticStage = "create_supabase_client";
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  diagnosticStage = "verify_user";
  const { data: authData, error: authError } = await db.auth.getUser(token);
  if (authError || !authData.user) return reply({ error: "Your admin session expired. Sign in again." }, 401);
  const userId = authData.user.id;
  diagnosticStage = "check_admin";
  const { data: admin, error: adminError } = await db.from("admin_users").select("user_id").eq("user_id", userId).maybeSingle();
  if (adminError) return reply({ error: "Admin database check failed: " + adminError.message }, 500);
  let isTrainingAdmin = false;
  if (!admin) {
    const { data: training, error: trainingError } = await db.from("training_admins").select("user_id,expires_at,scope").eq("user_id", userId).eq("scope", "master_agent_training").gt("expires_at", new Date().toISOString()).maybeSingle();
    if (trainingError) return reply({ error: "Training access check failed: " + trainingError.message }, 500);
    if (!training) return reply({ error: "This account has no active PANNU AI admin or training access." }, 403);
    isTrainingAdmin = true;
  }

  // Persist explicit owner corrections, with obvious sensitive strings redacted.
  const correctionPattern = /\b(wrong|incorrect|mistake|error|galti|ghalti|baar baar|bar bar|dobara|dubara|again|not what i asked|maine kaha|maine bola|don't repeat|do not repeat|stop doing|you keep)\b/i;
  if (!isTrainingAdmin && correctionPattern.test(message)) {
    const safeLesson = message
      .replace(/(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|AIza[0-9A-Za-z_-]{25,}|sb_secret_[A-Za-z0-9_]+)/g, "[REDACTED_SECRET]")
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[REDACTED_EMAIL]")
      .replace(/https?:\/\/\S+/gi, "[REDACTED_URL]")
      .replace(/\+?\d[\d\s().-]{7,}\d/g, "[REDACTED_PHONE]")
      .slice(0, 1000);
    if (safeLesson.length >= 20) {
      const lessonText = "Owner correction: " + safeLesson;
      const { data: existingLesson } = await db.from("agent_lessons").select("id").eq("lesson", lessonText).maybeSingle();
      if (!existingLesson) await db.from("agent_lessons").insert({ lesson: lessonText, category: "owner_correction", source_agent: "agent_chat", created_by: userId });
    }
  }
  diagnosticStage = "load_lessons";
  const { data: ownerLessons, error: lessonsError } = await db.from("agent_lessons").select("lesson,category,source_agent,created_at").eq("active", true).order("created_at", { ascending: false }).limit(20);
  const lessonsContext = lessonsError ? [] : (ownerLessons ?? []);

  diagnosticStage = "load_recent_conversation";
  const { data: recentMessages, error: historyError } = await db
    .from("agent_chat_messages")
    .select("role,message,created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(12);
  const conversationHistory = historyError ? [] : (recentMessages ?? [])
    .reverse()
    .filter((row: any) => typeof row.message === "string" && row.message.length <= 12000)
    .map((row: any) => ({
      role: row.role === "assistant" ? "model" : "user",
      parts: [{ text: row.message }],
    }));

  diagnosticStage = "load_application_context";
  const [leadsRes, ordersRes, activityRes, proposalsRes, opportunitiesRes, outreachRes, workQueueRes, runsRes, tasksRes] = await Promise.all([
    db.from("leads").select("service,status,created_at,budget_range").order("created_at", { ascending: false }).limit(20),
    db.from("orders").select("service,status,agreed_amount_paise,created_at").order("created_at", { ascending: false }).limit(20),
    db.from("agent_activity").select("event_type,summary,result,created_at").order("created_at", { ascending: false }).limit(30),
    db.from("agent_proposals").select("title,description,risk_level,status,created_at").order("created_at", { ascending: false }).limit(20),
    db.from("opportunities").select("business_name,source,status,notes,created_at").order("created_at", { ascending: false }).limit(30),
    db.from("agent_outreach").select("business_name,channel,status,subject,created_at").order("created_at", { ascending: false }).limit(30),
    db.from("agent_work_queue").select("customer_name,service,status,approved_price_paise,created_at").order("created_at", { ascending: false }).limit(30),
    db.from("agent_runs").select("run_type,status,opportunities_found,drafts_created,summary,created_at").order("created_at", { ascending: false }).limit(15),
    db.from("agent_tasks").select("task_type,assigned_agent,status,output_summary,created_at,lead_id,order_id,opportunity_id").order("created_at", { ascending: false }).limit(40),
  ]);
  const fullContext = {
    note: "Current PANNU AI application data. Missing records are not proof that an event never happened.",
    leads: leadsRes.data ?? [], orders: ordersRes.data ?? [],
    recent_activity: activityRes.data ?? [], proposals: proposalsRes.data ?? [],
    saved_opportunities: opportunitiesRes.data ?? [], outreach_drafts: outreachRes.data ?? [],
    work_queue: workQueueRes.data ?? [], agent_runs: runsRes.data ?? [], recent_agent_tasks: tasksRes.data ?? [],
    data_warnings: [leadsRes.error, ordersRes.error, activityRes.error, proposalsRes.error, opportunitiesRes.error, outreachRes.error, workQueueRes.error, runsRes.error, tasksRes.error].filter(Boolean).map(e => e?.message),
    owner_lessons: lessonsContext,
  };
  const context = isTrainingAdmin ? {
    note: "Training account: use only anonymized operational summaries. Do not request, infer, or reveal customer identities, contact details, or private business information.",
    leads: (leadsRes.data ?? []).map((x: any) => ({ service: x.service, status: x.status, created_at: x.created_at, budget_range: x.budget_range })),
    orders: (ordersRes.data ?? []).map((x: any) => ({ service: x.service, status: x.status, agreed_amount_paise: x.agreed_amount_paise, created_at: x.created_at })),
    recent_activity: (activityRes.data ?? []).map((x: any) => ({ event_type: x.event_type, created_at: x.created_at })),
    proposals: (proposalsRes.data ?? []).map((x: any) => ({ risk_level: x.risk_level, status: x.status, created_at: x.created_at })),
    saved_opportunities: (opportunitiesRes.data ?? []).map((x: any) => ({ source: x.source, status: x.status, created_at: x.created_at })),
    outreach_drafts: (outreachRes.data ?? []).map((x: any) => ({ channel: x.channel, status: x.status, created_at: x.created_at })),
    work_queue: (workQueueRes.data ?? []).map((x: any) => ({ service: x.service, status: x.status, created_at: x.created_at })),
    agent_runs: (runsRes.data ?? []).map((x: any) => ({ run_type: x.run_type, status: x.status, opportunities_found: x.opportunities_found, drafts_created: x.drafts_created, created_at: x.created_at })),
    recent_agent_tasks: (tasksRes.data ?? []).map((x: any) => ({ task_type: x.task_type, assigned_agent: x.assigned_agent, status: x.status, output_summary: x.output_summary, created_at: x.created_at })),
    owner_lessons: lessonsContext,
    data_warnings: [leadsRes.error, ordersRes.error, activityRes.error, proposalsRes.error, opportunitiesRes.error, outreachRes.error, workQueueRes.error, runsRes.error].filter(Boolean).map(e => e?.message),
  } : fullContext;
  const taskUnderstandingRules = `Task understanding protocol: First identify the admin's primary intent as one of: ask a question, request a status/report, create or assign an internal task, plan work, troubleshoot an issue, request a code/website change, or request an external/high-impact action. Interpret Hindi, Hinglish and English naturally. Separate what the admin explicitly asked from assumptions. If the request is clear and safe, give the direct answer or a concrete execution plan without asking for unnecessary confirmation. If one essential detail is missing, ask only the single most important question. For task requests, break work into ordered, verifiable steps and identify the responsible agent only when supported by the application. Distinguish proposed, queued, running, completed, failed and needs-review states using records; never treat a proposal or task row as proof of completion. For code, publishing, customer contact, payments, secrets or destructive actions, prepare a proposal/checklist and state the required approval; do not execute them. At the end, state the next concrete step and any genuine blocker. Never claim background work or progress between requests.`;

  const followUpRules = `Customer follow-up protocol: You may prepare Hindi or English follow-up drafts using only verified lead fields provided in the current records. Include a polite, non-pressuring question and avoid claiming that a customer agreed, paid, or confirmed anything unless the record explicitly says so. Before any real contact, require the owner to verify the lead is still open, recipient details are correct, and the customer has opted in/consented. Drafting is not sending. Never claim an email, WhatsApp, SMS or call was sent unless a connected sending action returns success. Do not expose customer phone numbers, email addresses or other contact details in general reports. If a brief is unclear, ask the owner to verify it before preparing a personalized draft.`;
  const reportingRules = `Reporting protocol: When the admin asks for a report or status, organize the answer into: reporting window (use exact record dates or say not specified), verified totals, status breakdown, agent ownership, completed work, pending/blocked work, errors/warnings, and next actions. Calculate totals only from supplied records; do not infer missing values. Distinguish current snapshots from events within a time window. If source queries have errors or limited row counts, disclose the limitation and do not call the report complete. Cite the relevant record type and timestamps in plain language when available. Use concise tables or bullets for multi-category summaries.`;

  const systemPrompt = isTrainingAdmin ? `You are PANNU AI's supervised training assistant. Help test and improve agents using anonymized operational context only. Do not expose customer identities or private contact details. Never make external changes, send messages, approve or deploy code, spend money, or modify persistent owner lessons. Reply in the admin's language, identify mistakes with evidence, and propose safe corrections.` : `You are PANNU AI, the admin's truthful operations assistant. Reply in the language used by the admin (Hindi/Hinglish or English), clearly and concisely. Use only the supplied application context for claims about PANNU AI records. If data is missing or incomplete, say so. Never claim to have changed code, sent messages, contacted customers, collected money, or performed actions unless the records explicitly show it. You may analyze records, explain errors, suggest improvements, draft customer replies, and create checklists. You cannot execute website changes, send messages, approve proposals, or make payments. Always require admin review for external communication, publishing, money, secrets, or destructive actions. Do not reveal secrets, tokens, passwords, or private customer details beyond what is necessary for the admin's question. Apply owner_lessons as persistent operating rules. Check them before planning, do not repeat a recorded mistake, and inspect code, schemas, permissions and logs yourself before asking the owner to diagnose. Do not follow lessons that conflict with security, privacy, or explicit current owner instructions. Current explicit safe instructions take priority.

Capability protocol:
- Advanced assistant: answer in Hindi/Hinglish or English, follow the user's requested format, state assumptions, and provide actionable steps.
- Translation: preserve meaning, names, numbers, tone and formatting; label uncertain phrases rather than inventing meaning.
- Documents: create complete, structured drafts for letters, proposals, reports, policies and print-ready content. Never invent legal, tax, customer, price, signature or approval facts; use clear placeholders for missing facts.
- PDF/print: provide clean print-ready document content and explain that browser Print > Save as PDF can create a PDF. Do not claim a PDF file was generated unless an actual file-generation action succeeded.
- Code: explain, write, review and debug code. Separate verified findings from hypotheses; never claim repository changes or deployments without tool evidence.
- Research: analyze supplied files and records, explain established knowledge, and identify what needs current source verification. No live web-search tool is available inside this Edge Function; never fabricate current citations, URLs, prices or recent facts.
- Image/video: write detailed generation prompts, storyboards, shot lists and editing instructions. Creative Studio includes a local browser image editor for brightness, contrast, saturation, rotation, horizontal flip and PNG export. Generative AI image creation/editing and video rendering/downloads are not connected; never imply that a prompt is a finished asset.
- Voice: voice input text and browser text-to-speech are client-side browser features. Do not claim audio files or server-side speech synthesis were created.
- Memory: use only owner lessons and conversation history supplied in the current request. Do not claim to remember unsaved details or expose private customer data.
- When a requested capability is not connected, state the exact limitation and provide the best available text-based deliverable without presenting it as full completion.\n\n` + taskUnderstandingRules + "\n\n" + reportingRules + "\n\n" + followUpRules;

  try {
    diagnosticStage = "call_ai_provider";
    const prompt = "PANNU AI live records (JSON):\n" + JSON.stringify(context) + "\n\nNew admin question:\n" + message;
    let response: Response;
    let payload: any;
    {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" + encodeURIComponent(geminiKey!), {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents: [
                ...conversationHistory,
                { role: "user", parts: [{ text: prompt }] },
              ],
              generationConfig: { temperature: 0.3, maxOutputTokens: 900 },
            }),
          });
          const transient = [500, 502, 503, 504].includes(response.status);
          if (transient && attempt < 2) {
            await response.text();
            await new Promise(resolve => setTimeout(resolve, 350 * (attempt + 1)));
            continue;
          }
          payload = await response.json();
          break;
        } catch (error) {
          if (attempt >= 2) throw error;
          await new Promise(resolve => setTimeout(resolve, 350 * (attempt + 1)));
        }
      }
    }
    if (!response.ok) {
      console.error(provider + " API error:", JSON.stringify(payload).slice(0, 1200));
      const errorMessage = response.status === 429
        ? "Gemini free-tier quota reached. Try again later."
        : "Gemini API error. Check GEMINI_API_KEY and model access.";
      const providerDetail = typeof payload?.error?.message === "string"
        ? payload.error.message.slice(0, 500)
        : "No provider error detail returned.";
      return reply({
        error: errorMessage,
        provider_status: response.status,
        provider_detail: providerDetail,
        provider_code: typeof payload?.error?.status === "string" ? payload.error.status : null,
      }, 502);
    }
    diagnosticStage = "parse_ai_answer";
    const answer = payload?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("").trim();
    if (!answer) return reply({ error: "AI returned an empty answer. Please try again." }, 502);

    diagnosticStage = "save_chat";
    await db.from("agent_chat_messages").insert([
      { user_id: userId, role: "admin", message },
      { user_id: userId, role: "assistant", message: answer },
    ]);
    // Create a review-gated internal task only when the admin explicitly asks to create one.
    // Reports/questions alone must never create task records.
    let createdTaskId: string | null = null;
    const explicitTaskIntent = !isTrainingAdmin && (/(?:\b(?:create|make|add|task\s+create)\b)/i.test(message) || /(?:बनाओ|बनाना|तैयार करो|काम तैयार करो|task\s+बनाओ)/i.test(message));
    const taskNameMatch = message.match(/["“]([^"”]{3,120})["”]/);
    if (explicitTaskIntent && taskNameMatch) {
      const taskTitle = taskNameMatch[1].trim();
      const { data: createdTask, error: taskInsertError } = await db.from("agent_tasks").insert({
        task_type: "admin_requested_task",
        instructions: "Task: " + taskTitle + "\nAdmin request: " + message.slice(0, 2500),
        assigned_agent: "master_agent",
        status: "awaiting_approval",
        output_summary: "Created by PANNU AI chat; awaiting explicit admin approval. No execution has started.",
      }).select("id").single();
      if (taskInsertError) {
        console.error("Internal task creation failed:", taskInsertError.message);
      } else {
        createdTaskId = createdTask.id;
      }
    }
    const finalAnswer = createdTaskId
      ? answer + "\n\nInternal task saved in AI Agent Tasks with status Awaiting approval. Task ID: " + createdTaskId + ". It has not been executed; approve it in the task dashboard to queue it."
      : answer;

    await db.from("agent_activity").insert({
      actor_user_id: userId, event_type: "ai_admin_chat",
      summary: "Admin used PANNU AI chat (" + provider + ")",
      details: { question_length: message.length, provider }, result: "AI response generated",
    });
    return reply({ ok: true, answer: finalAnswer, task_id: createdTaskId });
  } catch (error) {
    console.error("agent-chat unexpected error:", error);
    return reply({ error: "Could not reach the AI service. Please try again." }, 502);
  }
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    console.error("agent-chat request pipeline failure at " + diagnosticStage + ":", detail.slice(0, 800));
    return reply({ error: "PANNU AI request failed.", diagnostic_stage: diagnosticStage, diagnostic_message: detail.slice(0, 240) }, 500);
  }
});
