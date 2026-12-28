import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const allowedOrigin = Deno.env.get("PANNU_ALLOWED_ORIGIN") ?? "https://suryonicenergy-droid.github.io";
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
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}
function tag(block: string, name: string) {
  const match = block.match(new RegExp("<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + name + ">", "i"));
  return match ? decodeXml(match[1]) : "";
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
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
    const results: any[] = [];
    const failures: string[] = [];
    for (const term of terms.slice(0, 4)) {
      const feedUrl = "https://news.google.com/rss/search?q=" + encodeURIComponent(term) + "&hl=en-IN&gl=IN&ceid=IN:en";
      try {
        const response = await fetch(feedUrl, { headers: { "User-Agent": "PANNU-AI-Public-RSS-Research/1.0" }, signal: AbortSignal.timeout(9000) });
        if (!response.ok) { failures.push("Public news feed returned HTTP " + response.status); continue; }
        const xml = await response.text();
        const items = xml.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) ?? [];
        for (const block of items) {
          const title = tag(block, "title");
          const link = tag(block, "link");
          const description = tag(block, "description");
          const pubDate = tag(block, "pubDate");
          if (!title || !/^https:\/\//i.test(link)) continue;
          results.push({ title: title.slice(0, 240), url: link.slice(0, 1000), summary: description.slice(0, 500), published_at: pubDate, query: term });
        }
      } catch (error) {
        failures.push(error instanceof Error ? error.message.slice(0, 120) : "Feed request failed");
      }
    }
    const seen = new Set<string>();
    const candidates = results.filter(item => {
      const key = item.url.split("?")[0];
      if (seen.has(key)) return false;
      seen.add(key); return true;
    }).slice(0, 16);
    await db.from("agent_activity").insert({
      event_type: "public_opportunity_signal_search",
      summary: "Public RSS research searched " + location + " for " + service + "; returned " + candidates.length + " article signal(s).",
      result: { service, location, count: candidates.length, source: "Google News RSS", stored: false },
    });
    return reply({
      success: true, source: "Google News RSS public feed", service, location, count: candidates.length,
      candidates, stored: false,
      note: "These are public news/article signals, not verified businesses or confirmed buyers. Open each source, identify the business, verify its public listing, then save it manually. No scraping of private accounts, no automatic saving, and no outreach.",
      warning: candidates.length ? null : "No public article signals were returned. Try a broader service or location.",
      feed_warnings: failures.slice(0, 3),
    });
  } catch (error) {
    return reply({ error: error instanceof Error ? error.message.slice(0, 220) : "Unexpected discovery error." }, 500);
  }
});
