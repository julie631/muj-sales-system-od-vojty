#!/usr/bin/env node
// Pošle (nebo aktualizuje) lead v DarkHorse CRM po rozboru hovoru.
//
//   node scripts/crm-sync.mjs crm/2026-10-02_kolar-servis.json        ← jen náhled, nic se neodešle
//   node scripts/crm-sync.mjs crm/2026-10-02_kolar-servis.json --ano  ← opravdu odešle do CRM
//
// Do CRM jde jen: jméno, kontakt, telefon, odkaz, téma, stav, datum, výsledek a krátká poznámka.
// Rozbor, skóre a chyby tam NEJDOU. Přihlášení bere z .env.crm (necommituje se, viz .gitignore).
// Jeden klient = jeden lead (external_id = sales-coach:{slug}); další hovor ho jen aktualizuje.

import { readFileSync, existsSync } from "node:fs";
import { basename } from "node:path";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const send = args.includes("--ano");
if (!file) {
  console.error("Použití: node scripts/crm-sync.mjs crm/{datum}_{slug}.json [--ano]");
  process.exit(1);
}

const STAGES = ["napsáno", "domlouváme se", "1 hovor", "2 hovor", "necháme to být"];
const SHOWED = ["pending", "yes", "no"];
const RESULTS = ["open", "won", "lost"];
const ALLOWED = ["name", "contact", "phone", "link", "stage", "topic", "next_step", "meeting_date", "showed", "result", "note"];

const raw = JSON.parse(readFileSync(file, "utf8").replace(/^﻿/, ""));
const slug = basename(file, ".json").replace(/^\d{4}-\d{2}-\d{2}_/, "");

const lead = { showed: "yes", result: "open", stage: "1 hovor" };
for (const k of ALLOWED) if (raw[k] !== undefined && raw[k] !== "") lead[k] = raw[k];
lead.external_id = `sales-coach:${slug}`;

const problems = [];
if (!lead.name) problems.push("chybí name (firma / jméno)");
if (!/^\d{4}-\d{2}-\d{2}$/.test(lead.meeting_date || "")) problems.push("meeting_date musí být ve tvaru RRRR-MM-DD");
if (!STAGES.includes(lead.stage)) problems.push(`stage musí být jedna z: ${STAGES.join(", ")}`);
if (!SHOWED.includes(lead.showed)) problems.push(`showed musí být: ${SHOWED.join(", ")}`);
if (!RESULTS.includes(lead.result)) problems.push(`result musí být: ${RESULTS.join(", ")}`);
if (/smyšlen|ukázkov/i.test(JSON.stringify(raw))) problems.push("vypadá to jako ukázkový hovor — do CRM se neposílá");
if (problems.length) {
  console.error("Lead nelze odeslat:\n- " + problems.join("\n- "));
  process.exit(1);
}

// Poznámka z každého hovoru dostane datum, aby se při opakovaném spuštění nezdvojila.
const noteTag = `[${lead.meeting_date}]`;
if (lead.note) lead.note = `${noteTag} ${lead.note}`;

console.log(send ? "Odesílám do CRM:" : "NÁHLED (nic se neodeslalo — přidej --ano):");
console.log(JSON.stringify(lead, null, 2));
if (!send) process.exit(0);

// --- přihlášení a odeslání ---------------------------------------------------
function loadEnv(path) {
  if (!existsSync(path)) return {};
  const out = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}
const env = loadEnv(".env.crm");
const base = (env.CRM_URL || "https://crm.juliekolarova.cz").replace(/\/$/, "");
if (!env.CRM_EMAIL || !env.CRM_PASSWORD) {
  console.error("V souboru .env.crm chybí CRM_EMAIL nebo CRM_PASSWORD (heslo si tam napiš sama).");
  process.exit(1);
}

let cookie = "";
async function api(method, path, body) {
  const headers = { "Content-Type": "application/json", "X-Requested-With": "crm" };
  if (cookie) headers.Cookie = cookie;
  if (method === "PUT" || method === "DELETE") headers["X-Method"] = method;
  const res = await fetch(base + path, {
    method: method === "GET" ? "GET" : "POST",
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const set = res.headers.getSetCookie?.() ?? [];
  if (set.length) cookie = set.map((c) => c.split(";")[0]).join("; ");
  let data = null;
  try { data = await res.json(); } catch {}
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status}${data?.error ? ": " + data.error : ""}`);
  return data;
}

try {
  await api("POST", "/api/login", { email: env.CRM_EMAIL, password: env.CRM_PASSWORD });
  const list = await api("GET", "/api/deals");
  const deals = Array.isArray(list) ? list : list?.deals ?? [];
  const existing = deals.find((d) => d.external_id === lead.external_id);

  if (!existing) {
    const r = await api("POST", "/api/deals/import", { rows: [lead] });
    console.log(r.imported ? "Hotovo: nový lead je v CRM." : "Lead už v CRM byl (přeskočeno).");
  } else {
    const oldNote = existing.note || "";
    const note = !lead.note || oldNote.includes(noteTag) ? oldNote : oldNote ? `${oldNote}\n\n${lead.note}` : lead.note;
    const body = { ...existing, ...lead, note, amount: existing.amount ?? "" };
    await api("PUT", "/api/deals/" + existing.id, body);
    console.log("Hotovo: lead v CRM aktualizován.");
  }
} catch (e) {
  console.error("Odeslání se nepovedlo: " + e.message);
  process.exit(1);
}
