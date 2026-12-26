// PANNU AI admin-only chat brain.
// Optional Supabase secrets: GEMINI_API_KEY and ANTHROPIC_API_KEY. Claude API usage is paid.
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

  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return reply({ error: "Please sign in as PANNU AI admin." }, 401);

  let body: { message?: unknown; provider?: unknown };
  try { body = await req.json(); } catch { return reply({ error: "Invalid JSON." }, 400); }
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const provider = body.provider === "claude" ? "claude" : "gemini";
  if (message.length < 1 || message.length > 3000) return reply({ error: "Message must be 1–3000 characters." }, 400);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  const anthropicKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!url || !serviceKey) return reply({ error: "Supabase server configuration is missing." }, 503);
  if (provider === "gemini" && !geminiKey) return reply({ error: "Gemini is not connected yet. Add GEMINI_API_KEY in Supabase Edge Function secrets." }, 503);
  if (provider === "claude" && !anthropicKey) return reply({ error: "Claude API is not configured. Add ANTHROPIC_API_KEY in Supabase Edge Function secrets. Note: Anthropic API usage is paid; do not enable it unless you approve the cost." }, 503);

  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await db.auth.getUser(token);
  if (authError || !authData.user) return reply({ error: "Your admin session expired. Sign in again." }, 401);
  const userId = authData.user.id;
  const { data: admin, error: adminError } = await db.from("admin_users").select("user_id").eq("user_id", userId).maybeSingle();
  if (adminError) return reply({ error: "Admin database check failed: " + adminError.message + ". Function project: " + new URL(url).host }, 500);
  if (!admin) return reply({ error: "No admin_users record found for signed-in email " + (authData.user.email ?? "(email unavailable)") + ". Function project: " + new URL(url).host + ". Confirm this is the PANNU AI Supabase project." }, 403);

  const [leadsRes, ordersRes, activityRes, proposalsRes, opportunitiesRes, outreachRes, workQueueRes, runsRes] = await Promise.all([
    db.from("leads").select("service,status,created_at,budget_range").order("created_at", { ascending: false }).limit(20),
    db.from("orders").select("service,status,agreed_amount_paise,created_at").order("created_at", { ascending: false }).limit(20),
    db.from("agent_activity").select("event_type,summary,result,created_at").order("created_at", { ascending: false }).limit(30),
    db.from("agent_proposals").select("title,description,risk_level,status,created_at").order("created_at", { ascending: false }).limit(20),
    db.from("opportunities").select("business_name,source,status,notes,created_at").order("created_at", { ascending: false }).limit(30),
    db.from("agent_outreach").select("business_name,channel,status,subject,created_at").order("created_at", { ascending: false }).limit(30),
    db.from("agent_work_queue").select("customer_name,service,status,approved_price_paise,created_at").order("created_at", { ascending: false }).limit(30),
    db.from("agent_runs").select("run_type,status,opportunities_found,drafts_created,summary,created_at").order("created_at", { ascending: false }).limit(15),
  ]);
  const context = {
    note: "This is current PANNU AI application data. Missing records are not proof that an event never happened.",
    leads: leadsRes.data ?? [], orders: ordersRes.data ?? [],
    recent_activity: activityRes.data ?? [], proposals: proposalsRes.data ?? [],
    saved_opportunities: opportunitiesRes.data ?? [], outreach_drafts: outreachRes.data ?? [],
    work_queue: workQueueRes.data ?? [], agent_runs: runsRes.data ?? [],
    data_warnings: [leadsRes.error, ordersRes.error, activityRes.error, proposalsRes.error, opportunitiesRes.error, outreachRes.error, workQueueRes.error, runsRes.error].filter(Boolean).map(e => e?.message),
  };
  const systemPrompt = `You are PANNU AI, the admin's truthful operations assistant. Reply in the language used by the admin (Hindi/Hinglish or English), clearly and concisely. Use only the supplied application context for claims about PANNU AI records. If data is missing or incomplete, say so. Never claim to have changed code, sent messages, contacted customers, collected money, or performed actions unless the records explicitly show it. You may analyze records, explain errors, suggest improvements, draft customer replies, and create checklists. You cannot execute website changes, send messages, approve proposals, or make payments. Always require admin review for external communication, publishing, money, secrets, or destructive actions. Do not reveal secrets, tokens, passwords, or private customer details beyond what is necessary for the admin's question.`;

  try {
    const prompt = "PANNU AI live records (JSON):\\n" + JSON.stringify(context) + "\\n\\nAdmin question:\\n" + message;
    let response: Response;
    let payload: any;
    if (provider === "claude") {
      response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": anthropicKey!, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({ model: "claude-haiku-5-5", max_tokens: 900, system: systemPrompt, messages: [{ role: "user", content: prompt }] }),
      });
      payload = await response.json();
    } else {
      response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" + encodeURIComponent(geminiKey!), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 900 },
        }),
      });
      payload = await response.json();
    }
    if (!response.ok) {
      console.error(provider + " API error:", JSON.stringify(payload).slice(0, 1200));
      const errorMessage = response.status === 429
        ? (provider === "gemini" ? "Gemini free-tier quota reached. Try again later." : "Claude API rate limit reached. Check your Anthropic account.")
        : (provider === "claude" ? "Claude API error. Check ANTHROPIC_API_KEY and Anthropic API account." : "Gemini API error. Check GEMINI_API_KEY and model access.");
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
    const answer = (provider === "claude"
      ? payload?.content?.map((p: { type?: string; text?: string }) => p.type === "text" ? p.text ?? "" : "").join("")
      : payload?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("")
    ).trim();
    if (!answer) return reply({ error: "AI returned an empty answer. Please try again." }, 502);

    await db.from("agent_chat_messages").insert([
      { user_id: userId, role: "admin", message },
      { user_id: userId, role: "assistant", message: answer },
    ]);
    await db.from("agent_activity").insert({
      actor_user_id: userId, event_type: "ai_admin_chat",
      summary: "Admin used PANNU AI chat (" + provider + ")",
      details: { question_length: message.length, provider }, result: "AI response generated",
    });
    return reply({ ok: true, answer });
  } catch (error) {
    console.error("agent-chat unexpected error:", error);
    return reply({ error: "Could not reach the AI service. Please try again." }, 502);
  }
});
