import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("PANNU_ALLOWED_ORIGIN") ?? "https://suryonicenergy-droid.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  const authHeader = req.headers.get("Authorization") ?? "";
  const jwt = authHeader.replace(/^Bearer\s+/i, "");
  if (!jwt) return reply({ error: "Sign in as PANNU AI admin first." }, 401);

  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data: authData, error: authError } = await db.auth.getUser(jwt);
  if (authError || !authData.user) return reply({ error: "Invalid admin session." }, 401);
  const { data: admin, error: adminError } = await db.from("admin_users").select("user_id").eq("user_id", authData.user.id).maybeSingle();
  if (adminError || !admin) return reply({ error: "This account is not an authorized PANNU AI admin." }, 403);

  let input: { outreach_id?: string };
  try { input = await req.json(); } catch { return reply({ error: "Invalid JSON body." }, 400); }
  if (!input.outreach_id) return reply({ error: "outreach_id is required." }, 400);

  const { data: draft, error: readError } = await db.from("agent_outreach")
    .select("id,business_name,contact_phone,channel,message_draft,status,contact_opt_in")
    .eq("id", input.outreach_id).maybeSingle();
  if (readError || !draft) return reply({ error: "Approved outreach draft not found." }, 404);
  if (draft.channel !== "whatsapp") return reply({ error: "This draft is not a WhatsApp message." }, 400);
  if (draft.status !== "approved_to_send") return reply({ error: "Admin approval is required before sending." }, 409);
  if (!draft.contact_opt_in) return reply({ error: "Customer WhatsApp opt-in is not recorded. Do not send unsolicited messages." }, 403);
  const to = String(draft.contact_phone ?? "").replace(/\D/g, "");
  if (to.length < 10 || to.length > 15) return reply({ error: "A valid customer phone number with country code is required." }, 400);

  const token = Deno.env.get("WHATSAPP_ACCESS_TOKEN");
  const phoneId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");
  const templateName = Deno.env.get("WHATSAPP_OUTREACH_TEMPLATE");
  const language = Deno.env.get("WHATSAPP_TEMPLATE_LANGUAGE") ?? "en";
  if (!token || !phoneId || !templateName) {
    return reply({ error: "WhatsApp setup is incomplete. Add WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_OUTREACH_TEMPLATE in Supabase Edge Function secrets." }, 503);
  }

  const graphVersion = "v27.0";
  const response = await fetch(`https://graph.facebook.com/${graphVersion}/${phoneId}/messages`, {
    method: "POST",
    headers: { "Authorization": `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: templateName,
        language: { code: language },
        components: [{ type: "body", parameters: [{ type: "text", text: String(draft.message_draft).slice(0, 1024) }] }]
      }
    })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) return reply({ error: "Meta WhatsApp API rejected the message.", details: result }, 502);
  const messageId = result?.messages?.[0]?.id ?? null;
  await db.from("agent_outreach").update({
    status: "sent_via_api",
    sent_at: new Date().toISOString(),
    provider_message_id: messageId,
    approval_note: "Sent through WhatsApp Cloud API by admin approval"
  }).eq("id", draft.id);
  if (messageId) {
    await db.from("agent_whatsapp_messages").insert({
      provider_message_id: messageId,
      customer_phone: to,
      message_text: String(draft.message_draft).slice(0, 5000),
      direction: "outbound",
      status: "sent"
    });
  }
  await db.from("agent_activity").insert({
    actor_user_id: authData.user.id,
    event_type: "whatsapp_message_sent",
    summary: "Approved WhatsApp template sent to " + draft.business_name,
    details: { outreach_id: draft.id, provider_message_id: messageId },
    result: "Sent"
  });
  return reply({ success: true, message: "WhatsApp template accepted by Meta.", message_id: messageId });
});