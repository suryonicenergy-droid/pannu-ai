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
const mime = { ".html":"text/html; charset=utf-8", ".js":"text/javascript; charset=utf-8", ".css":"text/css; charset=utf-8", ".svg":"image/svg+xml" };
const server = http.createServer((req,res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url || "/", "http://127.0.0.1").pathname);
    const file = path.resolve(root, "." + pathname);
    if (file !== root && !file.startsWith(root + path.sep)) return res.writeHead(403).end();
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
    res.writeHead(200, {"Content-Type":mime[path.extname(file)] || "application/octet-stream"});
    fs.createReadStream(file).pipe(res);
  } catch { res.writeHead(400).end(); }
});
await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
const address=server.address();
if(!address || typeof address==="string") throw new Error("Accessibility test server failed to start");
const base="http://127.0.0.1:"+address.port+"/";
let browser;
const failures=[];
try {
  browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.route("**/*",route=>{
    const url=new URL(route.request().url());
    return url.hostname==="127.0.0.1" ? route.continue() : route.abort();
  });
  for(const file of pages) {
    try {
      const response=await page.goto(new URL(file,base).toString(),{waitUntil:"domcontentloaded",timeout:15000});
      if(!response?.ok()) throw new Error("page did not load");
      const menu=page.locator(".pn-menu-btn");
      const sections=page.locator(".pn-section-btn");
      if(await menu.count()!==1 || await sections.count()!==1) throw new Error("navigation buttons missing");
      for(const [control,name] of [[sections,"page sections"],[menu,"all pages"]]) {
        const accessible=await control.getAttribute("aria-label");
        const text=(await control.innerText()).trim();
        if(!(accessible||text)) throw new Error(name+" button has no accessible name");
        await control.focus();
        if(!(await control.evaluate(el=>el===document.activeElement))) throw new Error(name+" button cannot receive keyboard focus");
        await page.keyboard.press("Enter");
        const drawer=name==="page sections"?page.locator(".pn-section-drawer"):page.locator(".pn-drawer");
        if(!(await drawer.evaluate(el=>el.classList.contains("open")))) throw new Error(name+" button does not activate with Enter");
        if(await control.getAttribute("aria-expanded")!=="true") throw new Error(name+" button aria-expanded did not update");
        await page.keyboard.press("Escape");
        // Escape is not assumed to dismiss the drawer; Space must still activate the control.
        await control.focus();
        await page.keyboard.press("Space");
        if(!(await drawer.evaluate(el=>el.classList.contains("open")))) throw new Error(name+" button does not activate with Space");
        await page.keyboard.press("Escape");
        await page.locator("body").click({position:{x:2,y:2}});
      }
      const navLinks=page.locator(".pn-drawer a");
      await menu.click();
      const count=await navLinks.count();
      if(count<16) throw new Error("all-pages drawer has fewer than 16 links");
      for(let i=0;i<count;i++) {
        const link=navLinks.nth(i);
        const label=(await link.innerText()).trim();
        const aria=await link.getAttribute("aria-label");
        if(!(label||aria)) throw new Error("navigation link "+i+" has no accessible name");
        const href=await link.getAttribute("href");
        if(!href) throw new Error("navigation link "+i+" has no destination");
      }
      process.stdout.write("PASS keyboard navigation and accessible names: "+file+"\n");
    } catch(error) {
      failures.push(file+": "+(error instanceof Error?error.message:String(error)));
      process.stderr.write("FAIL accessibility: "+file+"\n");
    }
  }
} finally {
  if(browser) await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
if(failures.length) {
  process.stderr.write(failures.join("\n")+"\n");
  process.exitCode=1;
} else {
  process.stdout.write("PANNU AI accessibility smoke checks: "+pages.length+"/"+pages.length+" pages passed.\n");
}
