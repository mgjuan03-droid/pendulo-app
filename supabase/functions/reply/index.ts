// Supabase Edge Function: genera la respuesta sugerida para un cliente.
// - Verifica que quien llama tenga sesión (equipo de recepción).
// - Lee el historial del cliente, llama a la API de Anthropic y guarda ambos mensajes.
// Secretos necesarios (Supabase → Edge Functions → Secrets):
//   ANTHROPIC_API_KEY   (obligatorio)
//   ANTHROPIC_MODEL     (opcional, por defecto claude-sonnet-5-5)
import { createClient } from "npm:@supabase/supabase-js@2";
import { SYSTEM_PROMPT } from "./prompt.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  const auth = req.headers.get("Authorization") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || req.headers.get("apikey") || "";
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, anonKey, {
    global: { headers: { Authorization: auth } },
  });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return json({ error: "Sesión no válida. Vuelve a iniciar sesión." }, 401);

  let body: { client_id?: string; text?: string };
  try { body = await req.json(); } catch { return json({ error: "Solicitud inválida" }, 400); }
  const clientId = String(body.client_id ?? "");
  const text = String(body.text ?? "").trim().slice(0, 4000);
  if (!clientId || !text) return json({ error: "Falta el cliente o el mensaje" }, 400);

  const { data: client, error: cErr } = await supabase.from("clients").select("id,name").eq("id", clientId).single();
  if (cErr || !client) return json({ error: "Cliente no encontrado" }, 404);

  const { data: history } = await supabase.from("messages").select("role,content")
    .eq("client_id", clientId).order("id", { ascending: false }).limit(30);
  const prior = (history ?? []).reverse();
  while (prior.length && prior[0].role !== "user") prior.shift();

  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) return json({ error: "Falta configurar ANTHROPIC_API_KEY en Supabase." }, 500);

  const system = SYSTEM_PROMPT + `\n\nNOMBRE DEL CLIENTE (según recepción): ${client.name}`;
  const messages = [...prior.map((m) => ({ role: m.role, content: m.content })), { role: "user", content: text }];

  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: Deno.env.get("ANTHROPIC_MODEL") || "claude-sonnet-5-5", max_tokens: 700, system, messages }),
  });
  if (!r.ok) {
    const detail = await r.text();
    console.error("Anthropic error", r.status, detail);
    return json({ error: r.status === 429 ? "Demasiadas solicitudes seguidas. Espera un momento." : "No se pudo generar la respuesta." }, 502);
  }
  const out = await r.json();
  const reply = (out.content ?? []).filter((b: { type: string }) => b.type === "text").map((b: { text: string }) => b.text).join("").trim();
  if (!reply) return json({ error: "La respuesta llegó vacía. Intenta de nuevo." }, 502);

  const { error: iErr } = await supabase.from("messages").insert([
    { client_id: clientId, role: "user", content: text },
    { client_id: clientId, role: "assistant", content: reply },
  ]);
  if (iErr) console.error("Insert error", iErr);
  return json({ reply, saved: !iErr });
});
