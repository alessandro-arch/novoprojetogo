import { createClient } from "npm:@supabase/supabase-js@2.95.3";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { schema, challengeAgeValid } from "./validation.ts";
const headers = { ...corsHeaders, "Content-Type": "application/json" };
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
const allowedOrigin = (origin: string) => origin === "https://projetogo.innovago.app" || origin === "https://projetogo.lovable.app" || origin === "http://localhost:8080" || origin === "https://id-preview--1a559eba-0539-4eb6-b753-ea572e9cc56a.lovable.app";
async function signature(text: string, secret: string) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(text)))).map(b => b.toString(16).padStart(2, "0")).join("");
}
Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const origin = req.headers.get("origin") || "";
  if (!allowedOrigin(origin)) return response({ error: "Origem de envio não permitida." }, 403);
  const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const url = Deno.env.get("SUPABASE_URL");
  if (!secret || !url) return response({ error: "Envio indisponível. Escreva para contato@innovago.app." }, 503);
  try {
    if (req.method === "GET") {
      const text = `${Date.now()}.${crypto.randomUUID()}`;
      return response({ challenge: `${text}.${await signature(text, secret)}` });
    }
    if (req.method !== "POST") return response({ error: "Método não permitido." }, 405);
    if (Number(req.headers.get("content-length") || 0) > 16000) return response({ error: "Pedido muito longo." }, 413);
    const body = await req.text();
    if (body.length > 16000) return response({ error: "Pedido muito longo." }, 413);
    const parsed = schema.safeParse(JSON.parse(body));
    if (!parsed.success) return response({ error: "Confira nome, instituição, e-mail, módulo e o tamanho da mensagem." }, 400);
    const { challenge, website, ...values } = parsed.data;
    const [time, nonce, sig] = challenge.split(".");
    const expected = await signature(`${time}.${nonce}`, secret);
    if (website || !nonce || sig?.length !== expected.length || !Array.from(expected).every((c, i) => c === sig[i]) || !challengeAgeValid(Number(time), Date.now())) {
      return response({ error: "Não foi possível verificar o envio. Aguarde alguns segundos e tente novamente." }, 400);
    }
    const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: requestId, error } = await db.rpc("create_demonstration_request", { p_id: nonce, p_name: values.name, p_institution: values.institution, p_email: values.email, p_module: values.module, p_message: values.message });
    if (error?.message?.includes("request_limit")) return response({ error: "Você já enviou três pedidos neste e-mail em uma hora. Aguarde uma hora antes de tentar novamente ou escreva para contato@innovago.app." }, 429);
    const data = requestId ? { id: requestId } : null;
    if (error?.code === "23505") return response({ error: "Este envio já foi processado. Atualize a verificação antes de enviar novamente." }, 409);
    if (error || !data) return response({ error: "Não foi possível salvar. Tente novamente ou escreva para contato@innovago.app." }, 503);
    let notificationStatus = "unavailable";
    const emailKey = Deno.env.get("RESEND_API_KEY");
    if (emailKey) {
      try {
        const sent = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${emailKey}`, "Content-Type": "application/json", "Idempotency-Key": `demonstration-${data.id}` }, body: JSON.stringify({
          from: "ProjetoGO <noreply@innovago.app>", to: ["contato@innovago.app"], subject: "ProjetoGO: pedido de demonstração", text: `Nome: ${values.name}\nInstituição: ${values.institution}\nE-mail: ${values.email}\nMódulo: ${values.module}\n\n${values.message}\n\nPedido: ${data.id}`,
        }) });
        const result = await sent.json();
        notificationStatus = sent.ok && result.id ? "sent" : "failed";
        await db.from("demonstration_requests").update({ notification_status: notificationStatus, notification_id: notificationStatus === "sent" ? result.id : null }).eq("id", data.id);
      } catch { notificationStatus = "failed"; }
    }
    if (notificationStatus !== "sent") await db.from("demonstration_requests").update({ notification_status: notificationStatus }).eq("id", data.id);
    return response({ success: true });
  } catch { return response({ error: "Não foi possível enviar. Confira os campos e tente novamente." }, 400); }
});
