import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const allowedOrigin = Deno.env.get("PANNU_ALLOWED_ORIGIN") ?? "https://suryonicenergy-droid.github.io";
const MAX_FEED_BYTES = 1_000_000;
const corsHeaders = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
function reply(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
function decodeXml(value: string) {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, raw) => {
      const code = Number(raw);
      return Number.isInteger(code) && code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
        ? String.fromCodePoint(code) : " ";
    })
    .replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}
function tag(block: string, name: string) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = block.match(new RegExp("<" + escaped + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + escaped + ">", "i"));
  return match ? decodeXml(match[1]) : "";
}
async function readLimited(response: Response, maxBytes: number): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error("Public feed exceeded the 1 MB safety limit.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const joined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { joined.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder().decode(joined);
}
async function searchFeed(term: string) {
  const feedUrl = "https://news.google.com/rss/search?q=" + encodeURIComponent(term) + "&hl=en-IN&gl=IN&ceid=IN:en";
  const response = await fetch(feedUrl, {
    headers: { "User-Agent": "PANNU-AI-Public-RSS-Research/1.0", "Accept": "application/rss+xml, application/xml, text/xml" },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("Public news feed returned HTTP " + response.status);
  const xml = await readLimited(response, MAX_FEED_BYTES);
  const items = xml.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) ?? [];
  return items.slice(0, 20).flatMap((block) => {
    const title = tag(block, "title");
    const link = tag(block, "link");
    const description = tag(block, "description");
    const pubDate = tag(block, "pubDate");
    if (!title || !/^https:\/\//i.test(link)) return [];
    return [{
      title: title.slice(0, 240), url: link.slice(0, 1000),
      summary: description.slice(0, 500), published_at: pubDate.slice(0, 100), query: term,
    }];
  });
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    const origin = req.headers.get("origin");
    if (origin && origin !== allowedOrigin) return reply({ error: "Origin not allowed" }, 403);
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  const origin = req.headers.get("origin");
  if (origin && origin !== allowedOrigin) return reply({ error: "Origin not allowed" }, 403);
  try {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!token) return reply({ error: "Please sign in as PANNU AI admin." }, 401);
    const body = await req.json().catch(() => ({}));
    const service = typeof body.service === "string" ? body.service.trim().slice(0, 100) : "";
    const location = typeof body.location === "string" ? body.location.trim().slice(0, 100) : "";
    const extra = typeof body.extra === "string" ? body.extra.trim().slice(0, 100) : "";
    if (service.length < 2 || location.length < 2) return reply({ error: "Enter a service and location." }, 400);

    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return reply({ error: "Server configuration missing." }, 503);
    const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: auth, error: authError } = await db.auth.getUser(token);
    if (authError || !auth.user) return reply({ error: "Admin session expired. Sign in again." }, 401);
    const { data: admin, error: adminError } = await db.from("admin_users").select("user_id").eq("user_id", auth.user.id).maybeSingle();
    if (adminError) return reply({ error: "Admin verification failed." }, 500);
    if (!admin) return reply({ error: "This account is not an authorized PANNU AI admin." }, 403);

    const terms = [
      '"' + service + '" "' + location + '" business',
      '"' + service + '" "' + location + '" company OR shop OR clinic',
      '"' + location + '" new business opening OR expansion',
    ];
    if (extra) terms.push('"' + location + '" "' + extra + '" business');
    const settled = await Promise.allSettled(terms.slice(0, 4).map(searchFeed));
    const results: any[] = [];
    const failures: string[] = [];
    for (const result of settled) {
      if (result.status === "fulfilled") results.push(...result.value);
      else failures.push(result.reason instanceof Error ? result.reason.message.slice(0, 120) : "Feed request failed");
    }
    // Google News can return the same story in several query feeds with
    // different tracking URLs. Deduplicate by both canonical URL and title.
    const seenUrls = new Set<string>();
    const seenTitles = new Set<string>();
    const candidates = results.filter(item => {
      let canonicalUrl = item.url.trim();
      try {
        const parsed = new URL(canonicalUrl);
        parsed.hash = "";
        parsed.search = "";
        canonicalUrl = parsed.toString().replace(/\\/$/, "");
      } catch {
        canonicalUrl = canonicalUrl.split(/[?#]/)[0].replace(/\\/$/, "");
      }
      const normalizedTitle = item.title
        .normalize("NFKC")
        .toLocaleLowerCase("en")
        .replace(/[^\\p{L}\\p{N}]+/gu, " ")
        .trim()
        .replace(/\\s+/g, " ");
      if (!canonicalUrl || !normalizedTitle || seenUrls.has(canonicalUrl) || seenTitles.has(normalizedTitle)) {
        return false;
      }
      seenUrls.add(canonicalUrl);
      seenTitles.add(normalizedTitle);
      return true;
    }).slice(0, 16);

    const { error: auditError } = await db.from("agent_activity").insert({
      event_type: "public_opportunity_signal_search",
      summary: "Public RSS research searched " + location + " for " + service + "; returned " + candidates.length + " article signal(s).",
      result: { service, location, count: candidates.length, source: "Google News RSS", stored: false },
    });
    return reply({
      success: true, source: "Google News RSS public feed", service, location, count: candidates.length,
      candidates, stored: false,
      note: "These are public news/article signals, not verified businesses or confirmed buyers. Open each source, identify the business, verify its public listing, then save it manually. No scraping of private accounts, no automatic saving, and no outreach.",
      warning: candidates.length ? null : "No public article signals were returned. Try a broader service or location.",
      feed_warnings: [...failures.slice(0, 3), ...(auditError ? ["Audit log could not be written."] : [])],
    });
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message.slice(0, 220) : "Unexpected discovery error." }, 500);
  }
});
