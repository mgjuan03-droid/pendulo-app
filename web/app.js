// Péndulo · Asistente de mensajes — app del equipo de recepción.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { SUPABASE_URL, SUPABASE_ANON_KEY, TEAM_EMAIL } from "./config.js";
import { FAQ } from "./faq.js";

const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const BM = document.querySelector("#noc .bm").innerHTML;
const SHOW = 30;

let clients = [];          // [{id,name,updated_at}]
let msgs = {};             // client_id -> [{id,role,content}]
let cur = null;
let pending = null;        // {cid,q}
let channel = null;

// ---------- utilidades de copiado ----------
function copyBtn(get, el) {
  el.addEventListener("click", async () => {
    const o = el.textContent;
    try { await navigator.clipboard.writeText(get()); el.textContent = "¡Copiado!"; }
    catch { el.textContent = "Mantén presionado y copia"; }
    setTimeout(() => (el.textContent = o), 1600);
  });
}
const ARTS = {
  membresias: { src: "arte-membresias.png", alt: "Arte de planes de membresía de Péndulo" },
  paquetes: { src: "arte-paquetes-horarios.png", alt: "Arte de paquetes de clases y horarios de Péndulo" },
};
function artKey(m) {
  const x = /^\[\s*arte\s*:\s*([a-zá-ú\s-]+)\]$/i.exec(m.trim());
  if (!x) return null;
  const k = norm(x[1]);
  return k.startsWith("memb") ? "membresias" : k.startsWith("paq") || k.startsWith("hor") ? "paquetes" : null;
}
async function copyImg(src, el) {
  const o = el.textContent;
  try {
    const blob = await (await fetch(src)).blob();
    await navigator.clipboard.write([new ClipboardItem({ [blob.type || "image/png"]: blob })]);
    el.textContent = "¡Imagen copiada!";
  } catch { el.textContent = "Usa «Descargar»"; }
  setTimeout(() => (el.textContent = o), 2200);
}
function artCard(k) {
  const a = ARTS[k], d = document.createElement("div");
  d.className = "art";
  d.innerHTML = `<img src="${a.src}" alt="${a.alt}" loading="lazy"><div class="artbar"><a href="${a.src}" download>Descargar</a><button type="button" class="dark">Copiar imagen</button></div>`;
  d.querySelector("button").addEventListener("click", (e) => copyImg(a.src, e.currentTarget));
  return d;
}
function bubbles(list) {
  const w = document.createElement("div");
  w.className = "bubs";
  list.forEach((m) => {
    const k = artKey(m);
    if (k && ARTS[k]) { w.appendChild(artCard(k)); return; }
    const d = document.createElement("div");
    d.className = "bub";
    d.innerHTML = `<span>${esc(m)}</span><button type="button" class="dark">Copiar</button>`;
    copyBtn(() => m, d.querySelector("button"));
    w.appendChild(d);
  });
  return w;
}

// ---------- guía ----------
function renderFaq() {
  const term = norm($("s").value);
  const list = FAQ.filter((f) => !term || norm(f[0] + " " + f[1].join(" ")).includes(term));
  $("faq").innerHTML = "";
  if (!list.length) { $("faq").innerHTML = `<p class="hint">No hay respuestas con «${esc($("s").value)}».</p>`; return; }
  list.forEach((f) => {
    const d = document.createElement("details");
    d.innerHTML = `<summary>${esc(f[0])}</summary>`;
    d.appendChild(bubbles(f[1]));
    $("faq").appendChild(d);
  });
}
$("s").addEventListener("input", renderFaq);
renderFaq();
$("arts").appendChild(artCard("membresias"));
$("arts").appendChild(artCard("paquetes"));

// pestañas móviles Asistente / Guía
document.querySelectorAll(".tabs button").forEach((b) => b.addEventListener("click", () => {
  document.querySelectorAll(".tabs button").forEach((x) => {
    const on = x === b;
    x.setAttribute("aria-selected", on);
    if (on) $(x.dataset.p).removeAttribute("data-hide"); else $(x.dataset.p).setAttribute("data-hide", "");
  });
  window.scrollTo({ top: 0 });
}));
$("pB").setAttribute("data-hide", "");

// ---------- render ----------
const getC = (id) => clients.find((c) => c.id === id);
function info(m) { $("saveinfo").textContent = m || ""; $("saveinfo").hidden = !m; }

function renderTabs() {
  const box = $("ctabs");
  box.innerHTML = "";
  const term = norm($("cs").value);
  let list = term ? clients.filter((c) => norm(c.name).includes(term)) : clients.slice(0, SHOW);
  const c0 = getC(cur);
  if (c0 && !term && !list.includes(c0)) list = [c0].concat(list.slice(0, SHOW - 1));
  list.forEach((c) => {
    const b = document.createElement("button");
    b.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("aria-selected", c.id === cur);
    b.textContent = c.name; b.title = c.name;
    b.addEventListener("click", () => select(c.id));
    box.appendChild(b);
  });
  if (term && !list.length) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "mk";
    b.textContent = `+ Crear «${$("cs").value.trim().slice(0, 40)}»`;
    b.addEventListener("click", () => openNew($("cs").value.trim()));
    box.appendChild(b);
  }
  $("cmeta").textContent = term
    ? (list.length ? `${list.length} resultado${list.length === 1 ? "" : "s"}` : "Ningún cliente con ese nombre.")
    : clients.length > SHOW ? `Mostrando los ${SHOW} más recientes de ${clients.length}. Usa el buscador para encontrar a los demás.`
    : clients.length ? `${clients.length} cliente${clients.length === 1 ? "" : "s"}` : "";
  $("cmeta").hidden = !$("cmeta").textContent;
  const sel = box.querySelector('[aria-selected="true"]');
  if (sel) sel.scrollIntoView({ block: "nearest", inline: "nearest" });
}
function msgIn(content) {
  const d = document.createElement("div");
  d.className = "msg in";
  d.innerHTML = "<b>Cliente / tu nota</b>";
  d.appendChild(document.createTextNode(content));
  return d;
}
function msgOut(content) {
  const out = document.createElement("div");
  out.className = "msg out";
  out.innerHTML = `<span class="tag"><span class="bm">${BM}</span>Envía en este orden</span><div class="t"></div>`;
  const t = out.querySelector(".t");
  const parts = content.split(/\n\s*-{3,}\s*\n/).map((s) => s.trim()).filter(Boolean);
  if (parts.length && /^nota:/i.test(parts[0])) { const n = document.createElement("div"); n.className = "note"; n.textContent = parts.shift(); t.appendChild(n); }
  if (parts.length) t.appendChild(bubbles(parts));
  return out;
}
function renderLog() {
  const log = $("log");
  log.innerHTML = "";
  const list = msgs[cur] || [];
  list.forEach((m) => log.appendChild(m.role === "user" ? msgIn(m.content) : msgOut(m.content)));
  if (pending && pending.cid === cur) {
    log.appendChild(msgIn(pending.q));
    const p = document.createElement("div");
    p.className = "msg out thinking";
    p.innerHTML = `<span class="tag"><span class="bm">${BM}</span>Escribiendo…</span><div class="t">Pensando…</div>`;
    log.appendChild(p);
  }
  $("chips").hidden = !!(list.length || pending);
}
function render() {
  renderTabs();
  const c = getC(cur);
  $("conv").hidden = !c; $("noc").hidden = !!c;
  if (!c) { $("noct").textContent = clients.length ? "Elige un cliente arriba." : "Aún no hay clientes. Toca «+ Cliente», escribe su nombre y empieza su conversación."; return; }
  $("cname").textContent = c.name;
  renderLog();
  $("send").disabled = !!pending;
  $("status").textContent = pending && pending.cid !== cur ? "Espera a que termine la respuesta del otro cliente…" : "";
}

// ---------- datos ----------
async function loadClients() {
  const { data, error } = await sb.from("clients").select("id,name,updated_at").order("updated_at", { ascending: false }).limit(1000);
  if (error) { info("No se pudieron cargar los clientes. Revisa tu conexión."); return; }
  clients = data;
  if (!cur || !getC(cur)) cur = clients[0]?.id ?? null;
  if (cur && !msgs[cur]) await loadMsgs(cur);
  render();
}
async function loadMsgs(cid) {
  const { data, error } = await sb.from("messages").select("id,role,content").eq("client_id", cid).order("id", { ascending: true }).limit(500);
  if (!error) msgs[cid] = data;
}
async function select(id) {
  cur = id; closeForms(); render();
  if (!msgs[id]) { await loadMsgs(id); if (cur === id) render(); }
  $("q").focus({ preventScroll: true });
}
function subscribe() {
  channel = sb.channel("pendulo")
    .on("postgres_changes", { event: "*", schema: "public", table: "clients" }, (p) => {
      if (p.eventType === "DELETE") { clients = clients.filter((c) => c.id !== p.old.id); delete msgs[p.old.id]; if (cur === p.old.id) cur = clients[0]?.id ?? null; }
      else {
        const row = p.new, i = clients.findIndex((c) => c.id === row.id);
        if (i >= 0) clients[i] = { ...clients[i], ...row }; else clients.push(row);
        clients.sort((a, b) => (b.updated_at || "").localeCompare(a.updated_at || ""));
      }
      render();
    })
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (p) => {
      const m = p.new, list = msgs[m.client_id];
      if (list && !list.some((x) => x.id === m.id)) { list.push({ id: m.id, role: m.role, content: m.content }); list.sort((a, b) => a.id - b.id); }
      if (m.client_id === cur && !(pending && pending.cid === cur)) renderLog();
    })
    .subscribe();
}

// ---------- crear / renombrar / eliminar ----------
let nfMode = "new";
function closeForms() { $("nf").hidden = true; $("delc").hidden = true; }
function openNew(v) { nfMode = "new"; $("nfl").textContent = "Nombre del cliente"; $("nfok").textContent = "Crear"; $("nn").value = v || ""; $("delc").hidden = true; $("nf").hidden = false; $("nn").focus(); }
$("newc").addEventListener("click", () => openNew(""));
$("ren").addEventListener("click", () => { const c = getC(cur); if (!c) return; nfMode = "ren"; $("nfl").textContent = "Nuevo nombre"; $("nfok").textContent = "Guardar"; $("nn").value = c.name; $("delc").hidden = true; $("nf").hidden = false; $("nn").focus(); });
$("nfno").addEventListener("click", closeForms);
$("nf").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("nn").value.trim().slice(0, 60);
  if (!name) return;
  $("nfok").disabled = true;
  if (nfMode === "new") {
    const { data, error } = await sb.from("clients").insert({ name }).select("id,name,updated_at").single();
    if (error) info("No se pudo crear el cliente.");
    else { if (!getC(data.id)) clients.unshift(data); msgs[data.id] = []; cur = data.id; $("cs").value = ""; closeForms(); info(""); }
  } else {
    const { error } = await sb.from("clients").update({ name }).eq("id", cur);
    if (error) info("No se pudo renombrar."); else { const c = getC(cur); if (c) c.name = name; closeForms(); info(""); }
  }
  $("nfok").disabled = false;
  render();
  $("q").focus();
});
$("del").addEventListener("click", () => { const c = getC(cur); if (!c) return; $("nf").hidden = true; $("delt").textContent = `¿Eliminar a ${c.name} y toda su conversación? No se puede deshacer.`; $("delc").hidden = false; });
$("delno").addEventListener("click", closeForms);
$("delyes").addEventListener("click", async () => {
  const id = cur;
  $("delyes").disabled = true;
  const { error } = await sb.from("clients").delete().eq("id", id);
  $("delyes").disabled = false;
  if (error) { info("No se pudo eliminar."); return; }
  clients = clients.filter((c) => c.id !== id); delete msgs[id];
  cur = clients[0]?.id ?? null; closeForms(); render();
  if (cur && !msgs[cur]) { await loadMsgs(cur); render(); }
});
$("cs").addEventListener("input", renderTabs);
$("cs").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); const f = $("ctabs").querySelector("button"); if (f) f.click(); } });

// ---------- generar respuesta ----------
document.querySelectorAll("[data-ex]").forEach((b) => b.addEventListener("click", () => { $("q").value = b.dataset.ex; $("q").focus(); }));
$("q").addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); $("f").requestSubmit(); } });
$("f").addEventListener("submit", async (e) => {
  e.preventDefault();
  const q = $("q").value.trim(), cid = cur;
  if (!q || !cid || pending) return;
  pending = { cid, q }; $("q").value = ""; info(""); render();
  const { data, error } = await sb.functions.invoke("reply", { body: { client_id: cid, text: q } });
  pending = null;
  if (error || !data?.reply) {
    let msg = "No se pudo generar la respuesta. Intenta de nuevo.";
    try { const j = await error?.context?.json?.(); if (j?.error) msg = j.error; } catch {}
    info(msg); $("q").value = q; render(); return;
  }
  await loadMsgs(cid);
  if (!data.saved) info("La respuesta se generó pero no se guardó en el historial.");
  render();
  const last = $("log").lastElementChild;
  if (last && cur === cid) last.scrollIntoView({ behavior: "smooth", block: "start" });
});

// ---------- sesión ----------
$("lf").addEventListener("submit", async (e) => {
  e.preventDefault();
  const pin = $("lp").value.replace(/\D/g, "");
  if (pin.length !== 6) { $("lerr").textContent = "El PIN tiene 6 dígitos."; $("lerr").hidden = false; return; }
  $("lbtn").disabled = true; $("lerr").hidden = true;
  const { error } = await sb.auth.signInWithPassword({ email: TEAM_EMAIL, password: pin });
  $("lbtn").disabled = false;
  if (error) {
    $("lerr").textContent = /rate|too many/i.test(error.message || "") ? "Demasiados intentos. Espera unos minutos." : "PIN incorrecto.";
    $("lerr").hidden = false; $("lp").value = ""; $("lp").focus();
  }
});
$("logout").addEventListener("click", () => sb.auth.signOut());

let started = false;
async function onSession(session) {
  const inApp = !!session;
  $("login").hidden = inApp; $("app").hidden = !inApp; $("who").hidden = !inApp;
  document.querySelector(".tabs").style.visibility = inApp ? "" : "hidden";
  if (inApp) {
    $("whoname").textContent = "Equipo Péndulo";
    if (!started) { started = true; await loadClients(); subscribe(); }
  } else {
    started = false; clients = []; msgs = {}; cur = null;
    if (channel) { sb.removeChannel(channel); channel = null; }
  }
}
// setTimeout evita bloquear el cliente de Supabase dentro del callback de sesión
sb.auth.onAuthStateChange((_e, session) => { setTimeout(() => onSession(session), 0); });
