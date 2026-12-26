import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function validSignature(raw: string, signature: string | null, secret: string) {
  if (!signature?.startsWith("sha256=")) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw)));
  const hex = [...mac].map(x => x.toString(16).padStart(2, "0")).join("");
  const expected = "sha256=" + hex;
  if (expected.length !== signature.length) return false;
  let diff = 0; for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  const verifyToken = Deno.env.get("WHATSAPP_WEBHOOK_VERIFY_TOKEN") ?? "";
  if (req.method === "GET") {
    const u = new URL(req.url);
    if (u.searchParams.get("hub.mode") === "subscribe" && u.searchParams.get("hub.verify_token") === verifyToken && verifyToken) {
      return new Response(u.searchParams.get("hub.challenge") ?? "", { status: 200 });
    }
    return new Response("Webhook verification failed", { status: 403 });
  }
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const raw = await req.text();
  const appSecret = Deno.env.get("META_APP_SECRET") ?? "";
  if (!appSecret || !(await validSignature(raw, req.headers.get("x-hub-signature-256"), appSecret))) {
    return new Response("Invalid webhook signature", { status: 401 });
  }

  const payload = JSON.parse(raw);
  const url = Deno.env.get("SUPABASE_URL")!;
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const db = createClient(url, key, { auth: { persistSession: false } });
  const messages: Array<{ from: string; id: string; type: string; text?: { body?: string } }> = [];
  for (const entry of payload.entry ?? []) for (const change of entry.changes ?? []) {
    for (const message of change.value?.messages ?? []) messages.push(message);
  }

  for (const m of messages) {
    const body = m.type === "text" ? (m.text?.body ?? "") : "[Incoming WhatsApp " + m.type + " message]";
    const phone = String(m.from ?? "").replace(/\D/g, "");
    if (!phone || !m.id) continue;
    const { error } = await db.from("agent_whatsapp_messages").upsert({
      provider_message_id: m.id, customer_phone: phone, message_text: body.slice(0, 5000),
      direction: "inbound", status: "received"
    }, { onConflict: "provider_message_id", ignoreDuplicates: true });
    if (error) console.error("Could not save inbound WhatsApp message", error.message);

    const { data: settings } = await db.from("agent_contact_settings").select("admin_whatsapp").not("admin_whatsapp", "is", null).limit(1).maybeSingle();
    const alertPhone = String(settings?.admin_whatsapp ?? "");
    const token = Deno.env.get("WHATSAPP_ACCESS_TOKEN");
    const phoneId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");
    const alertTemplate = Deno.env.get("WHATSAPP_ADMIN_ALERT_TEMPLATE");
    if (alertPhone && token && phoneId && alertTemplate) {
      const preview = (body || "New WhatsApp message").slice(0, 900);
      const sent = await fetch(`https://graph.facebook.com/v27.0/${phoneId}/messages`, {
        method: "POST", headers: { "Authorization": `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp", to: alertPhone, type: "template",
          template: { name: alertTemplate, language: { code: Deno.env.get("WHATSAPP_TEMPLATE_LANGUAGE") ?? "en" },
            components: [{ type: "body", parameters: [{ type: "text", text: phone + ": " + preview }] }] }
        })
      });
      if (!sent.ok) console.error("Admin WhatsApp alert failed", await sent.text());
    }
  }
  return json({ received: true });
});