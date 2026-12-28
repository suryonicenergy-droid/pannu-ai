import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const PROJECT_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const BASE_URL = "https://suryonicenergy-droid.github.io/pannu-ai/";
const PAGES = [
  "index.html", "assistant.html", "creative-studio.html", "website-builder.html",
  "business-agent.html", "opportunity-finder.html", "agent-center.html",
  "agent-control.html", "admin.html", "admin-enquiries.html",
  "admin-orders.html", "admin-tasks.html", "master-agent.html", "privacy.html", "terms.html", "404.html"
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
async function authenticate(req: Request): Promise<{ ok: boolean; reason: string }> {
  const supplied = req.headers.get("x-pannu-worker-secret") || "";
  if (supplied.length < 40 || supplied.length > 256) return { ok: false, reason: "invalid_secret_length" };
  const { data, error } = await db.from("agent_worker_auth").select("secret_hash").eq("id", 1).maybeSingle();
  if (error) return { ok: false, reason: "auth_lookup_error" };
  if (!data?.secret_hash) return { ok: false, reason: "auth_hash_missing" };
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(supplied));
  return constantTimeEqual(hex(digest), data.secret_hash)
    ? { ok: true, reason: "ok" }
    : { ok: false, reason: "secret_hash_mismatch" };
}
async function checkPage(path: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const pageUrl = new URL(path, BASE_URL);
    pageUrl.searchParams.set("pannu_health_check", String(Date.now()));
    const response = await fetch(pageUrl, {
      method: "GET", redirect: "follow", cache: "no-store", signal: controller.signal,
      headers: { "User-Agent": "PANNU-AI-Health-Monitor/1.0", "Cache-Control": "no-cache", "Pragma": "no-cache" }
    });
    if (!response.ok) return { path, ok: false, issue: "HTTP " + response.status };
    const html = await response.text();
    const hasTitle = /<title\b[^>]*>[\s\S]*?\S[\s\S]*?<\/title>/i.test(html);
    const hasH1 = /<h1\b[^>]*>[\s\S]*?\S[\s\S]*?<\/h1>/i.test(html);
    const hasDescription = /<meta\b(?=[^>]*\bname=["']description["'])(?=[^>]*\bcontent=["'][^"']+["'])[^>]*>/i.test(html);
    const hasViewport = /<meta\b(?=[^>]*\bname=["']viewport["'])[^>]*>/i.test(html);
    const missingImageAlt = [...html.matchAll(/<img\b(?![^>]*\balt\s*=)[^>]*>/gi)].length;
    const ids = [...html.matchAll(/\bid=["']([^"']+)["']/gi)].map(x => x[1]);
    const duplicateIds = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
    const unnamedButtons = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)]
      .filter(x => !/\baria-label\s*=|\btitle\s*=/.test(x[1]) && !x[2].replace(/<[^>]*>/g, " ").trim()).length;
    const issues = [];
    if (!hasTitle) issues.push("Missing title");
    if (!hasH1) issues.push("Missing H1");
    if (!hasDescription) issues.push("Missing meta description");
    if (!hasViewport) issues.push("Missing mobile viewport");
    if (missingImageAlt) issues.push(missingImageAlt + " image(s) missing alt text");
    if (duplicateIds.length) issues.push("Duplicate element IDs: " + duplicateIds.join(", "));
    if (unnamedButtons) issues.push(unnamedButtons + " button(s) without accessible names");
    return { path, ok: true, hasTitle, hasH1, hasDescription, hasViewport, missingImageAlt, duplicateIds, unnamedButtons, issues };
  } catch (error) {
    return { path, ok: false, issue: error instanceof Error ? error.message.slice(0, 160) : "Fetch failed" };
  } finally {
    clearTimeout(timeout);
  }
}
async function runHealthCheck() {
  const checks = await Promise.all(PAGES.map(checkPage));
  const failed = checks.filter(x => !x.ok);
  const missing = checks.filter(x => x.ok && x.issues?.length);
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
    ...missing.flatMap(x => (x.issues ?? []).map(issue => x.path + ": " + issue)),
    ...dbErrors
  ];
  return {
    checked_pages: checks.length,
    pages_failed: failed.map(x => ({ path: x.path, issue: x.issue })),
    pages_missing_title_or_h1: missing.filter(x => !x.hasTitle || !x.hasH1).map(x => x.path),
    page_quality_issues: missing.map(x => ({ path: x.path, issues: x.issues })),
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
    "Website: " + health.checked_pages + " pages checked; " + health.pages_failed.length + " failures; " + (health.page_quality_issues?.length ?? health.pages_missing_title_or_h1.length) + " page-quality issues.",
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


function cleanHtml(value: string) {
  return value.replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}
function readAttribute(attributes: string, name: string) {
  const escaped = name.replace(/[.*+?^\${}()|[\]\\]/g, "\\$&");
  const match = attributes.match(new RegExp("\\b" + escaped + "\\s*=\\s*(['\"])(.*?)\\1", "i"));
  return match?.[2] ?? "";
}
function parseSearchResults(html: string, limit = 6) {
  const results: Array<{title:string;url:string;snippet:string}> = [];
  const anchors = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  for (const match of html.matchAll(anchors)) {
    const attrs = match[1];
    const classes = readAttribute(attrs, "class").toLowerCase().split(/\s+/);
    if (!classes.some(x => x === "result__a" || x === "result-link" || x === "result__title")) continue;
    let href = readAttribute(attrs, "href").replace(/&amp;/g, "&");
    try {
      const parsed = new URL(href, "https://duckduckgo.com");
      const redirected = parsed.searchParams.get("uddg");
      if (redirected) href = redirected;
      else href = parsed.href;
    } catch { continue; }
    if (!/^https?:\/\//i.test(href)) continue;
    try { if (/duckduckgo\.com$/i.test(new URL(href).hostname)) continue; } catch { continue; }
    const title = cleanHtml(match[2]);
    const position = match.index ?? 0;
    const nearby = html.slice(position, position + 3500);
    const snippetMatch = nearby.match(/<[^>]*class\s*=\s*["'][^"']*result__snippet[^"']*["'][^>]*>([\s\S]*?)<\/(?:a|div|td|span)>/i);
    const snippet = snippetMatch ? cleanHtml(snippetMatch[1]) : "";
    if (title && !results.some(x => x.url === href)) results.push({ title, url: href, snippet });
    if (results.length >= limit) break;
  }
  return results;
}
async function searchPublicWeb(query: string) {
  const endpoints = [
    "https://html.duckduckgo.com/html/?q=" + encodeURIComponent(query) + "&kl=in-en",
    "https://lite.duckduckgo.com/lite/?q=" + encodeURIComponent(query)
  ];
  const diagnostics: string[] = [];
  for (const url of endpoints) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(url, { signal: controller.signal, redirect: "follow", headers: {
        "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "en-IN,en;q=0.9",
        "Referer": "https://duckduckgo.com/"
      }});
      if (!response.ok) {
        diagnostics.push(new URL(url).hostname + ":HTTP_" + response.status);
        continue;
      }
      const html = (await response.text()).slice(0, 1200000);
      const results = parseSearchResults(html);
      if (results.length) return results;
      const blocked = /anomaly|captcha|robot|automated requests|unusual traffic/i.test(html);
      diagnostics.push(new URL(url).hostname + (blocked ? ":blocked" : ":no_matching_result_markup"));
    } catch (error) {
      diagnostics.push(new URL(url).hostname + ":" + (error instanceof Error && error.name === "AbortError" ? "timeout" : "fetch_error"));
    } finally { clearTimeout(timeout); }
  }
  console.warn("Public research providers returned no parsed results:", diagnostics.join(","));
  return [];
}
async function executeQueuedTasks() {
  const { data: tasks, error } = await db.from("agent_tasks").select("id,task_type,assigned_agent,lead_id,opportunity_id,order_id,status").eq("status", "approved").order("created_at", { ascending: true }).limit(5);
  if (error) throw new Error("Task queue scan failed: " + error.message);
  const results: Array<Record<string, unknown>> = [];
  for (const task of tasks ?? []) {
    const { data: claimed } = await db.from("agent_tasks").update({ status: "running", updated_at: new Date().toISOString() }).eq("id", task.id).eq("status", "approved").select("id").maybeSingle();
    if (!claimed) continue;
    let status = "needs_review"; let output = "";
    try {
      if (task.task_type === "lead_triage_and_quote_prep" && task.lead_id) {
        const { data: lead, error: e } = await db.from("leads").select("client_name,service,project_brief,budget_range,source").eq("id", task.lead_id).maybeSingle();
        if (e || !lead) throw new Error(e?.message ?? "Linked lead not found");
        const brief = String(lead.project_brief ?? "").trim(); const wordCount = brief.split(/\s+/).filter(Boolean).length; const complete = brief.length >= 40 && wordCount >= 6 && Boolean(lead.service);
        output = ["BUSINESS AGENT · AUTOMATED INTAKE REVIEW","Client: "+String(lead.client_name??"Not provided"),"Service: "+String(lead.service??"Not provided"),"Budget: "+String(lead.budget_range??"Not provided"),"Brief quality: "+(complete?"Sufficient for preliminary scope review":"Insufficient or unclear; owner must clarify"),"Brief: "+(brief||"Not provided"),"Missing details: pages/features, examples, content/assets, domain/hosting ownership, deadline and acceptance criteria.","Quotation: no price issued. Confirm scope and domain/hosting costs before itemized estimate.","No customer contact or commitment was made."].join("\n");
        status = complete ? "completed" : "needs_review";
      } else if (task.task_type === "order_intake_review" && task.order_id) {
        const { data: order, error: e } = await db.from("orders").select("customer_name,service,scope,agreed_amount_paise,currency,status,created_at").eq("id", task.order_id).maybeSingle();
        if (e || !order) throw new Error(e?.message ?? "Linked order not found");
        const scope = String(order.scope ?? "").trim();
        const amount = order.agreed_amount_paise == null ? "Not recorded" : (Number(order.agreed_amount_paise) / 100).toLocaleString("en-IN", { style: "currency", currency: String(order.currency || "INR") });
        const scopeReady = scope.length >= 30 && scope.split(/\s+/).filter(Boolean).length >= 5 && Boolean(order.service);
        output = ["OPERATIONS AGENT · ORDER INTAKE REVIEW","Customer: "+String(order.customer_name ?? "Not provided"),"Service: "+String(order.service ?? "Not provided"),"Order status: "+String(order.status ?? "Not recorded"),"Recorded amount: "+amount,"Scope quality: "+(scopeReady ? "Enough detail for owner verification" : "Insufficient; owner clarification required"),"Scope: "+(scope || "Not provided"),"Checks: confirm exact deliverables, milestones, timeline, payment terms and customer acceptance before work begins.","No order status, price, payment or customer communication was changed."].join("\n");
        status = "needs_review";
      } else if (task.task_type === "stale_lead_follow_up_review" && task.lead_id) {
        const { data: lead, error: e } = await db.from("leads").select("client_name,service,project_brief,status,created_at").eq("id", task.lead_id).maybeSingle();
        if (e || !lead) throw new Error(e?.message ?? "Linked lead not found");
        output = ["BUSINESS AGENT · STALE LEAD REVIEW","Client: "+String(lead.client_name ?? "Not provided"),"Service: "+String(lead.service ?? "Not provided"),"Current lead status: "+String(lead.status ?? "Not recorded"),"Original brief: "+String(lead.project_brief ?? "Not provided"),"Recommended next step: owner should review the lead and, if appropriate, send a follow-up after checking consent and contact details.","Suggested draft: Hello, we are following up on your enquiry. Please let us know if you would still like help with this project.","This is an internal draft only. No message was sent."].join("\n");
        status = "needs_review";
      } else if (task.task_type === "opportunity_qualification_research" && task.opportunity_id) {
        const { data: opp, error: e } = await db.from("opportunities").select("business_name,contact_url,source,status,notes").eq("id", task.opportunity_id).maybeSingle();
        if (e || !opp) throw new Error(e?.message ?? "Linked opportunity not found");
        const query = String(opp.business_name) + " Nabinagar Aurangabad Bihar";
        const findings = await searchPublicWeb(query);
        if (!findings.length) {
          output = ["RESEARCH AGENT · PUBLIC SEARCH","Business: "+opp.business_name,"Search query: "+query,"Result: search provider returned no usable public results. Verify the business manually or add an official URL.","No facts were inferred and no outreach was performed."].join("\n");
          status = "needs_review";
        } else {
          output = ["RESEARCH AGENT · PUBLIC-SOURCE FINDINGS","Business: "+opp.business_name,"Search query: "+query,"Existing record source: "+String(opp.source??"Not recorded"),"Existing notes: "+String(opp.notes??"None"),...findings.map((item,i)=>(i+1)+". "+item.title+"\nURL: "+item.url+"\nSnippet: "+(item.snippet||"No snippet returned")),"Assessment: these are search-result leads, not independently verified identity claims. Owner should open sources and confirm relevance before qualification.","No business was contacted and no personal data was collected."].join("\n");
          status = "needs_review";
        }
      } else if (task.task_type === "admin_requested_task") {
        const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const [leads, orders, work, agentTasks] = await Promise.all([
          db.from("leads").select("status,created_at").gte("created_at", since).limit(500),
          db.from("orders").select("status,created_at").gte("created_at", since).limit(500),
          db.from("agent_work_queue").select("status,created_at").gte("created_at", since).limit(500),
          db.from("agent_tasks").select("status,created_at").gte("created_at", since).neq("id", task.id).limit(500)
        ]);
        const errors = [leads.error, orders.error, work.error, agentTasks.error].filter(Boolean).map(e => e!.message.slice(0, 140));
        const leadRows = leads.data ?? [], orderRows = orders.data ?? [], workRows = work.data ?? [], taskRows = agentTasks.data ?? [];
        const workStatus = countBy(workRows, "status");
        const taskStatus = countBy(taskRows, "status");
        output = [
          "DAILY SOLAR WORK REPORT · INTERNAL",
          "Reporting window: last 24 hours (rolling window; timestamps are stored in UTC).",
          "TODAY'S RECORDED ACTIVITY",
          "New enquiries/leads: " + leadRows.length + " · Statuses: " + JSON.stringify(countBy(leadRows, "status")),
          "Orders/projects: " + orderRows.length + " · Statuses: " + JSON.stringify(countBy(orderRows, "status")),
          "Work queue items: " + workRows.length + " · Statuses: " + JSON.stringify(workStatus),
          "Other agent tasks: " + taskRows.length + " · Statuses: " + JSON.stringify(taskStatus),
          "COMPLETED WORK",
          "Work-queue items marked completed: " + (workStatus.completed ?? 0) + ". Agent tasks marked completed: " + (taskStatus.completed ?? 0) + ".",
          "REMAINING / IN PROGRESS",
          "Work-queue items not marked completed: " + workRows.filter(r => r.status !== "completed").length + ". Other agent tasks not marked completed: " + taskRows.filter(r => r.status !== "completed").length + ".",
          "LIMITATIONS",
          errors.length ? "Some sources could not be read: " + errors.join("; ") : "Counts reflect records created in the last 24 hours only; this report does not infer unrecorded field/site work.",
          "No customer was contacted and no external action was performed."
        ].join("\\n");
        status = errors.length ? "needs_review" : "completed";
      } else { output = "This task type is not enabled for automated execution yet."; status = "needs_review"; }
    } catch (e) { output = "Execution error: "+(e instanceof Error?e.message:"Unknown error"); status = "needs_review"; }
    const { error: saveError } = await db.from("agent_tasks").update({status,output_summary:output.slice(0,1900),updated_at:new Date().toISOString()}).eq("id",task.id);
    if (saveError) throw new Error("Could not save task "+task.id+": "+saveError.message);
    results.push({task_id:task.id,agent:task.assigned_agent,status,output_summary:output.slice(0,500)});
  }
  await db.from("agent_activity").insert({event_type:"agent_task_execution",summary:"PANNU AI task executor processed "+results.length+" queued task(s)",details:{processed:results.length,tasks:results},result:"Task executor cycle finished."});
  return {processed:results.length,tasks:results};
}
Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "POST required" }, 405);
  if (!PROJECT_URL || !SERVICE_KEY) return json({ error: "Server configuration unavailable" }, 503);
  const auth = await authenticate(req);
  if (!auth.ok) {
    console.warn("Worker authentication rejected:", auth.reason);
    return json({ error: "Unauthorized worker request" }, 401);
  }
  const body = await req.json().catch(() => ({}));
  const mode = body?.mode === "execute_tasks" ? "execute_tasks" : body?.mode === "daily_summary" ? "daily_summary" : "health";
  if (mode === "execute_tasks") {
    try { return json({ ok: true, mode, ...(await executeQueuedTasks()) }); }
    catch (error) { return json({ ok: false, mode, error: error instanceof Error ? error.message : "Task execution failed" }, 500); }
  }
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
      (health.page_quality_issues?.length ?? health.pages_missing_title_or_h1.length) + " page-quality issues.";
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