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

  try {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!token) return reply({ error: "Please sign in as PANNU AI admin." }, 401);
    const body = await req.json().catch(() => ({}));
    const service = typeof body.service === "string" ? body.service.trim().slice(0, 100) : "";
    const location = typeof body.location === "string" ? body.location.trim().slice(0, 100) : "";
    const extra = typeof body.extra === "string" ? body.extra.trim().slice(0, 100) : "";
    if (service.length < 2 || location.length < 2) return reply({ error: "Enter a service and location." }, 400);

    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const geminiKey = Deno.env.get("GEMINI_API_KEY");
    if (!url || !serviceKey || !geminiKey) return reply({ error: "Server configuration missing. Check Supabase secrets." }, 503);
    const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: auth, error: authError } = await db.auth.getUser(token);
    if (authError || !auth.user) return reply({ error: "Admin session expired. Sign in again." }, 401);
    const { data: admin, error: adminError } = await db.from("admin_users").select("user_id").eq("user_id", auth.user.id).maybeSingle();
    if (adminError) return reply({ error: "Admin verification failed." }, 500);
    if (!admin) return reply({ error: "This account is not an authorized PANNU AI admin." }, 403);

    const prompt = `Use Google Search to discover up to 8 REAL, publicly listed businesses in ${location} that are plausible customers for ${service}. Additional focus: ${extra || "businesses with weak, missing, or outdated online presence"}. Prefer small local businesses and publicly visible business listings. Return only businesses with evidence in search results. Never invent a business, URL, phone, address, need, or contact. Do not infer that a business needs the service unless there is evidence; label this as a potential fit, not confirmed demand. Exclude duplicates and closed businesses when evidence says closed. Respond ONLY as JSON array, each object: {"business_name":"...","website_or_contact_url":"https://... or empty","category":"...","location":"...","public_evidence":"short evidence summary with source names","potential_fit":"why service may be relevant, clearly marked as hypothesis","confidence":"high|medium|low"}. If fewer than 8 can be verified, return fewer. If none, return [].`;
    let response: Response | undefined;
    let provider: any = {};
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            tools: [{ google_search: {} }],
            generationConfig: { temperature: 0.2 },
          }),
        });
        if ([500, 502, 503, 504].includes(response.status) && attempt < 2) {
          await response.text();
          await new Promise(resolve => setTimeout(resolve, 400 * (attempt + 1)));
          continue;
        }
        provider = await response.json().catch(() => ({}));
        break;
      } catch (error) {
        if (attempt >= 2) throw error;
        await new Promise(resolve => setTimeout(resolve, 400 * (attempt + 1)));
      }
    }
    if (!response) return reply({ error: "Gemini search is temporarily unavailable. Please try again later." }, 503);
    if (!response.ok) {
      const status = response.status === 429 ? 429 : [500, 502, 503, 504].includes(response.status) ? 503 : 502;
      const providerMessage = typeof provider?.error?.message === "string" ? provider.error.message.slice(0, 220) : "No provider message returned.";
      return reply({ error: status === 429 ? "Gemini search quota/rate limit reached. Try later." : "Live search provider rejected the request.", provider_status: response.status, provider_message: providerMessage, model: "gemini-3.5-flash-lite" }, status);
    }
    const parts = provider?.candidates?.[0]?.content?.parts ?? [];
    const text = parts.map((p: any) => p.text ?? "").join("").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    let parsed: any;
    try { parsed = JSON.parse(text); } catch { return reply({ error: "Search returned an unreadable result. Please retry." }, 502); }
    if (!Array.isArray(parsed)) return reply({ error: "Search response format was invalid." }, 502);
    const grounding = provider?.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const sources = grounding.map((g: any) => g.web?.uri ? { title: g.web.title ?? "Public web source", url: g.web.uri } : null).filter(Boolean).slice(0, 20);
    if (!sources.length) return reply({ error: "Google Search did not return verifiable source links. No prospects were saved; please retry with a broader location or service." }, 502);
    const candidates = parsed.slice(0, 8).filter((x: any) => typeof x.business_name === "string" && x.business_name.trim().length > 1).map((x: any) => ({
      business_name: x.business_name.trim().slice(0, 120),
      contact_url: typeof x.website_or_contact_url === "string" && /^https?:\/\//i.test(x.website_or_contact_url) ? x.website_or_contact_url : null,
      source: "Gemini Google Search",
      status: "To review",
      notes: ["Category: " + String(x.category ?? "Not verified"), "Location: " + String(x.location ?? location), "Public evidence: " + String(x.public_evidence ?? "Not supplied"), "Potential fit (hypothesis): " + String(x.potential_fit ?? "Not assessed"), "Confidence: " + String(x.confidence ?? "low")].join("\n").slice(0, 1200),
    }));
    let saved = 0;
    for (const item of candidates) {
      let query = db.from("opportunities").select("id").eq("business_name", item.business_name);
      query = item.contact_url ? query.eq("contact_url", item.contact_url) : query.is("contact_url", null);
      const { data: existing, error: lookupError } = await query.maybeSingle();
      if (lookupError) continue;
      if (existing) continue;
      const { error: insertError } = await db.from("opportunities").insert(item);
      if (!insertError) saved++;
    }
    await db.from("agent_activity").insert({
      event_type: "customer_discovery_search",
      summary: "Customer discovery searched " + location + " for " + service + "; found " + candidates.length + " candidate(s), saved " + saved + ".",
      result: { service, location, found: candidates.length, saved, source_count: sources.length },
    });
    return reply({ success: true, candidates, saved, sources, note: "Potential customers only. Verify each business and evidence manually before outreach. No messages were sent." });
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message.slice(0, 250) : "Unexpected discovery error." }, 500);
  }
});