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
async function checkApiEndpoints() {
  const slugs = ["agent-chat","agent-orchestrator","agent-worker","agent-memory","lead-intake-","engineering-agent","whatsapp-send","whatsapp-webhook"];
  return await Promise.all(slugs.map(async slug => {
    const controller = new AbortController(); const timeout = setTimeout(() => controller.abort(), 9000);
    try {
      const response = await fetch(PROJECT_URL + "/functions/v1/" + slug, { method: "GET", redirect: "manual", cache: "no-store", signal: controller.signal, headers: { "Cache-Control": "no-cache" } });
      return { function: slug, reachable: response.status > 0 && response.status < 500 && response.status !== 404, http_status: response.status,
        note: response.status === 401 || response.status === 403 || response.status === 405 ? "Endpoint responded; auth/method guard active" : undefined };
    } catch (error) { return { function: slug, reachable: false, http_status: null, note: error instanceof Error ? error.name : "Network failure" }; }
    finally { clearTimeout(timeout); }
  }));
}
async function recoverStaleTasks() {
  const cutoff = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  const { data: stale, error } = await db.from("agent_tasks").select("id,task_type,assigned_agent,updated_at,output_summary")
    .eq("status", "running").lt("updated_at", cutoff).order("updated_at", { ascending: true }).limit(20);
  if (error) throw new Error("Stale task scan failed: " + error.message);
  const retryableReadOnly = new Set(["website_quality_review","business_growth_review","opportunity_qualification_research"]);
  const retried: string[] = [];
  const movedToReview: string[] = [];
  for (const task of stale ?? []) {
    const previous = String(task.output_summary ?? "");
    const retryMarker = "PANNU_AI_RECOVERY_RETRY_1";
    const canRetryOnce = retryableReadOnly.has(task.task_type) && !previous.includes(retryMarker);
    if (canRetryOnce) {
      const summary = retryMarker + ": one automatic retry was queued because this task type is read-only and has no customer, payment or publishing side effects. If it becomes stale again, it will be moved to owner review. Previous output: " + previous.slice(0, 500);
      const { data: changed, error: updateError } = await db.from("agent_tasks").update({ status: "approved", output_summary: summary.slice(0, 1900), updated_at: new Date().toISOString() })
        .eq("id", task.id).eq("status", "running").select("id").maybeSingle();
      if (updateError) throw new Error("Safe retry scheduling failed for " + task.id + ": " + updateError.message);
      if (changed) retried.push(task.id);
    } else {
      const summary = "AUTOMATIC RECOVERY: task remained running for over 30 minutes and was moved to needs_review. It was not re-run because it is not in the read-only retry allowlist or its one safe retry was already used. Owner review is required. Previous output: " + previous.slice(0, 650);
      const { data: changed, error: updateError } = await db.from("agent_tasks").update({ status: "needs_review", output_summary: summary.slice(0, 1900), updated_at: new Date().toISOString() })
        .eq("id", task.id).eq("status", "running").select("id").maybeSingle();
      if (updateError) throw new Error("Recovery update failed for " + task.id + ": " + updateError.message);
      if (changed) movedToReview.push(task.id);
    }
  }
  await db.from("agent_activity").insert({
    event_type: "stale_task_recovery",
    summary: "PANNU AI recovery check reviewed " + (stale ?? []).length + " stale task(s); safely re-queued " + retried.length + " read-only task(s) once and moved " + movedToReview.length + " to owner review.",
    details: { cutoff, scanned: (stale ?? []).length, retried_task_ids: retried, moved_to_review_task_ids: movedToReview },
    result: "Only allowlisted read-only tasks receive one automatic retry. Customer contact, payments, bids and deployments are never retried automatically."
  });
  return { scanned: (stale ?? []).length, retried_once: retried.length, moved_to_review: movedToReview.length, retried_task_ids: retried, review_task_ids: movedToReview };
}
async function runHealthCheck() {
  const checks = await Promise.all(PAGES.map(checkPage));
  const failed = checks.filter(x => !x.ok);
  const missing = checks.filter(x => x.ok && x.issues?.length);
  const apiChecks = await checkApiEndpoints();
  const apiFailures = apiChecks.filter(x => !x.reachable);
  const errorSince = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const [failedRuns, failedTasks] = await Promise.all([
    db.from("agent_runs").select("id,run_type,status,summary,created_at").eq("status", "failed").gte("created_at", errorSince).order("created_at", { ascending: false }).limit(20),
    db.from("agent_tasks").select("id,task_type,status,updated_at").eq("status", "failed").gte("updated_at", errorSince).order("updated_at", { ascending: false }).limit(20)
  ]);
  const monitoringErrors = [failedRuns.error, failedTasks.error].filter(Boolean).map(x => x!.message.slice(0, 150));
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
    ...dbErrors,
    ...apiFailures.map(x => "API " + x.function + ": " + x.note),
    ...monitoringErrors.map(x => "Error monitor: " + x)
  ];
  return {
    checked_pages: checks.length,
    pages_failed: failed.map(x => ({ path: x.path, issue: x.issue })),
    pages_missing_title_or_h1: missing.filter(x => !x.hasTitle || !x.hasH1).map(x => x.path),
    page_quality_issues: missing.map(x => ({ path: x.path, issues: x.issues })),
    database_counts: counts,
    database_errors: dbErrors,
    api_checks: apiChecks,
    api_failures: apiFailures,
    recent_failed_runs: failedRuns.data ?? [],
    recent_failed_tasks: failedTasks.data ?? [],
    monitoring_errors: monitoringErrors,
    issues
  };
}
function isLowQualityBrief(value: string): boolean {
  const text = value.normalize("NFKC").trim();
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length < 2) return true;
  const tokens = text.match(/[A-Za-z0-9]+/g) ?? [];
  for (const token of tokens) {
    if (token.length >= 10 && /[A-Za-z]/.test(token) && /[0-9]/.test(token)) return true;
    const letters = token.replace(/[^A-Za-z]/g, "");
    if (letters.length >= 16) {
      const vowels = (letters.match(/[aeiou]/gi) ?? []).length;
      if (vowels / letters.length < 0.18) return true;
    }
    if (letters.length >= 12 && /(.{3,4}).*\1/i.test(letters)) return true;
  }
  return false;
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
function canonicalResearchUrl(rawUrl: string) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "";
    parsed.hash = "";
    for (const key of [...parsed.searchParams.keys()]) {
      if (/^(utm_.+|fbclid|gclid|mc_cid|mc_eid|ref_src|trk)$/i.test(key)) parsed.searchParams.delete(key);
    }
    if (parsed.pathname.length > 1) parsed.pathname = parsed.pathname.replace(/\/+$/, "");
    return parsed.toString();
  } catch { return ""; }
}
function normalizeResearchTitle(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
}
function parseSearchResults(html: string, limit = 6) {
  const results: Array<{title:string;url:string;snippet:string}> = [];
  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();
  const anchors = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  for (const match of html.matchAll(anchors)) {
    const attrs = match[1];
    const classes = readAttribute(attrs, "class").toLowerCase().split(/\s+/);
    if (!classes.some(x => x === "result__a" || x === "result-link" || x === "result__title")) continue;
    let href = readAttribute(attrs, "href").replace(/&amp;/g, "&");
    try {
      const parsed = new URL(href, "https://duckduckgo.com");
      const redirected = parsed.searchParams.get("uddg");
      href = redirected ? decodeURIComponent(redirected) : parsed.href;
    } catch { continue; }
    const canonicalUrl = canonicalResearchUrl(href);
    if (!canonicalUrl) continue;
    try { if (/^(localhost|127\.|0\.0\.0\.0)$/i.test(new URL(canonicalUrl).hostname)) continue; } catch { continue; }
    const title = cleanHtml(match[2]);
    const normalizedTitle = normalizeResearchTitle(title);
    const dedupeKey = new URL(canonicalUrl).hostname.toLowerCase() + "|" + normalizedTitle;
    if (!title || seenUrls.has(canonicalUrl) || !normalizedTitle || seenTitles.has(dedupeKey)) continue;
    const position = match.index ?? 0;
    const nearby = html.slice(position, position + 3500);
    const snippetMatch = nearby.match(/<[^>]*class\s*=\s*["'][^"']*result__snippet[^"']*["'][^>]*>([\s\S]*?)<\/(?:a|div|td|span)>/i);
    const snippet = snippetMatch ? cleanHtml(snippetMatch[1]) : "";
    seenUrls.add(canonicalUrl);
    seenTitles.add(dedupeKey);
    results.push({ title, url: canonicalUrl, snippet });
    if (results.length >= limit) break;
  }
  return results;
}
function classifyResearchSource(rawUrl: string) {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, "");
    if (/(^|\.)gov\.in$|(^|\.)nic\.in$/.test(host)) {
      return { label: "Official Indian government / NIC domain", confidence: "domain-level", verification: "Official domain family only; the specific vacancy, business or claim still needs page-level confirmation." };
    }
    const platforms = ["upwork.com","freelancer.com","linkedin.com","naukri.com","indeed.com","ncs.gov.in","foundit.in","internshala.com","iimjobs.com","apna.co"];
    if (platforms.some(domain => host === domain || host.endsWith("." + domain))) {
      return { label: "Recognized job / freelance platform", confidence: "platform-level", verification: "Platform domain recognized; listing status, client identity, fees and authenticity are not independently verified." };
    }
    if (/(^|\.)justdial\.com$|(^|\.)sulekha\.com$|(^|\.)indiamart\.com$/.test(host)) {
      return { label: "Third-party business directory", confidence: "low", verification: "Directory listing is a discovery clue, not owner-verified evidence." };
    }
    if (/(^|\.)youtube\.com$|(^|\.)youtu\.be$|(^|\.)facebook\.com$|(^|\.)instagram\.com$/.test(host)) {
      return { label: "Social / video platform", confidence: "low", verification: "Account ownership and claims need confirmation from an official business source." };
    }
    if (/(^|\.)google\.com$|(^|\.)bing\.com$|(^|\.)duckduckgo\.com$/.test(host)) {
      return { label: "Search provider", confidence: "discovery-only", verification: "Search provider is not primary evidence." };
    }
    return { label: "External website", confidence: "unverified", verification: "Business affiliation, listing authenticity and claims have not been independently verified." };
  } catch {
    return { label: "Invalid or unparseable URL", confidence: "none", verification: "Do not qualify this source." };
  }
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
    const expectedAgent: Record<string, string> = {
      lead_triage_and_quote_prep: "business_agent",
      stale_lead_follow_up_review: "business_agent",
      quotation_preparation_review: "business_agent",
      order_intake_review: "operations_agent",
      opportunity_qualification_research: "research_agent",
      project_management_review: "operations_agent",
      payment_tracking_review: "operations_agent",
      website_quality_review: "master_agent",
      business_growth_review: "business_agent",
    };
    const requiredAgent = expectedAgent[task.task_type];
    if (!requiredAgent) {
      output = "MASTER AGENT ROUTER: this task type has no approved execution route yet. It remains in owner review; no agent action was taken.";
    } else if (task.assigned_agent !== requiredAgent) {
      output = "MASTER AGENT ROUTER: routing mismatch. Task type " + task.task_type +
        " must be assigned to " + requiredAgent + ", but is assigned to " + String(task.assigned_agent || "no agent") +
        ". Correct the assignment and approve again. No agent action was taken.";
    }
    try {
      if (!requiredAgent || task.assigned_agent !== requiredAgent) {
        status = "needs_review";
      } else if (task.task_type === "lead_triage_and_quote_prep" && task.lead_id) {
        const { data: lead, error: e } = await db.from("leads").select("client_name,service,project_brief,budget_range,source").eq("id", task.lead_id).maybeSingle();
        if (e || !lead) throw new Error(e?.message ?? "Linked lead not found");
        const brief = String(lead.project_brief ?? "").trim(); const wordCount = brief.split(/\s+/).filter(Boolean).length; const complete = brief.length >= 40 && wordCount >= 6 && Boolean(lead.service);
        output = ["BUSINESS AGENT · AUTOMATED INTAKE REVIEW","Client: "+String(lead.client_name??"Not provided"),"Service: "+String(lead.service??"Not provided"),"Budget: "+String(lead.budget_range??"Not provided"),"Brief quality: "+(complete?"Sufficient for preliminary scope review":"Insufficient or unclear; owner must clarify"),"Brief: "+(brief||"Not provided"),"Missing details: pages/features, examples, content/assets, domain/hosting ownership, deadline and acceptance criteria.","Quotation: no price issued. Confirm scope and domain/hosting costs before itemized estimate.","No customer contact or commitment was made."].join("\n");
        status = complete ? "completed" : "needs_review";
      } else if (task.task_type === "quotation_preparation_review" && task.lead_id) {
        const { data: lead, error: e } = await db.from("leads").select("client_name,service,project_brief,budget_range,status,created_at").eq("id", task.lead_id).maybeSingle();
        if (e || !lead) throw new Error(e?.message ?? "Linked lead not found");
        const brief = String(lead.project_brief ?? "").trim();
        const service = String(lead.service ?? "").trim();
        const sufficient = brief.length >= 40 && brief.split(/\s+/).filter(Boolean).length >= 6 && Boolean(service);
        const scopeLines = brief.split(/[.\n;]+/).map(x=>x.trim()).filter(Boolean).slice(0,8);
        output = ["BUSINESS AGENT · QUOTATION PREPARATION REVIEW","Customer: "+String(lead.client_name ?? "Not provided"),"Requested service: "+(service||"Not provided"),"Lead status: "+String(lead.status ?? "Not recorded"),"Customer budget (if supplied): "+String(lead.budget_range ?? "Not supplied"),"Scope readiness: "+(sufficient?"Preliminary scope available; owner verification still required.":"Insufficient information. Obtain details before preparing a priced quotation."),"Customer brief: "+(brief||"Not provided"),"Draft scope points:",...(scopeLines.length?scopeLines.map((x,i)=>(i+1)+". "+x):["1. Scope details pending customer clarification."]),"Quotation fields for owner completion: itemized deliverables; quantities/specifications; taxes; domain/hosting or material costs where applicable; milestones; delivery timeline; payment terms; validity period; exclusions and warranty/support.","Price: NOT CALCULATED. Do not infer or promise a price from the budget range.","Approval: owner must verify scope, costs and terms before sharing any quotation with the customer.","No quotation was issued and no customer was contacted."].join("\n");
        status = "needs_review";
      } else if (task.task_type === "business_growth_review") {
        const since = new Date(Date.now() - 30 * 86400000).toISOString();
        const [leads, opportunities, orders] = await Promise.all([
          db.from("leads").select("service,status,created_at").gte("created_at", since).limit(500),
          db.from("opportunities").select("status,source,created_at").gte("created_at", since).limit(500),
          db.from("orders").select("service,status,created_at").gte("created_at", since).limit(500)
        ]);
        const errors = [leads.error, opportunities.error, orders.error].filter(Boolean).map(x => x!.message.slice(0, 140));
        const services: Record<string, number> = {};
        for (const row of leads.data ?? []) {
          const key = String(row.service ?? "unspecified");
          services[key] = (services[key] ?? 0) + 1;
        }
        const leadStatuses = countBy(leads.data ?? [], "status");
        const opportunityStatuses = countBy(opportunities.data ?? [], "status");
        const orderStatuses = countBy(orders.data ?? [], "status");
        output = [
          "BUSINESS AGENT · 30-DAY GROWTH REVIEW",
          "Reporting window: last 30 days; query limit 500 rows per table.",
          "New leads retrieved: " + (leads.data ?? []).length + "; statuses: " + JSON.stringify(leadStatuses),
          "Lead service mix: " + JSON.stringify(services),
          "New opportunities retrieved: " + (opportunities.data ?? []).length + "; statuses: " + JSON.stringify(opportunityStatuses),
          "New orders retrieved: " + (orders.data ?? []).length + "; statuses: " + JSON.stringify(orderStatuses),
          "Recommended owner actions: respond promptly to open leads; qualify opportunities with verified source and next step; review reasons for lost/idle records; compare order conversion by service; record source attribution consistently.",
          "Limitations: this is an operational record summary, not audited revenue, profit, market share or a causal conversion analysis. No customer was contacted and no business record was changed.",
          "Data query warnings: " + (errors.length ? errors.join("; ") : "None")
        ].join("\n");
        status = errors.length ? "needs_review" : "completed";
      } else if (task.task_type === "website_quality_review") {
        const health = await runHealthCheck();
        output = [
          "MASTER AGENT · WEBSITE QUALITY REVIEW",
          "Pages checked: " + health.checked_pages,
          "Pages with HTTP/fetch failures: " + health.pages_failed.length,
          "Pages missing title or H1: " + health.pages_missing_title_or_h1.length,
          "Other quality findings: " + (health.page_quality_issues ?? []).reduce((sum: number, item: any) => sum + (item.issues?.length ?? 0), 0),
          "Database counts: " + JSON.stringify(health.database_counts),
          "Database access errors: " + (health.database_errors?.length ? health.database_errors.join("; ") : "None reported"),
          "Detailed findings: " + JSON.stringify(health.page_quality_issues ?? []).slice(0, 1200),
          "Review limitation: HTTP availability and static HTML checks do not prove that login, forms, payments, AI calls or mobile interactions work correctly.",
          "No website code was modified and nothing was deployed."
        ].join("\n");
        status = health.issues.length ? "needs_review" : "completed";
      } else if (task.task_type === "payment_tracking_review" && task.order_id) {
        const { data: order, error: orderError } = await db.from("orders").select("customer_name,service,agreed_amount_paise,currency,status").eq("id", task.order_id).maybeSingle();
        if (orderError || !order) throw new Error(orderError?.message ?? "Linked order not found");
        const { data: payments, error: paymentError } = await db.from("payment_records").select("amount_paise,currency,status,provider,verified_at,created_at").eq("order_id", task.order_id).order("created_at", { ascending: true }).limit(100);
        if (paymentError) throw new Error("Payment records could not be read: " + paymentError.message);
        const rows = payments ?? [];
        const byStatus: Record<string, number> = {};
        let verifiedPaise = 0;
        let pendingPaise = 0;
        for (const payment of rows) {
          const key = String(payment.status ?? "unknown").toLowerCase();
          byStatus[key] = (byStatus[key] ?? 0) + 1;
          const amount = Number(payment.amount_paise ?? 0);
          if (key === "paid" || key === "captured" || key === "succeeded" || key === "verified") verifiedPaise += amount;
          else if (key === "pending" || key === "created" || key === "authorized") pendingPaise += amount;
        }
        const currency = String(order.currency || "INR");
        const formatAmount = (paise: number) => (paise / 100).toLocaleString("en-IN", { style: "currency", currency });
        const agreed = order.agreed_amount_paise == null ? null : Number(order.agreed_amount_paise);
        output = [
          "OPERATIONS AGENT · PAYMENT TRACKING REVIEW",
          "Customer: " + String(order.customer_name ?? "Not provided"),
          "Service: " + String(order.service ?? "Not provided"),
          "Order status: " + String(order.status ?? "Not recorded"),
          "Agreed order amount: " + (agreed == null ? "Not recorded" : formatAmount(agreed)),
          "Payment records found: " + rows.length,
          "Payment statuses: " + JSON.stringify(byStatus),
          "Verified payment total (status-based only): " + formatAmount(verifiedPaise),
          "Pending/authorized total (not received): " + formatAmount(pendingPaise),
          "Unmatched balance: " + (agreed == null ? "Cannot calculate; agreed amount missing." : formatAmount(Math.max(0, agreed - verifiedPaise))),
          "Reconciliation caution: totals are a preliminary summary of stored payment statuses. Confirm provider settlement, refunds, disputes and bank credits before treating funds as received.",
          "No payment record, order amount, status or customer communication was changed."
        ].join("\n");
        status = "needs_review";
      } else if (task.task_type === "project_management_review" && task.order_id) {
        const { data: order, error: e } = await db.from("orders").select("customer_name,service,scope,agreed_amount_paise,currency,status,created_at").eq("id", task.order_id).maybeSingle();
        if (e || !order) throw new Error(e?.message ?? "Linked project/order not found");
        const scope = String(order.scope ?? "").trim();
        const service = String(order.service ?? "").trim();
        const scopeReady = scope.length >= 30 && scope.split(/\s+/).filter(Boolean).length >= 5 && Boolean(service);
        output = [
          "OPERATIONS AGENT · PROJECT MANAGEMENT PLAN",
          "Customer: " + String(order.customer_name ?? "Not provided"),
          "Service: " + (service || "Not provided"),
          "Current order status: " + String(order.status ?? "Not recorded"),
          "Recorded scope: " + (scope || "Not provided"),
          "Plan readiness: " + (scopeReady ? "Preliminary plan can be reviewed by the owner." : "Insufficient scope; owner must clarify before scheduling."),
          "Suggested control stages: 1) Confirm signed scope and customer acceptance; 2) confirm site/material/access prerequisites; 3) assign responsible team and target dates; 4) record kickoff and baseline photos/documents; 5) track milestone completion and blockers; 6) quality inspection and customer sign-off; 7) handover, warranty/support and closeout.",
          "For each milestone, record owner, planned date, actual date, evidence, blocker and approval.",
          "No dates, assignments, order status, payments or customer communications were changed.",
          "Owner review required before this plan is treated as an approved project schedule."
        ].join("\n");
        status = "needs_review";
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
        const brief = String(lead.project_brief ?? "").trim();
        const lowQuality = isLowQualityBrief(brief) || brief.length < 20;
        const createdAt = new Date(String(lead.created_at));
        const ageDays = Number.isNaN(createdAt.getTime()) ? null : Math.max(0, Math.floor((Date.now() - createdAt.getTime()) / 86400000));
        const client = String(lead.client_name ?? "there").trim().slice(0, 80) || "there";
        const service = String(lead.service ?? "your enquiry").trim().slice(0, 100) || "your enquiry";
        const hindiDraft = "Namaste " + client + " ji, aapne " + service + " ke liye enquiry bheji thi. Kya aap abhi bhi is project mein interested hain? Agar haan, to apni suvidha ke anusaar details batayein. Dhanyavaad.";
        const englishDraft = "Hello " + client + ", you recently enquired about " + service + ". Are you still interested in proceeding? If so, please let us know a convenient time to discuss the requirements. Thank you.";
        output = ["BUSINESS AGENT · CUSTOMER FOLLOW-UP PREPARATION","Client: "+client,"Service: "+service,"Current lead status: "+String(lead.status ?? "Not recorded"),"Lead age: "+(ageDays===null?"Not available":ageDays+" day(s)"),"Original brief: "+(brief||"Not provided"),lowQuality ? "Readiness: NOT READY. The original brief is too short or unclear. Verify the enquiry and collect a meaningful project description before using any draft." : "Readiness: DRAFT PREPARED. Owner must verify the lead is still open, contact details are correct and the customer has consented to follow-up.","Hindi draft (review before sending): "+(lowQuality?"Withheld pending brief verification.":hindiDraft),"English draft (review before sending): "+(lowQuality?"Withheld pending brief verification.":englishDraft),"Suggested next step: owner reviews the record and chooses one suitable draft; personalize it and record the outcome after any approved contact.","SAFETY: This is draft preparation only. No email, WhatsApp, SMS or other customer message was sent. No contact details were exposed in this task output."].join("\n");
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
          output = ["RESEARCH AGENT · SOURCE-CLASSIFIED FINDINGS","Research date: "+new Date().toISOString(),"Business: "+opp.business_name,"Search query: "+query,"Existing record source: "+String(opp.source??"Not recorded"),"Existing notes: "+String(opp.notes??"None"),...findings.map((item,i)=>{ const source=classifyResearchSource(item.url); return (i+1)+". "+item.title+"\nSource class: "+source.label+"\nSource confidence: "+source.confidence+"\nVerification status: "+source.verification+"\nURL: "+item.url+"\nSnippet: "+(item.snippet||"No snippet returned"); }),"Verification rules: domain labels are provenance, not proof that a specific opportunity is genuine or open. Confirm the exact listing on its source page, cross-check business identity and contact details against an official primary source, and review platform fees before qualification.","Assessment: search results are discovery leads only. A government/platform domain may be recognized at domain level, but no listing is fully verified until its page and business identity are checked by an owner. Owner review required.","No business was contacted and no personal data was collected."].join("\n");
          status = "needs_review";
        }
      } else { output = "This task type is not enabled for automated execution yet."; status = "needs_review"; }
    } catch (e) { output = "Execution error: "+(e instanceof Error?e.message:"Unknown error"); status = "needs_review"; }
    const allowedStatuses = ["completed", "needs_review", "failed"];
    const verificationIssues: string[] = [];
    if (!allowedStatuses.includes(status)) verificationIssues.push("Unrecognized result status.");
    if (typeof output !== "string" || output.trim().length < 20) verificationIssues.push("Agent result is missing or too short.");
    if (typeof output === "string" && /^Execution error:/i.test(output.trim())) verificationIssues.push("Task execution raised an error; owner review is required.");
    if (status === "completed") {
      const completionEvidence = (requiredAgent === "business_agent" &&
        output.startsWith("BUSINESS AGENT · AUTOMATED INTAKE REVIEW") &&
        output.includes("Quotation: no price issued.") &&
        output.includes("No customer contact or commitment was made.")) ||
        (task.task_type === "website_quality_review" &&
        output.startsWith("MASTER AGENT · WEBSITE QUALITY REVIEW") &&
        output.includes("No website code was modified and nothing was deployed.")) ||
        (task.task_type === "business_growth_review" &&
        output.startsWith("BUSINESS AGENT · 30-DAY GROWTH REVIEW") &&
        output.includes("No customer was contacted and no business record was changed."));
      if (!completionEvidence) verificationIssues.push("Completion evidence does not meet the task-specific verification rule.");
    }
    const resultVerified = verificationIssues.length === 0;
    if (!resultVerified) {
      status = "needs_review";
      output = "MASTER AGENT · RESULT VERIFICATION FAILED: " + verificationIssues.join(" ") +
        " Owner review is required. Original agent output: " + String(output || "No output").slice(0, 1300);
    }
    const { data: savedTask, error: saveError } = await db.from("agent_tasks").update({status,output_summary:output.slice(0,1900),updated_at:new Date().toISOString()}).eq("id",task.id).eq("status","running").select("id").maybeSingle();
    if (saveError || !savedTask) throw new Error("Could not safely save task "+task.id+": "+(saveError?.message || "task status changed before result commit"));
    results.push({task_id:task.id,agent:task.assigned_agent,status,result_verified:resultVerified,verification_issues:verificationIssues,output_summary:output.slice(0,500)});
  }
  await db.from("agent_activity").insert({event_type:"agent_task_execution",summary:"PANNU AI task executor processed "+results.length+" queued task(s)",details:{processed:results.length,tasks:results},result:"Task executor cycle finished; task outputs passed automated status and completion-evidence checks where applicable."});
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
  const mode = body?.mode === "execute_tasks" ? "execute_tasks" : body?.mode === "daily_summary" ? "daily_summary" : body?.mode === "recover_stale_tasks" ? "recover_stale_tasks" : "health";
  if (mode === "execute_tasks") {
    try { return json({ ok: true, mode, ...(await executeQueuedTasks()) }); }
    catch (error) { return json({ ok: false, mode, error: error instanceof Error ? error.message : "Task execution failed" }, 500); }
  }
  if (mode === "recover_stale_tasks") {
    try { return json({ ok: true, mode, ...(await recoverStaleTasks()) }); }
    catch (error) { return json({ ok: false, mode, error: error instanceof Error ? error.message : "Recovery failed" }, 500); }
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
      (health.page_quality_issues?.length ?? health.pages_missing_title_or_h1.length) + " page-quality issues; " +
      (health.api_checks?.length ?? 0) + " APIs checked, " + (health.api_failures?.length ?? 0) + " unreachable; " +
      (health.recent_failed_runs?.length ?? 0) + " failed agent runs and " + (health.recent_failed_tasks?.length ?? 0) + " failed tasks in last 24 hours.";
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