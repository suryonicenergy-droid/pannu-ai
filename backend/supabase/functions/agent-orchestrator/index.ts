import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = createClient(URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
function hex(bytes: ArrayBuffer) {
  return [...new Uint8Array(bytes)].map(x => x.toString(16).padStart(2, "0")).join("");
}
function equal(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function authorized(req: Request) {
  const supplied = req.headers.get("x-pannu-worker-secret") || "";
  if (supplied.length < 40 || supplied.length > 256) return false;
  const { data, error } = await db.from("agent_worker_auth").select("secret_hash").eq("id", 1).maybeSingle();
  if (error || !data?.secret_hash) return false;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(supplied));
  return equal(hex(digest), data.secret_hash);
}

async function cycle() {
  const started = new Date().toISOString();
  const { data: run, error: runError } = await db.from("agent_runs").insert({
    run_type: "autonomous_operations_cycle", status: "running", started_at: started,
    summary: "Master Agent started the scheduled internal operations cycle."
  }).select("id").single();
  if (runError || !run) throw new Error("Could not create agent run: " + (runError?.message || "missing run"));

  const results = { leads_triaged: 0, order_tasks_created: 0, stale_lead_tasks_created: 0, opportunity_tasks_created: 0, warnings: [] as string[] };
  try {
    const { data: leads, error: leadsError } = await db.from("leads")
      .select("id,client_name,email,service,project_brief,budget_range,source,created_at")
      .eq("status", "new").order("created_at", { ascending: true }).limit(25);
    if (leadsError) results.warnings.push("Lead scan: " + leadsError.message.slice(0, 180));
    for (const lead of leads || []) {
      const brief = String(lead.project_brief || "").replace(/\s+/g, " ").slice(0, 900);
      const instructions = [
        "Lead ID: " + lead.id,
        "Client: " + lead.client_name,
        "Service requested: " + lead.service,
        "Budget: " + (lead.budget_range || "Not provided"),
        "Source: " + lead.source,
        "Brief: " + brief,
        "Agent recommendation: review project scope, confirm missing requirements, prepare a draft quotation for owner review. Do not contact the customer or promise a price."
      ].join("\n");
      const { data: existingLeadTask, error: existingLeadTaskError } = await db.from("agent_tasks").select("id")
        .eq("lead_id", lead.id).eq("task_type", "lead_triage_and_quote_prep")
        .in("status", ["awaiting_approval", "approved", "running", "needs_review", "completed"]).limit(1);
      if (existingLeadTaskError) { results.warnings.push("Lead task check " + lead.id + ": " + existingLeadTaskError.message.slice(0, 140)); continue; }
      if (existingLeadTask?.length) {
        await db.from("leads").update({ status: "reviewing", updated_at: new Date().toISOString() }).eq("id", lead.id).eq("status", "new");
        continue;
      }
      const { error: taskError } = await db.from("agent_tasks").insert({
        lead_id: lead.id,
        assigned_agent: "business_agent",
        task_type: "lead_triage_and_quote_prep",
        instructions,
        status: "approved",
        output_summary: "Business Agent authorized for internal intake analysis; no customer contact or price commitment."
      });
      if (taskError) { results.warnings.push("Lead " + lead.id + ": " + taskError.message.slice(0, 140)); continue; }
      const { error: updateError } = await db.from("leads").update({ status: "reviewing", updated_at: new Date().toISOString() }).eq("id", lead.id).eq("status", "new");
      if (updateError) results.warnings.push("Lead status update " + lead.id + ": " + updateError.message.slice(0, 140));
      else results.leads_triaged++;
    }

    const { data: orders, error: ordersError } = await db.from("orders")
      .select("id,customer_name,customer_email,service,scope,agreed_amount_paise,status")
      .eq("status", "pending_review").limit(25);
    if (ordersError) results.warnings.push("Order scan: " + ordersError.message.slice(0, 180));
    for (const order of orders || []) {
      const { data: existing, error: checkError } = await db.from("agent_tasks").select("id")
        .eq("order_id", order.id).eq("task_type", "order_intake_review")
        .in("status", ["awaiting_approval", "approved", "running", "needs_review", "completed"]).limit(1);
      if (checkError) { results.warnings.push("Order task check: " + checkError.message.slice(0, 140)); continue; }
      if (existing?.length) continue;
      const { error: taskError } = await db.from("agent_tasks").insert({
        order_id: order.id, assigned_agent: "operations_agent", task_type: "order_intake_review",
        instructions: "Review order " + order.id + ". Customer: " + order.customer_name + ". Service: " + order.service +
          ". Scope: " + String(order.scope || "").slice(0, 1200) + ". Amount (paise): " +
          (order.agreed_amount_paise ?? "not set") + ". Verify scope, price and delivery requirements. Do not collect payment or change order status.",
        status: "approved",
        output_summary: "Operations Agent authorized for internal order intake review; owner verification remains required before any external commitment."
      });
      if (taskError) results.warnings.push("Order " + order.id + ": " + taskError.message.slice(0, 140));
      else results.order_tasks_created++;
    }

    const staleBefore = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    const { data: stale, error: staleError } = await db.from("leads")
      .select("id,client_name,service,created_at").eq("status", "reviewing").lt("created_at", staleBefore).limit(25);
    if (staleError) results.warnings.push("Stale lead scan: " + staleError.message.slice(0, 180));
    for (const lead of stale || []) {
      const marker = "Lead ID: " + lead.id;
      const { data: existing, error: checkError } = await db.from("agent_tasks").select("id")
        .eq("task_type", "stale_lead_follow_up_review").like("instructions", "%" + marker + "%")
        .in("status", ["awaiting_approval", "approved", "running", "needs_review", "completed"]).limit(1);
      if (checkError) { results.warnings.push("Stale lead task check: " + checkError.message.slice(0, 140)); continue; }
      if (existing?.length) continue;
      const { error: taskError } = await db.from("agent_tasks").insert({
        lead_id: lead.id,
        assigned_agent: "business_agent",
        task_type: "stale_lead_follow_up_review",
        instructions: marker + "\nClient: " + lead.client_name + "\nService: " + lead.service +
          "\nThis lead has remained in review for more than 48 hours. Review the next action and prepare a follow-up draft. Do not send it.",
        status: "approved",
        output_summary: "Business Agent authorized to prepare an internal follow-up draft; owner approval required before sending."
      });
      if (taskError) results.warnings.push("Stale lead " + lead.id + ": " + taskError.message.slice(0, 140));
      else results.stale_lead_tasks_created++;
    }

    const { data: opportunities, error: opportunitiesError } = await db.from("opportunities")
      .select("id,business_name,contact_url,source,status,notes,created_at")
      .in("status", ["To review", "Qualified"]).order("created_at", { ascending: true }).limit(25);
    if (opportunitiesError) results.warnings.push("Opportunity scan: " + opportunitiesError.message.slice(0, 180));
    for (const opportunity of opportunities || []) {
      const { data: existing, error: checkError } = await db.from("agent_tasks").select("id")
        .eq("opportunity_id", opportunity.id).eq("task_type", "opportunity_qualification_research")
        .in("status", ["awaiting_approval", "approved", "running", "needs_review", "completed"]).limit(1);
      if (checkError) { results.warnings.push("Opportunity task check " + opportunity.id + ": " + checkError.message.slice(0, 140)); continue; }
      if (existing?.length) continue;
      const { error: taskError } = await db.from("agent_tasks").insert({
        opportunity_id: opportunity.id,
        assigned_agent: "research_agent",
        task_type: "opportunity_qualification_research",
        instructions: [
          "Opportunity ID: " + opportunity.id,
          "Business: " + opportunity.business_name,
          "Source: " + opportunity.source,
          "Public contact URL: " + (opportunity.contact_url || "Not supplied"),
          "Current status: " + opportunity.status,
          "Existing notes: " + String(opportunity.notes || "").slice(0, 900),
          "Research checklist: verify business identity and location from public sources; find its official website and publicly listed services; assess whether it may need a website, software, or digital marketing; cite source URLs and access dates; record unknowns instead of guessing.",
          "Do not contact the business, collect personal data, or promise pricing. Prepare findings for owner review."
        ].join("\\n"),
        status: "approved",
        output_summary: "Research Agent authorized for internal research-readiness analysis; no outreach or personal-data collection."
      });
      if (taskError) results.warnings.push("Opportunity " + opportunity.id + ": " + taskError.message.slice(0, 140));
      else results.opportunity_tasks_created++;
    }

    const summary = "Autonomous operations cycle: " + results.leads_triaged + " new leads triaged; " +
      results.order_tasks_created + " order review tasks created; " + results.stale_lead_tasks_created +
      " stale-lead review tasks created; " + results.opportunity_tasks_created + " opportunity research tasks queued; " + results.warnings.length + " warnings. No customer messages, payments, price commitments or deployments were made.";
    const status = results.warnings.length ? "partial" : "completed";
    const { error: finishError } = await db.from("agent_runs").update({
      status, finished_at: new Date().toISOString(), opportunities_found: 0,
      drafts_created: results.leads_triaged + results.stale_lead_tasks_created + results.opportunity_tasks_created,
      errors: results.warnings, summary: summary.slice(0, 1950)
    }).eq("id", run.id);
    if (finishError) throw new Error("Could not save run: " + finishError.message);

    await db.from("agent_activity").insert({
      event_type: "autonomous_operations_cycle",
      summary: "Master Agent completed an autonomous operations cycle",
      details: results,
      result: summary
    });
    return { ok: true, run_id: run.id, status, results, summary };
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 500) : "Unknown cycle error";
    await db.from("agent_runs").update({
      status: "failed", finished_at: new Date().toISOString(),
      errors: [{ error: message }], summary: "Autonomous operations cycle failed: " + message
    }).eq("id", run.id);
    await db.from("agent_activity").insert({
      event_type: "autonomous_operations_cycle_failed",
      summary: "Master Agent operations cycle failed",
      details: { error: message }, result: "Failed"
    });
    throw error;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return reply({ error: "POST required" }, 405);
  if (!URL || !SERVICE_KEY) return reply({ error: "Server configuration unavailable" }, 503);
  if (!(await authorized(req))) return reply({ error: "Unauthorized worker request" }, 401);
  const body = await req.json().catch(() => ({}));
  if (body?.mode !== "cycle") return reply({ error: "Unsupported mode" }, 400);
  try { return reply(await cycle()); }
  catch (error) { return reply({ error: error instanceof Error ? error.message : "Cycle failed" }, 500); }
});
