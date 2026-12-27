import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const PROJECT_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const BASE_URL = "https://suryonicenergy-droid.github.io/pannu-ai/";
const PAGES = [
  "index.html", "assistant.html", "creative-studio.html", "website-builder.html",
  "business-agent.html", "opportunity-finder.html", "agent-center.html",
  "agent-control.html", "admin.html", "admin-enquiries.html",
  "admin-orders.html", "admin-tasks.html", "master-agent.html"
];
const db = createClient(PROJECT_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
  });
}
function hex(bytes: ArrayBuffer) {
  return [...new Uint8Array(bytes)].map(x => x.toString(16).padStart(2, "0")).join("");
}
function constantTimeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function authenticate(req: Request) {
  const supplied = req.headers.get("x-pannu-worker-secret") || "";
  if (supplied.length < 40 || supplied.length > 256) return false;
  const { data, error } = await db.from("agent_worker_auth").select("secret_hash").eq("id", 1).maybeSingle();
  if (error || !data?.secret_hash) return false;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(supplied));
  return constantTimeEqual(hex(digest), data.secret_hash);
}
async function checkPage(path: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(new URL(path, BASE_URL), {
      method: "GET", redirect: "follow", cache: "no-store", signal: controller.signal,
      headers: { "User-Agent": "PANNU-AI-Health-Monitor/1.0" }
    });
    if (!response.ok) return { path, ok: false, issue: "HTTP " + response.status };
    const html = await response.text();
    const hasTitle = /<title\b[^>]*>[\s\S]*?\S[\s\S]*?<\/title>/i.test(html);
    const hasH1 = /<h1\b[^>]*>[\s\S]*?\S[\s\S]*?<\/h1>/i.test(html);
    return { path, ok: true, hasTitle, hasH1, issue: !hasTitle || !hasH1 ? "Missing title or H1" : null };
  } catch (error) {
    return { path, ok: false, issue: error instanceof Error ? error.message.slice(0, 160) : "Fetch failed" };
  } finally {
    clearTimeout(timeout);
  }
}
async function runHealthCheck() {
  const checks = await Promise.all(PAGES.map(checkPage));
  const failed = checks.filter(x => !x.ok);
  const missing = checks.filter(x => x.ok && (!x.hasTitle || !x.hasH1));
  const tableNames = ["leads", "orders", "opportunities", "agent_proposals", "agent_tasks", "agent_work_queue"];
  const counts: Record<string, number | null> = {};
  const dbErrors: string[] = [];
  await Promise.all(tableNames.map(async name => {
    const { count, error } = await db.from(name).select("id", { count: "exact", head: true });
    counts[name] = error ? null : (count ?? 0);
    if (error) dbErrors.push(name + ": " + error.message.slice(0, 160));
  }));
  const issues = [
    ...failed.map(x => x.path + ": " + x.issue),
    ...missing.map(x => x.path + ": " + x.issue),
    ...dbErrors
  ];
  return {
    checked_pages: checks.length,
    pages_failed: failed.map(x => ({ path: x.path, issue: x.issue })),
    pages_missing_title_or_h1: missing.map(x => x.path),
    database_counts: counts,
    database_errors: dbErrors,
    issues
  };
}
function countBy(rows: Array<Record<string, unknown>>, key: string) {
  const counts: Record<string, number> = {};
  for (const row of rows) {
    const value = String(row[key] ?? "unknown");
    counts[value] = (counts[value] ?? 0) + 1;
  }
  return counts;
}
async function dailyOperationsSummary(health: any) {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const [activity, proposals, leads, orders, work, tasks] = await Promise.all([
    db.from("agent_activity").select("event_type,created_at").gte("created_at", since).limit(200),
    db.from("agent_proposals").select("status,risk_level").limit(200),
    db.from("leads").select("service,status,created_at").gte("created_at", since).limit(200),
    db.from("orders").select("service,status,created_at").gte("created_at", since).limit(200),
    db.from("agent_work_queue").select("status,created_at").gte("created_at", since).limit(200),
    db.from("agent_tasks").select("assigned_agent,status,created_at").gte("created_at", since).limit(200)
  ]);
  const warnings = [activity.error, proposals.error, leads.error, orders.error, work.error, tasks.error]
    .filter(Boolean).map(e => e!.message.slice(0, 160));
  const activityCounts = countBy(activity.data ?? [], "event_type");
  const proposalStatuses = countBy(proposals.data ?? [], "status");
  const leadStatuses = countBy(leads.data ?? [], "status");
  const orderStatuses = countBy(orders.data ?? [], "status");
  const workStatuses = countBy(work.data ?? [], "status");
  const taskStatuses = countBy(tasks.data ?? [], "status");
  const taskAgents = countBy(tasks.data ?? [], "assigned_agent");
  const details = {
    window: "last_24_hours",
    website_health: health,
    new_leads: (leads.data ?? []).length,
    lead_statuses: leadStatuses,
    new_orders: (orders.data ?? []).length,
    order_statuses: orderStatuses,
    proposal_statuses: proposalStatuses,
    new_work_items: (work.data ?? []).length,
    work_statuses: workStatuses,
    new_agent_tasks: (tasks.data ?? []).length,
    agent_task_statuses: taskStatuses,
    agent_task_owners: taskAgents,
    activity_by_type: activityCounts,
    warnings
  };
  const summary = [
    "Daily operations summary (last 24 hours).",
    "Website: " + health.checked_pages + " pages checked; " + health.pages_failed.length + " failures; " + health.pages_missing_title_or_h1.length + " title/H1 issues.",
    "New leads: " + details.new_leads + " (" + JSON.stringify(leadStatuses) + ").",
    "New orders: " + details.new_orders + " (" + JSON.stringify(orderStatuses) + ").",
    "Proposals: " + JSON.stringify(proposalStatuses) + ".",
    "New work items: " + details.new_work_items + " (" + JSON.stringify(workStatuses) + ").",
    "Agent tasks: " + details.new_agent_tasks + " (" + JSON.stringify(taskAgents) + "; " + JSON.stringify(taskStatuses) + ").",
    "Recent activity: " + JSON.stringify(activityCounts) + ".",
    "No customer messages, payments, bids or code deployments were performed automatically."
  ].join(" ");
  return { summary: summary.slice(0, 1800), details, warnings };
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "POST required" }, 405);
  if (!PROJECT_URL || !SERVICE_KEY) return json({ error: "Server configuration unavailable" }, 503);
  if (!(await authenticate(req))) return json({ error: "Unauthorized worker request" }, 401);
  const body = await req.json().catch(() => ({}));
  const mode = body?.mode === "daily_summary" ? "daily_summary" : "health";
  const startedAt = new Date().toISOString();
  const runType = mode === "daily_summary" ? "daily_operations_summary" : "scheduled_health_monitor";
  const { data: run, error: runError } = await db.from("agent_runs").insert({
    run_type: runType, status: "running", started_at: startedAt,
    summary: "Scheduled PANNU AI worker started."
  }).select("id").single();
  if (runError || !run) return json({ error: "Could not create worker run record" }, 500);

  try {
    const health = await runHealthCheck();
    let summary = "Scheduled health check: " + health.checked_pages + " pages checked; " +
      health.pages_failed.length + " page failures; " +
      health.pages_missing_title_or_h1.length + " metadata/headings issues.";
    let status = health.issues.length ? "partial" : "completed";
    let daily: any = null;
    if (mode === "daily_summary") {
      daily = await dailyOperationsSummary(health);
      summary = daily.summary;
      if (daily.warnings.length) status = "partial";
    }
    const finishedAt = new Date().toISOString();
    const errors = [...health.issues, ...(daily?.warnings ?? [])];
    const { error: updateError } = await db.from("agent_runs").update({
      status, finished_at: finishedAt, opportunities_found: 0, drafts_created: 0,
      errors, summary: summary.slice(0, 1950)
    }).eq("id", run.id);
    if (updateError) throw new Error("Could not save run result: " + updateError.message);

    await db.from("agent_activity").insert({
      event_type: mode === "daily_summary" ? "daily_operations_summary" : "scheduled_health_monitor",
      summary: mode === "daily_summary" ? "PANNU AI completed its daily operations summary" : "PANNU AI scheduled health monitor completed",
      details: mode === "daily_summary" ? daily.details : { mode, health },
      result: status === "completed" ? "Completed" : "Completed with issues; see run details"
    });
    return json({ ok: true, run_id: run.id, mode, status, summary, health });
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 500) : "Worker failed";
    await db.from("agent_runs").update({
      status: "failed", finished_at: new Date().toISOString(),
      errors: [{ error: message }], summary: "Scheduled worker failed: " + message
    }).eq("id", run.id);
    await db.from("agent_activity").insert({
      event_type: "scheduled_worker_error", summary: "PANNU AI scheduled worker failed",
      details: { mode, error: message }, result: "Failed"
    });
    return json({ ok: false, run_id: run.id, error: message }, 500);
  }
});