"use strict";
/* Grey Cat Deals Ledger
   Data layer: Convex (convex/deals.ts) when VITE_CONVEX_URL / window.CONVEX_URL is set;
   otherwise a fully-working local demo backed by localStorage, so judges can run it
   with zero accounts. Sentry is initialised only when a DSN is provided. */

import { buildExpiryIcs, buildRescuePlan } from "./ledger-export.js";

const DAY = 86400000;
const now = () => Date.now();
const inDays = (d) => now() + d * DAY;

const SEED = [
  { id:"s1", provider:"Nebius Token Factory", title:"Inference credits", kind:"credits", valueUsd:50, remainingPct:38, expiresAt:inDays(46), url:"https://tokenfactory.nebius.com", trap:"Burn rate check: big-prize tasks only, ≤5% of prize per task.", harvested:false },
  { id:"s2", provider:"Presage SmartSpectra", title:"2 months Premium (3,000 credits/mo)", kind:"trial", valueUsd:58, remainingPct:100, expiresAt:inDays(2), url:"https://dev.to/challenges/presage-2026-12-09", trap:"Promo code PRESAGEDEV26 — first 250 only, auto-returns to Free.", harvested:false },
  { id:"s3", provider:"X Premium", title:"Premium free period", kind:"trial", valueUsd:30, remainingPct:100, expiresAt:inDays(21), url:"https://x.com", trap:"Renews $30/mo — renewal decision before expiry, card required.", harvested:false },
  { id:"s4", provider:"Keenable", title:"100k search requests / month", kind:"quota", valueUsd:400, remainingPct:92, expiresAt:inDays(29), url:"https://keenable.ai", trap:"Resets monthly — unused quota is worth $0 on reset day.", harvested:false },
  { id:"s5", provider:"Monid", title:"API credits", kind:"credits", valueUsd:11, remainingPct:100, expiresAt:inDays(90), url:"https://monid.ai", trap:"", harvested:false },
  { id:"s6", provider:"Flova", title:"100 creation credits", kind:"credits", valueUsd:10, remainingPct:100, expiresAt:inDays(26), url:"https://flova.ai", trap:"", harvested:false },
  { id:"s7", provider:"Deepgram", title:"Speech credits", kind:"credits", valueUsd:200, remainingPct:100, expiresAt:inDays(340), url:"https://deepgram.com", trap:"Promo credits may expire 1 year after signup.", harvested:false },
  { id:"s8", provider:"ComputeSDK", title:"Free sandbox pool (shared)", kind:"quota", valueUsd:120, remainingPct:64, expiresAt:inDays(3), url:"https://computesdk.com", trap:"Shared pool drains fast — heavy jobs first, 429 = back off.", harvested:false },
];

let deals = load();
let filter = "all", query = "", sortBy = "expiry";

function load(){
  try{ const raw = localStorage.getItem("grey-cat-ledger"); if(raw) return JSON.parse(raw); }catch(e){ reportError(e); }
  return structuredClone(SEED);
}
function save(){ try{ localStorage.setItem("grey-cat-ledger", JSON.stringify(deals)); }catch(e){ reportError(e); } }

/* Convex live layer: when window.CONVEX_URL is set (src/config.js, filled after
   `npx convex deploy`), the board reads/writes the real Convex deployment over
   its HTTP API (deals:list query polled for realtime refresh; add/spend/
   toggleHarvested/remove mutations). Empty URL = offline local demo. */
const CONVEX_URL = String(window.CONVEX_URL || "").replace(/\/$/, "");
const OWNER = "demo";
let convexLive = false, convexSeeded = false;
async function convexCall(kind, path, args){
  const r = await fetch(`${CONVEX_URL}/api/${kind}`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ path, args, format: "json" }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || data.status === "error") throw new Error(data.errorMessage || `Convex ${kind} ${path} failed: ${r.status}`);
  return data.value;
}
async function convexSync(){
  if (!CONVEX_URL) return;
  const badge = document.querySelector("#syncBadge");
  try {
    let rows = await convexCall("query", "deals:list", { owner: OWNER });
    if (Array.isArray(rows) && rows.length === 0 && !convexSeeded) {
      convexSeeded = true;
      for (const s of SEED) {
        await convexCall("mutation", "deals:add", {
          owner: OWNER, provider: s.provider, title: s.title, kind: s.kind,
          valueUsd: s.valueUsd, remainingPct: s.remainingPct, expiresAt: s.expiresAt,
          url: s.url || undefined, trap: s.trap || undefined,
        });
      }
      rows = await convexCall("query", "deals:list", { owner: OWNER });
    }
    if (Array.isArray(rows)) {
      deals = rows.map(d => ({ ...d, id: d._id }));
      convexLive = true;
      if (badge) badge.textContent = "● Convex live";
      render();
    }
  } catch (err) {
    convexLive = false;
    if (badge) badge.textContent = "● Convex unreachable — local mode";
    reportError(err);
  }
}
async function convexMutate(path, args){
  await convexCall("mutation", path, args);
  await convexSync();
}

/* Sentry (partner): real init when DSN present, no-op otherwise. */
function reportError(err){
  if (window.Sentry && window.__SENTRY_DSN__) window.Sentry.captureException(err);
  console.warn("[ledger]", err);
}
(function initSentry(){
  const dsn = window.__SENTRY_DSN__;
  if(!dsn) return;
  const s = document.createElement("script");
  s.src = "https://browser.sentry-cdn.com/8.0.0/bundle.min.js";
  s.onload = () => window.Sentry && window.Sentry.init({ dsn, tracesSampleRate: 0.2 });
  document.head.appendChild(s);
})();

const $ = (sel) => document.querySelector(sel);
const money = (n) => "$" + n.toLocaleString("en-US",{maximumFractionDigits: n<100?2:0});
const daysLeft = (d) => Math.ceil((d.expiresAt - now()) / DAY);
const remainingUsd = (d) => d.valueUsd * d.remainingPct / 100;
const urgency = (d) => d.harvested ? "used" : daysLeft(d) <= 3 ? "urgent" : daysLeft(d) <= 10 ? "soon" : "ok";

function visible(){
  let list = deals.filter(d =>
    (filter==="all" || (filter==="urgent" && urgency(d)==="urgent") ||
     (filter==="used" && d.harvested) || d.kind===filter) &&
    (d.provider+" "+d.title).toLowerCase().includes(query));
  const key = { expiry:(a,b)=>a.expiresAt-b.expiresAt,
                value:(a,b)=>remainingUsd(b)-remainingUsd(a),
                burn:(a,b)=>(remainingUsd(b)/Math.max(daysLeft(b),1))-(remainingUsd(a)/Math.max(daysLeft(a),1)) }[sortBy];
  return list.sort(key);
}

function render(){
  const active = deals.filter(d=>!d.harvested);
  const atRisk3 = active.filter(d=>daysLeft(d)<=3).reduce((s,d)=>s+remainingUsd(d),0);
  const totalLeft = active.reduce((s,d)=>s+remainingUsd(d),0);
  const harvested = deals.filter(d=>d.harvested).reduce((s,d)=>s+d.valueUsd,0);
  $("#stats").innerHTML = [
    [`${money(totalLeft)}`,"free value still on the table",""],
    [`${money(atRisk3)}`,"expires within 3 days 🔴","danger"],
    [`${active.length}`,"active deals tracked","warn"],
    [`${money(harvested)}`,"already harvested by the cat","good"],
  ].map(([n,l,c])=>`<div class="stat ${c}"><div class="num">${n}</div><div class="lbl">${l}</div></div>`).join("");

  const urgent = active.filter(d=>daysLeft(d)<=3).sort((a,b)=>a.expiresAt-b.expiresAt);
  const box = $("#alertBox");
  if(urgent.length){
    box.hidden = false;
    box.innerHTML = `🚨 <strong>${urgent.length} deal(s) die within 3 days:</strong> ` +
      urgent.map(d=>`${esc(d.provider)} (${money(remainingUsd(d))}, ${daysLeft(d)}d)`).join(" · ") +
      ` — burn them first, thank the cat later.`;
  } else box.hidden = true;

  const list = visible();
  $("#board").innerHTML = list.length ? list.map(card).join("") :
    `<div class="empty">🐈‍⬛ Nothing here. Add a deal before it expires unnoticed.</div>`;
  renderForecast(active);
  const openRescue = $("#rescuePanel");
  if(openRescue && !openRescue.hidden) fillRescuePlan();
}

function card(d){
  const dl = daysLeft(d), u = urgency(d);
  const pill = d.harvested ? `<span class="pill green">✅ harvested</span>`
    : dl < 0 ? `<span class="pill red">💀 expired ${-dl}d ago</span>`
    : dl <= 3 ? `<span class="pill red">🔴 ${dl}d left</span>`
    : dl <= 10 ? `<span class="pill amber">🟠 ${dl}d left</span>`
    : `<span class="pill green">🟢 ${dl}d left</span>`;
  const burn = dl > 0 ? remainingUsd(d)/dl : remainingUsd(d);
  return `<article class="card ${u}">
    <div class="provider">${esc(d.provider)} · ${d.kind}</div>
    <h3>${esc(d.title)}</h3>
    <div class="meta">${pill}<span class="pill blue">${money(remainingUsd(d))} left</span>
      <span class="pill">burn ${money(burn)}/day to finish</span></div>
    <div class="meter"><i style="width:${d.remainingPct}%"></i></div>
    <div class="meter-lbl"><span>${d.remainingPct}% remaining</span><span>expires ${new Date(d.expiresAt).toISOString().slice(0,10)}</span></div>
    ${d.trap ? `<div class="trap">⚠️ ${esc(d.trap)}</div>` : ""}
    <div class="card-actions">
      ${d.url ? `<a class="btn" href="${esc(d.url)}" target="_blank" rel="noopener">Use it ↗</a>` : ""}
      <button class="btn" data-act="spend" data-id="${d.id}">−10% used</button>
      <button class="btn" data-act="harvest" data-id="${d.id}">${d.harvested?"↩ un-harvest":"✅ harvested"}</button>
      <button class="btn" data-act="del" data-id="${d.id}" aria-label="Delete">🗑</button>
    </div></article>`;
}

function renderForecast(active){
  const lastDay = 30;
  const weeks = Array(Math.floor(lastDay / 7) + 1).fill(0);
  for(const d of active){
    const dl = daysLeft(d);
    if(dl >= 0 && dl <= lastDay) weeks[Math.floor(dl / 7)] += remainingUsd(d);
  }
  const max = Math.max(...weeks, 1);
  $("#forecast").innerHTML = weeks.map((v,i)=>
    `<div class="frow"><span>${i===0?"This week":"Week +"+i}</span>
     <div class="fbar"><i style="width:${Math.round(v/max*100)}%"></i></div><b>${money(v)}</b></div>`).join("");
}

function esc(s){ return String(s??"").replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function toast(msg){ const t=$("#toast"); t.textContent=msg; t.classList.add("show"); setTimeout(()=>t.classList.remove("show"),2600); }

/* actions */
$("#board").addEventListener("click", (e)=>{
  const btn = e.target.closest("[data-act]"); if(!btn) return;
  const d = deals.find(x=>x.id===btn.dataset.id); if(!d) return;
  if(convexLive){
    const act = btn.dataset.act;
    const run = act==="spend" ? convexMutate("deals:spend",{id:d.id,pct:10})
      : act==="harvest" ? convexMutate("deals:toggleHarvested",{id:d.id})
      : act==="del" ? convexMutate("deals:remove",{id:d.id}) : null;
    if(run) run.then(()=>toast(`🐈‍⬛ ${d.provider} updated on Convex`)).catch(err=>{reportError(err);toast("Convex update failed — see console");});
    return;
  }
  if(btn.dataset.act==="spend"){ d.remainingPct = Math.max(0, d.remainingPct-10); if(d.remainingPct===0){d.harvested=true; toast(`🎉 ${d.provider} fully harvested`);} }
  if(btn.dataset.act==="harvest"){ d.harvested = !d.harvested; toast(d.harvested?`✅ ${d.provider} marked harvested`:`↩ ${d.provider} back on the board`); }
  if(btn.dataset.act==="del"){ deals = deals.filter(x=>x.id!==d.id); toast(`🗑 ${d.provider} removed`); }
  save(); render();
});
$("#filterChips").addEventListener("click",(e)=>{
  const chip = e.target.closest("[data-filter]"); if(!chip) return;
  filter = chip.dataset.filter;
  document.querySelectorAll(".chip").forEach(c=>c.classList.toggle("active", c===chip));
  render();
});
$("#search").addEventListener("input",(e)=>{ query = e.target.value.toLowerCase(); render(); });
$("#sortSel").addEventListener("change",(e)=>{ sortBy = e.target.value; render(); });
document.addEventListener("keydown",(e)=>{ if(e.key==="/" && document.activeElement.tagName!=="INPUT"){ e.preventDefault(); $("#search").focus(); } });

const dialog = $("#dealDialog");
$("#addBtn").addEventListener("click",()=>{ $("#dealForm").reset(); dialog.showModal(); });
$("#cancelBtn").addEventListener("click",()=>dialog.close());
$("#dealForm").addEventListener("submit",(e)=>{
  const f = new FormData(e.target);
  if(convexLive){
    convexMutate("deals:add",{
      owner:OWNER, provider:f.get("provider"), title:f.get("title"), kind:f.get("kind"),
      valueUsd:Number(f.get("valueUsd")), remainingPct:Number(f.get("remainingPct")),
      expiresAt:new Date(f.get("expiresAt")).getTime(),
      url:f.get("url")||undefined, trap:f.get("trap")||undefined,
    }).then(()=>toast("🐈‍⬛ Deal added on Convex — the cat is watching it now"))
      .catch(err=>{reportError(err);toast("Convex add failed — see console");});
    return;
  }
  deals.unshift({
    id: "d"+Date.now(), provider:f.get("provider"), title:f.get("title"), kind:f.get("kind"),
    valueUsd:Number(f.get("valueUsd")), remainingPct:Number(f.get("remainingPct")),
    expiresAt:new Date(f.get("expiresAt")).getTime(), url:f.get("url")||"", trap:f.get("trap")||"", harvested:false,
  });
  save(); render(); toast("🐈‍⬛ Deal added — the cat is watching it now");
});

$("#digestBtn").addEventListener("click", async ()=>{
  const active = deals.filter(d=>!d.harvested).sort((a,b)=>a.expiresAt-b.expiresAt);
  const lines = ["🐈‍⬛ Grey Cat Deals Ledger — weekly digest",
    ...active.map(d=>`${daysLeft(d)<=3?"🔴":daysLeft(d)<=10?"🟠":"🟢"} ${d.provider}: ${money(remainingUsd(d))} left, ${daysLeft(d)}d${d.trap?" — ⚠️ "+d.trap:""}`),
    `Total on the table: ${money(active.reduce((s,d)=>s+remainingUsd(d),0))}`];
  try{ await navigator.clipboard.writeText(lines.join("\n")); toast("📋 Digest copied — paste it anywhere"); }
  catch(err){ reportError(err); toast("Clipboard blocked — digest is in the console"); console.log(lines.join("\n")); }
});

function downloadTextFile(filename, text, mime){
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(url), 1000);
}

$("#calendarBtn").addEventListener("click", ()=>{
  const ics = buildExpiryIcs(deals, { now: now() });
  downloadTextFile("grey-cat-expiry.ics", ics, "text/calendar;charset=utf-8");
  const count = deals.filter(d=>!d.harvested).length;
  toast(count ? `📅 Downloaded ${count} expiry event(s)` : "📅 Downloaded an empty expiry calendar");
});

const rescuePanel = $("#rescuePanel");
const rescueText = $("#rescueText");
const rescueBtn = $("#rescueBtn");

function fillRescuePlan(){
  rescueText.value = buildRescuePlan(deals, { now: now() });
}

function setRescueOpen(open){
  rescuePanel.hidden = !open;
  rescueBtn.setAttribute("aria-expanded", open ? "true" : "false");
  if(open){
    fillRescuePlan();
    rescueText.focus();
    rescueText.select();
  } else {
    rescueBtn.focus();
  }
}

async function copyPlainText(text, fallbackEl){
  try{
    if(navigator.clipboard && navigator.clipboard.writeText){
      await navigator.clipboard.writeText(text);
      return "clipboard";
    }
  }catch(err){ reportError(err); }
  if(fallbackEl){
    fallbackEl.focus();
    fallbackEl.select();
    try{
      if(document.execCommand("copy")) return "fallback";
    }catch(err){ reportError(err); }
  }
  return "manual";
}

rescueBtn.addEventListener("click", ()=>{
  setRescueOpen(rescuePanel.hidden);
});
$("#rescueCloseBtn").addEventListener("click", ()=>setRescueOpen(false));
$("#rescueCopyBtn").addEventListener("click", async ()=>{
  fillRescuePlan();
  const result = await copyPlainText(rescueText.value, rescueText);
  if(result==="clipboard") toast("📋 Rescue plan copied — paste it anywhere");
  else if(result==="fallback") toast("📋 Rescue plan copied with fallback");
  else toast("Clipboard blocked — plan is selected, copy it manually");
});
document.addEventListener("keydown",(e)=>{
  if(e.key==="Escape" && !rescuePanel.hidden && !dialog.open){
    e.preventDefault();
    setRescueOpen(false);
  }
});

render();
if (CONVEX_URL) { convexSync(); setInterval(convexSync, 4000); }
