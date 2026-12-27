// PANNU AI public lead intake. Deploy as: supabase/functions/lead-intake/index.ts
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are supplied by Supabase at runtime.
// Never place the service-role key in the website or GitHub repository.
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
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  const contentLength = Number(req.headers.get("content-length") || "0");
  if (contentLength > 12000) return reply({ error: "Request is too large." }, 413);

  const origin = req.headers.get("origin");
  if (origin && origin !== allowedOrigin) return reply({ error: "Origin not allowed" }, 403);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return reply({ error: "Invalid JSON" }, 400); }

  const client_name = typeof body.client_name === "string" ? body.client_name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const service = typeof body.service === "string" ? body.service.trim() : "";
  const project_brief = typeof body.project_brief === "string" ? body.project_brief.trim() : "";
  const budget_range = typeof body.budget_range === "string" ? body.budget_range.trim().slice(0,80) : null;
  const company_website = typeof body.company_website === "string" ? body.company_website.trim() : "";

  // Silently discard automated form submissions caught by the honeypot.
  if (company_website) return reply({ ok: true, received: true }, 201);

  if (client_name.length < 2 || client_name.length > 100) return reply({ error: "Enter a name between 2 and 100 characters." }, 400);
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply({ error: "Enter a valid email address." }, 400);
  if (service.length < 2 || service.length > 80) return reply({ error: "Choose a valid service." }, 400);
  if (project_brief.length < 10 || project_brief.length > 3000) return reply({ error: "Project details must be 10–3000 characters." }, 400);

  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return reply({ error: "Backend is not configured yet." }, 503);

  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await supabase.from("leads").insert({
    client_name, email, service, project_brief, budget_range, source: "pannu-ai-website"
  }).select("id, created_at").single();

  if (error) {
    console.error("lead-intake insert failed:", error.message);
    return reply({ error: "Could not save your enquiry. Please try again later." }, 500);
  }

  // Record successful intake in the permanent PANNU AI activity ledger.
  const { error: activityError } = await supabase.from("agent_activity").insert({
    event_type: "new_enquiry",
    summary: `New customer enquiry received: ${service}`,
    details: { lead_id: data.id, source: "pannu-ai-website" },
    result: "Enquiry saved successfully"
  });
  if (activityError) console.error("lead-intake activity log failed:", activityError.message);

  return reply({ ok: true, lead_id: data.id, received_at: data.created_at }, 201);
});