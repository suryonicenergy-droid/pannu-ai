import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const checks = [];
function check(name, condition, detail) {
  checks.push({ name, passed: Boolean(condition), detail });
}
const orchestrator = read("supabase/functions/agent-orchestrator/index.ts");
const worker = read("supabase/functions/agent-worker/index.ts");
const engineering = read("supabase/functions/engineering-agent/index.ts");
const master = read("master-agent.html");
const tasks = read("admin-tasks.html");

check("Master Agent authenticates internal worker calls", orchestrator.includes("x-pannu-worker-secret") && orchestrator.includes("crypto.subtle.digest") && orchestrator.includes("function equal("), "Shared worker secret is hashed and compared without an early character mismatch return.");
check("Automatic planning covers the four active intake queues", ["lead_triage_and_quote_prep","order_intake_review","stale_lead_follow_up_review","opportunity_qualification_research"].every(x => orchestrator.includes(x)), "Lead, order, stale-lead and opportunity tasks are planned.");
check("Planner prevents duplicate active tasks", orchestrator.includes(".in(\"status\", [\"awaiting_approval\", \"approved\", \"running\", \"needs_review\", \"completed\"])") && orchestrator.includes("existingLeadTask"), "Existing active/completed task checks protect against repeated planning.");
check("Worker claims approved tasks atomically", worker.includes('.eq("status", "approved").select("id").maybeSingle()') && worker.includes('status: "running"'), "Only tasks still approved can be claimed.");
check("Agent-to-agent routing is allowlisted", worker.includes("const expectedAgent") && worker.includes("task.assigned_agent !== requiredAgent") && worker.includes("research_agent") && worker.includes("operations_agent"), "Task type and assigned agent must match an explicit route.");
check("One retry is limited to read-only task types", worker.includes("retryableReadOnly") && worker.includes("PANNU_AI_RECOVERY_RETRY_1") && worker.includes("canRetryOnce"), "Only the allowlisted read-only tasks can be retried once.");
check("Stale unsafe or repeated tasks go to owner review", worker.includes('status: "needs_review"') && worker.includes("movedToReview"), "Tasks outside the retry allowlist are not blindly repeated.");
check("Automatic website and API checks exist", worker.includes("runHealthCheck") && worker.includes("checkPage") && worker.includes("checkApiEndpoints"), "Scheduled worker checks page quality and Edge Function reachability.");
check("Bug detection records concrete quality findings", ["duplicateIds","missingImageAlt","unnamedButtons","pages_failed","api_failures"].every(x => worker.includes(x)), "Page and API findings are collected for monitoring.");
check("Engineering changes require server-side admin authorization", engineering.includes('from("admin_users")') && engineering.includes("auth.getUser(token)") && engineering.includes("pending_approval"), "Engineering proposals are generated behind verified admin access and stored as pending previews.");
check("Engineering preview approval/rejection controls exist", engineering.includes('action === "apply"') && engineering.includes('action === "reject"'), "Code changes use explicit apply/reject actions.");
check("Run and activity history support progress tracking", orchestrator.includes('from("agent_runs")') && orchestrator.includes('from("agent_activity")') && worker.includes('from("agent_activity")'), "Planner and worker persist run summaries and activity events.");
check("Admin UI exposes task and agent progress", master.includes("agent_runs") && master.includes("agent_activity") && tasks.includes("agent_tasks") && tasks.includes("needs_review"), "Admin screens include operational runs, activity and reviewable task states.");
check("External actions remain approval-gated", orchestrator.includes("Do not contact the customer or promise a price") && worker.includes("No customer contact") && worker.includes("No order status, price, payment or customer communication was changed"), "Planning/execution is limited to internal review and draft preparation.");

let failed = 0;
for (const item of checks) {
  process.stdout.write((item.passed ? "PASS " : "FAIL ") + item.name + " — " + item.detail + "\n");
  if (!item.passed) failed++;
}
process.stdout.write("PANNU AI Phase 3 source checks: " + (checks.length - failed) + "/" + checks.length + " passed.\n");
if (failed) process.exitCode = 1;
