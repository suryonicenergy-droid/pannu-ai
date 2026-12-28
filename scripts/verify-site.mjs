import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const ignored = new Set([".git", "node_modules", ".github"]);
const htmlFiles = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ignored.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.isFile() && entry.name.toLowerCase().endsWith(".html")) htmlFiles.push(full);
  }
}
walk(root);
const failures = [];
for (const file of htmlFiles) {
  const html = fs.readFileSync(file, "utf8");
  const label = path.relative(root, file);
  if (!/<!doctype html>/i.test(html)) failures.push(label + ": missing HTML doctype");
  if (!/<title\b[^>]*>[\s\S]*?\S[\s\S]*?<\/title>/i.test(html)) failures.push(label + ": missing non-empty title");
  if (!/<meta\b(?=[^>]*\bname=["']viewport["'])[^>]*>/i.test(html)) failures.push(label + ": missing mobile viewport");
  const mobileReady = /@media\s*\(/i.test(html) || /clamp\(|(?:max|min)-width\s*:/i.test(html);
  if (!mobileReady) failures.push(label + ": no responsive CSS rule or fluid sizing detected");
  const ids = [...html.matchAll(/\bid=["']([^"']+)["']/gi)].map(match => match[1]);
  const duplicates = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
  if (duplicates.length) failures.push(label + ": duplicate IDs: " + duplicates.join(", "));
}

const workerPath = path.join(root, "supabase", "functions", "agent-worker", "index.ts");
if (!fs.existsSync(workerPath)) {
  failures.push("supabase/functions/agent-worker/index.ts: deployed task worker source must be version-controlled");
} else {
  const worker = fs.readFileSync(workerPath, "utf8");
  if (!worker.includes('new RegExp("\\\\b" + escaped + "\\\\s*=\\\\s*')) failures.push("agent-worker: HTML attribute parser must preserve whitespace matching in its RegExp string");
  if (!/\.eq\(["']status["'],\s*["']approved["']\)/.test(worker)) failures.push("agent-worker: executor must only select approved tasks");
  if (!/\.eq\(["']status["'],\s*["']running["']\)/.test(worker)) failures.push("agent-worker: stale recovery must guard its status transition");
  if (!/resultVerified/.test(worker) || !/needs_review/.test(worker)) failures.push("agent-worker: task result verification and owner-review fallback are required");
  if (!/No email, WhatsApp, SMS or other customer message was sent/.test(worker)) failures.push("agent-worker: customer follow-up must remain draft-only");
  if (!worker.includes("function canonicalResearchUrl") || !worker.includes("Source confidence: ")) failures.push("agent-worker: research provenance and canonical URL deduplication are required");
  if (!worker.includes("PANNU_AI_RECOVERY_RETRY_1") || !worker.includes("retryableReadOnly")) failures.push("agent-worker: stale recovery must limit automatic retries to one read-only retry");
  if (!worker.includes('.eq("id",task.id).eq("status","running")')) failures.push("agent-worker: task result writes must be guarded against stale status changes");

}

const adminTasksPath = path.join(root, "admin-tasks.html");
if (fs.existsSync(adminTasksPath)) {
  const adminTasks = fs.readFileSync(adminTasksPath, "utf8");
  if (!/status:\s*"awaiting_approval"/.test(adminTasks)) failures.push("admin-tasks.html: new tasks must start awaiting approval");
  if (!/\.eq\(["']status["'],\s*["']awaiting_approval["']\)/.test(adminTasks)) failures.push("admin-tasks.html: approval update must be guarded by the current awaiting_approval status");
  if (!/updateTaskStatus\(r\.id,\s*["']approved["']\)/.test(adminTasks)) failures.push("admin-tasks.html: explicit approve action is missing");
  if (!/manual review only/i.test(adminTasks)) failures.push("admin-tasks.html: general tasks must be identified as manual-review-only");
  for (const taskType of ["lead_triage_and_quote_prep", "stale_lead_follow_up_review", "quotation_preparation_review", "opportunity_qualification_research", "order_intake_review", "project_management_review", "payment_tracking_review", "website_quality_review", "business_growth_review"]) {
    if (!adminTasks.includes(taskType)) failures.push("admin-tasks.html: missing supported task type " + taskType);
  }
  if (!/type===["\']lead_triage_and_quote_prep["\']\|\|type===["\']stale_lead_follow_up_review/.test(adminTasks)) failures.push("admin-tasks.html: lead task UUID validation is incomplete");
  if (!/type===["\']order_intake_review["\']\|\|type===["\']project_management_review/.test(adminTasks)) failures.push("admin-tasks.html: order task UUID validation is incomplete");
}


const mobileSmokePath = path.join(root, "scripts", "mobile-smoke.mjs");
if (!fs.existsSync(mobileSmokePath)) failures.push("scripts/mobile-smoke.mjs: automated mobile browser checks are required");
const deploymentWorkflowPath = path.join(root, ".github", "workflows", "production-pages.yml");
if (!fs.existsSync(deploymentWorkflowPath)) {
  failures.push(".github/workflows/production-pages.yml: controlled production deployment workflow is required");
} else {
  const deploymentWorkflow = fs.readFileSync(deploymentWorkflowPath, "utf8");
  if (!deploymentWorkflow.includes("confirm_production_deploy") || !deploymentWorkflow.includes("inputs.confirm_production_deploy == true")) failures.push("production deployment must require explicit owner confirmation");
  if (!deploymentWorkflow.includes("actions/deploy-pages@v4")) failures.push("production deployment must publish through GitHub Pages deployment action");
  if (!deploymentWorkflow.includes("github.ref == 'refs/heads/main'")) failures.push("production deployment must be restricted to the main branch");
}

console.log("PANNU AI site checks: " + htmlFiles.length + " HTML page(s) scanned.");
if (failures.length) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
} else {
  console.log("PASS: doctype, title, viewport, responsive sizing and unique IDs on all HTML pages.");
}
