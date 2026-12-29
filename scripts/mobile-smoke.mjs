import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pages = [
  "index.html", "assistant.html", "creative-studio.html", "website-builder.html",
  "business-agent.html", "code-builder.html", "opportunity-finder.html", "agent-center.html",
  "agent-control.html", "admin.html", "admin-enquiries.html", "admin-orders.html",
  "admin-tasks.html", "master-agent.html", "privacy.html", "terms.html", "404.html"
];
const mime = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
  ".ico": "image/x-icon", ".woff2": "font/woff2"
};

const server = http.createServer((req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url || "/", "http://127.0.0.1").pathname);
    const candidate = path.resolve(root, "." + pathname);
    if (candidate !== root && !candidate.startsWith(root + path.sep)) {
      res.writeHead(403).end("Forbidden");
      return;
    }
    const target = fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()
      ? path.join(candidate, "index.html") : candidate;
    if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
      res.writeHead(404).end("Not found");
      return;
    }
    res.writeHead(200, { "Content-Type": mime[path.extname(target).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-store" });
    fs.createReadStream(target).pipe(res);
  } catch {
    res.writeHead(400).end("Bad request");
  }
});

await new Promise((resolve, reject) => {
  server.once("error", reject);
  server.listen(0, "127.0.0.1", resolve);
});
const address = server.address();
if (!address || typeof address === "string") throw new Error("Could not start local test server");
const baseUrl = "http://127.0.0.1:" + address.port + "/";
let browser;
const failures = [];
let checked = 0;

try {
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.hostname !== "127.0.0.1") return route.abort();
    return route.continue();
  });

  for (const file of pages) {
    const url = new URL(file, baseUrl).toString();
    try {
      const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 15000 });
      if (!response || !response.ok()) throw new Error("HTTP " + (response?.status() ?? "no response"));
      for (const width of [360, 390]) {
        await page.setViewportSize({ width, height: 844 });
        await page.waitForTimeout(120);
        const metrics = await page.evaluate(() => ({
          viewport: document.documentElement.clientWidth,
          document: document.documentElement.scrollWidth,
          body: document.body?.scrollWidth ?? 0,
          title: document.title,
          viewportMeta: Boolean(document.querySelector('meta[name="viewport"]'))
        }));
        if (!metrics.title.trim()) throw new Error("missing page title");
        if (!metrics.viewportMeta) throw new Error("missing mobile viewport metadata");
        if (Math.max(metrics.document, metrics.body) > metrics.viewport + 2) {
          throw new Error("horizontal overflow at " + width + "px (document " + metrics.document + "px)");
        }
      }
      const sectionButton = page.locator(".pn-section-btn");
      const pageButton = page.locator(".pn-menu-btn");
      if (await sectionButton.count() !== 1 || await pageButton.count() !== 1) throw new Error("both navigation menu buttons must be present");
      await sectionButton.click();
      if (!(await page.locator(".pn-section-drawer.open").count())) throw new Error("page sections menu did not open");
      if (!(await page.locator(".pn-section-drawer a").count())) throw new Error("page sections menu has no section links");
      await page.locator(".pn-section-drawer a").first().click();
      if (await page.locator(".pn-section-drawer.open").count()) throw new Error("page sections menu did not close after selecting a section");
      await pageButton.click();
      if (!(await page.locator(".pn-drawer.open").count())) throw new Error("all-pages menu did not open");
      if (await page.locator(".pn-drawer a").count() < 16) throw new Error("all-pages menu is missing navigation links");
      await pageButton.click();
      checked++;
      process.stdout.write("PASS mobile layout and dual navigation: " + file + "\\n");
    } catch (error) {
      failures.push(file + ": " + (error instanceof Error ? error.message : String(error)));
      process.stderr.write("FAIL mobile layout: " + file + "\n");
    }
  }

  await page.setViewportSize({ width: 1365, height: 900 });
  const desktop = await page.goto(baseUrl + "index.html", { waitUntil: "domcontentloaded" });
  if (!desktop?.ok()) failures.push("index.html: desktop home page did not load");
  else {
    const desktopWidth = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }));
    if (desktopWidth.document > desktopWidth.viewport + 2) failures.push("index.html: desktop horizontal overflow");
  }

  // Exercise the browser-local multilingual Creative Studio workflow.
  const creative = await page.goto(baseUrl + "creative-studio.html", { waitUntil: "domcontentloaded" });
  if (!creative?.ok()) throw new Error("Creative Studio did not load for interaction test");
  await page.selectOption("#language", "hi");
  await page.fill("#brand", "PANNU AI Test");
  await page.fill("#audience", "Small business owners");
  await page.fill("#goal", "Create a clear campaign to introduce our new digital service.");
  await page.fill("#headline", "Build your next idea");
  await page.click("#go");
  const brief = await page.locator("#out").textContent();
  if (!brief?.includes("क्रिएटिव प्रोडक्शन ब्रीफ") || !brief.includes("PANNU AI Test") || !brief.includes("Small business owners")) {
    throw new Error("Creative Studio did not generate the expected Hindi brief and brand fields");
  }
  if (await page.locator("#copy").isDisabled() || await page.locator("#download").isDisabled() || await page.locator("#print").isDisabled()) {
    throw new Error("Creative Studio export actions did not become available");
  }
  await page.evaluate(() => { window.__pannuPrintCalled = false; window.print = () => { window.__pannuPrintCalled = true; }; });
  await page.click("#print");
  if (!(await page.evaluate(() => window.__pannuPrintCalled))) throw new Error("Creative Studio print action did not invoke browser print");
  const downloadPromise = page.waitForEvent("download");
  await page.click("#download");
  const download = await downloadPromise;
  if (download.suggestedFilename() !== "pannu-ai-creative-brief.txt") throw new Error("Creative Studio download filename was unexpected");
  process.stdout.write("PASS Creative Studio Hindi brief, fields, print and TXT export\\n");

  // Exercise the local image editor and browser slideshow workflow.
  const pngFixture = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lXcAAAAASUVORK5CYII=", "base64");
  await page.setInputFiles("#editUpload", { name: "smoke-test.png", mimeType: "image/png", buffer: pngFixture });
  await page.waitForFunction(() => !document.querySelector("#downloadImage")?.disabled, null, { timeout: 5000 });
  await page.click("#rotateRight");
  const imageDownloadPromise = page.waitForEvent("download");
  await page.click("#downloadImage");
  const imageDownload = await imageDownloadPromise;
  if (imageDownload.suggestedFilename() !== "pannu-ai-edited-image.png") {
    throw new Error("Image Editor export filename was unexpected");
  }
  process.stdout.write("PASS Creative Studio local image load, rotate and PNG export\\n");

  await page.click("#makeVideo");
  if (!(await page.locator("#videoStatus").textContent()).includes("Choose at least one photo")) {
    throw new Error("Video Maker did not validate an empty photo selection");
  }
  await page.setInputFiles("#videoImages", { name: "slideshow-test.png", mimeType: "image/png", buffer: pngFixture });
  await page.fill("#videoTitle", "PANNU AI smoke test");
  await page.selectOption("#videoSeconds", "2");
  await page.click("#makeVideo");
  await page.waitForFunction(() => {
    const status = document.querySelector("#videoStatus")?.textContent || "";
    return status.includes("Video ready") || status.includes("not supported") || status.includes("Could not create video");
  }, null, { timeout: 15000 });
  const videoStatus = await page.locator("#videoStatus").textContent();
  if (!videoStatus.includes("Video ready")) {
    throw new Error("Video Maker did not produce a WebM in Chromium: " + videoStatus);
  }
  if (await page.locator("#downloadVideo").isDisabled()) {
    throw new Error("Video Maker download action remained disabled after recording");
  }
  process.stdout.write("PASS Creative Studio slideshow recording and WebM readiness\\n");

} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}

process.stdout.write("PANNU AI browser smoke: " + checked + "/" + pages.length + " pages passed mobile layout checks.\n");
if (failures.length) {
  process.stderr.write(failures.join("\n") + "\n");
  process.exitCode = 1;
}
