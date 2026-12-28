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

const adminTasksPath = path.join(root, "admin-tasks.html");
if (fs.existsSync(adminTasksPath)) {
  const adminTasks = fs.readFileSync(adminTasksPath, "utf8");
  if (!/status:\s*"awaiting_approval"/.test(adminTasks)) failures.push("admin-tasks.html: new tasks must start awaiting approval");
  if (!/\.eq\(["']status["'],\s*["']awaiting_approval["']\)/.test(adminTasks)) failures.push("admin-tasks.html: approval update must be guarded by the current awaiting_approval status");
  if (!/updateTaskStatus\(r\.id,\s*["']approved["']\)/.test(adminTasks)) failures.push("admin-tasks.html: explicit approve action is missing");
  if (!/manual review only/i.test(adminTasks)) failures.push("admin-tasks.html: general tasks must be identified as manual-review-only");
}

console.log("PANNU AI site checks: " + htmlFiles.length + " HTML page(s) scanned.");
if (failures.length) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
} else {
  console.log("PASS: doctype, title, viewport, responsive sizing and unique IDs on all HTML pages.");
}
