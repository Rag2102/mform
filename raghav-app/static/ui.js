/* Shared by every screen: the app's data, saving, dialogs, messages, charts and photo upload. */
import { fill, esc, safeUrl, uid, MONTHS, MONTHS_LONG, dayOf } from "./lib.js";
import { ICONS } from "./vendor/icons.js";
import { avatarSVG } from "./vendor/avatar.js";

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const A = {
  S: null, rev: 0, feed: { matches: [], hackathons: [], sources: {} }, live: {}, photos: [],
  tab: "today", item: "", month: null, moneyMonth: null, avatarTab: "hair", more: 40, showDone: false,
  filter: { hack: "ncr", hackSort: "deadline", log: "all", cr: "all", q: "" }, tables: {}, fresh: {}, stamped: {}, arrange: false, moneyDay: "", edits: 0, dirty: false, blocked: false, render() {}
};

/* ---------- talking to the server ---------- */
export async function api(path, opt = {}) {
  const r = await fetch(path, { ...opt, headers: { "X-App": "raghav", ...(opt.headers || {}) } });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(body.error || `Error ${r.status}`), { status: r.status, body });
  return body;
}
const others = "BroadcastChannel" in window ? new BroadcastChannel("raghav-app") : { postMessage() {} };
let busy = false, retry;
/* `quiet` is for things the app fills in by itself, which shouldn't stop you undoing what you just did. */
export function save(quiet) { A.edits++; if (quiet && last?.edits === A.edits - 1) last.edits = A.edits; A.dirty = true; A.render(); flush(); }
export async function flush() {
  if (busy || A.blocked) return;
  busy = true; clearTimeout(retry);
  while (A.dirty) {
    A.dirty = false;
    try { A.rev = (await api("/api/state", { method: "PUT", body: `{"rev":${A.rev},"state":${JSON.stringify(A.S)}}` })).rev; others.postMessage(A.rev); offline(false); }
    catch (e) {
      if (e.status === 409) { A.S = fill(e.body.state); A.rev = e.body.rev; A.edits++; A.dirty = false; A.render(); toast("This was changed in another window. Showing the latest version, so redo your last change."); }
      else { A.dirty = true; offline(true); retry = setTimeout(flush, 4000); break; }
    }
  }
  busy = false;
}
function offline(on) { const el = $("#offline"); if (el.hidden === on) el.hidden = !on; }
/* Another window saved something, so show that version here too. */
export async function sync() {
  if (A.dirty || busy || A.blocked || !A.S) return;
  try { const r = await api("/api/state"); if (r.rev > A.rev && !A.dirty && !busy) { A.S = fill(r.state); A.rev = r.rev; A.edits++; if (!$("dialog[open]")) A.render(); } } catch { /* the next save will report it */ }
}
others.onmessage = sync;
addEventListener("beforeunload", e => { if (A.dirty) e.preventDefault(); });

/* ---------- undo ---------- */
let last = null;
/* Runs a change and remembers how things were, so it can be undone until something else changes. */
export function change(fn) { const before = JSON.stringify(A.S); fn(); save(); last = { before, edits: A.edits }; }
export function undo() {
  if (!last) return "There is nothing to undo.";
  if (last.edits !== A.edits) return "Something else changed after that, so it can't be undone safely.";
  A.S = fill(JSON.parse(last.before)); last = null; save(); return "Undone.";
}

/* ---------- messages and dialogs ---------- */
let toastTimer;
export function toast(text, canUndo) {
  const el = $("#toast"), host = $("dialog[open]") || document.body;
  if (el.parentElement !== host) host.append(el); /* an open dialog would hide anything outside it */
  el.innerHTML = `<span>${esc(text)}</span>${canUndo ? `<button class="link" data-do="undo">Undo</button>` : ""}`;
  el.classList.add("on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("on"), canUndo ? 7000 : 4500);
}
export const dlg = () => $("#dialog");
const home = el => { const t = $("#toast"); if (el.contains(t)) document.body.append(t); };
export function open(html, onsave, cls = "") {
  const d = dlg(); home(d); d.className = "sheet " + cls;
  d.innerHTML = `<form method="dialog" novalidate>${html}</form>`;
  $("form", d).onsubmit = e => {
    e.preventDefault(); const f = e.target, err = $(".err", d), wrong = [...f.elements].find(x => x.willValidate && !x.checkValidity());
    if (wrong) { if (err) err.textContent = `${wrong.closest(".field")?.querySelector("span")?.textContent || wrong.getAttribute("aria-label") || "A field"}: ${wrong.validationMessage || "finish filling this in, or clear all of it."}`; wrong.focus(); return; }
    const r = onsave && onsave(Object.fromEntries(new FormData(f)), f);
    if (typeof r === "string") err.textContent = r; else if (r !== false) { d.close(); home(d); }
  };
  if (!d.open) d.showModal();
  d.scrollTop = 0;
}
export function ask(question, label, detail = "") {
  const d = $("#ask");
  d.innerHTML = `<form method="dialog"><h2>${esc(question)}</h2>${detail ? `<p class="dim">${esc(detail)}</p>` : ""}<div class="foot"><button class="btn" value="no">Cancel</button><button class="btn bad" value="yes">${esc(label)}</button></div></form>`;
  d.showModal();
  return new Promise(ok => { $("form", d).onsubmit = e => { const yes = e.submitter?.value === "yes"; setTimeout(() => ok(yes)); }; d.oncancel = () => ok(false); });
}
export const field = (label, name, type, v, more = "") => `<label class="field"><span>${label}</span><input type="${type}" name="${name}" value="${esc(v)}" ${more}></label>`;
export const pick = (label, name, opts, v, more = "") => `<label class="field"><span>${label}</span><select name="${name}" ${more}>${opts.map(([k, t]) => `<option value="${esc(k)}" ${String(k) === String(v) ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
export const foot = (label, del) => `<div class="err" role="alert"></div><div class="foot">${del ? `<button type="button" class="btn bad" data-do="${del[0]}" data-id="${esc(del[1])}">Delete</button>` : ""}<button type="button" class="btn" data-do="close">Cancel</button><button class="btn main">${label}</button></div>`;
export const BADLINK = "That link doesn't look right. Copy it again from the address bar.";

/* ---------- pieces of interface ---------- */
export const icon = (name, cls = "") => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ICONS.other}</svg>`;
export const ext = 'target="_blank" rel="noopener noreferrer"';
export const go = (l, label, cls = "btn small") => safeUrl(l) ? `<a class="${cls}" href="${safeUrl(l)}" ${ext}>${label}</a>` : "";
export const dateBox = (s, soon) => { const d = dayOf(s); return `<div class="date${soon ? " soon" : ""}"><b>${d.getDate()}</b>${MONTHS[d.getMonth()]}</div>`; };
export const empty = (text, label, act, id) => `<div class="empty"><p>${text}</p>${label ? `<button class="btn" data-do="${act}"${id ? ` data-id="${id}"` : ""}>${label}</button>` : ""}</div>`;
export const head = (title, right = "") => `<header class="page"><h1>${title}</h1><div class="acts">${right}</div></header>`;
export const sub = (title, right = "") => `<div class="head"><h2>${title}</h2>${right ? `<div class="acts">${right}</div>` : ""}</div>`;
export const link = (label, act, id, more = "") => `<button class="link" data-do="${act}"${id !== undefined ? ` data-id="${esc(id)}"` : ""} ${more}>${label}</button>`;
export const meter = (v, max, over) => `<div class="meter${over ? " over" : ""}"><i style="width:${max > 0 ? Math.min(100, Math.max(0, 100 * v / max)) : 0}%"></i></div>`;
const seen = new Map();
export function avatarSrc(opt) {
  const k = JSON.stringify(opt);
  if (!seen.has(k)) { let svg = ""; try { svg = avatarSVG(opt); } catch { svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>`; } seen.set(k, "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg)); }
  return seen.get(k);
}
export const myFace = () => { const a = A.S.avatar; return a.mode === "photo" && /^[0-9a-f]{12}\.jpg$/.test(a.photo) ? "/photos/" + a.photo : avatarSrc(a.opt); };

/* ---------- charts: one colour, value on hover, and the same numbers as a table ---------- */
const niceMax = v => { if (v <= 0) return 1; const p = 10 ** Math.floor(Math.log10(v)); return [1, 1.5, 2, 3, 4, 5, 8, 10].map(k => k * p).find(k => k >= v); };
const table = (cap, a, b, rows) => `<details class="table"><summary>Show as a table</summary><table><caption class="sr">${cap}</caption><thead><tr><th scope="col">${a}</th><th scope="col">${b}</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join("")}</tbody></table></details>`;
export function bars(data, { title, k, fmt, unit = "Amount", first = "Date", scale = 1 }) {
  const max = niceMax(Math.max(0, ...data.map(d => d.v)) / scale) * scale;
  return `<div class="chart k-${k}"><div class="plot" role="img" aria-label="${esc(title)}. The same numbers are in the table below."><div class="grid"><span>${fmt(max)}</span><span>${fmt(max / 2)}</span></div>
    <div class="bars">${data.map(d => `<div class="col${d.on ? " on" : ""}" data-tip="${esc(d.name)}: ${esc(fmt(d.v))}"><i style="height:${100 * d.v / max}%"></i></div>`).join("")}</div></div>
    <div class="ticks" aria-hidden="true">${data.map(d => `<span>${esc(d.label || "")}</span>`).join("")}</div>${table(esc(title), first, unit, data.filter(d => d.v).map(d => [d.name, fmt(d.v)]))}</div>`;
}
export function line(pts, { title, k, fmt, unit }) {
  const vs = pts.map(p => p.v), lo0 = Math.min(...vs), hi0 = Math.max(...vs), pad = Math.max((hi0 - lo0) * .2, .5), lo = lo0 - pad, hi = hi0 + pad, t0 = pts[0].t, t1 = pts[pts.length - 1].t;
  const at = p => [t1 === t0 ? 50 : 100 * (p.t - t0) / (t1 - t0), 100 - 100 * (p.v - lo) / (hi - lo)];
  return `<div class="chart k-${k}"><div class="plot line${pts.length > 20 ? " many" : ""}" role="img" aria-label="${esc(title)}. The same numbers are in the table below."><div class="grid"><span>${fmt(hi)}</span><span>${fmt((hi + lo) / 2)}</span></div>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts.map(p => at(p).map(n => n.toFixed(2)).join(",")).join(" ")}"/></svg>
    ${pts.map(p => { const [x, y] = at(p); return `<span class="dot" style="left:${x}%;top:${y}%" data-tip="${esc(p.name)}: ${esc(fmt(p.v))}"></span>`; }).join("")}</div>
    <div class="ends" aria-hidden="true"><span>${esc(pts[0].name)}</span><span>${pts.length > 1 ? esc(pts[pts.length - 1].name) : ""}</span></div>${table(esc(title), "Date", unit, [...pts].reverse().map(p => [p.name, fmt(p.v)]))}</div>`;
}
addEventListener("pointerover", e => {
  const el = e.target.closest?.("[data-tip]"), tip = $("#tip"); if (!el) { tip.classList.remove("on"); return; }
  const host = el.closest("dialog") || document.body; if (tip.parentElement !== host) host.append(tip);
  tip.textContent = el.dataset.tip; const r = el.getBoundingClientRect(), w = tip.offsetWidth;
  const side = !!el.closest("#dock") && innerWidth > 760; tip.style.left = (side ? r.right + 12 : Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))) + "px"; tip.style.top = (side ? r.top + r.height / 2 - tip.offsetHeight / 2 : Math.max(8, r.top - tip.offsetHeight - 8)) + "px";
  tip.classList.add("on");
});
addEventListener("scroll", () => $("#tip").classList.remove("on"), { passive: true, capture: true });

/* ---------- photos and files ---------- */
async function shrink(file, size) {
  const b = await createImageBitmap(file), k = Math.min(1, size / Math.max(b.width, b.height)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k));
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height); b.close();
  return new Promise((ok, no) => c.toBlob(x => x ? ok(x) : no(new Error("empty")), "image/jpeg", .87));
}
/* Sends photos one by one and returns the names of the ones that worked. */
export async function upload(files, size = 2400) {
  const names = [], bad = [], list = [...files]; let n = 0;
  for (const f of list) {
    if (list.length > 1) toast(`Adding photo ${++n} of ${list.length}`);
    try { names.push((await api("/api/photos", { method: "POST", body: await shrink(f, size) })).name); } catch { bad.push(f.name); }
  }
  A.photos.push(...names);
  if (bad.length) toast(`Couldn't add ${bad.length === 1 ? bad[0] : bad.length + " files"}. Use JPG or PNG photos.`); else if (names.length) toast(`${names.length} ${names.length === 1 ? "photo" : "photos"} added.`);
  return names;
}
export function download(text, name, type) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/* ---------- small helpers used by the screens ---------- */
export const count = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
export const tick = (kind, id, done, name, more = "") => `<input type="checkbox" class="tick" data-do="tick" data-id="${esc(id)}" data-kind="${kind}" ${more} ${done ? "checked" : ""} aria-label="Done: ${esc(name)}">`;
export const edit = (what, id, name) => `<button class="icon" data-do="${what}" data-id="${esc(id)}" aria-label="Edit ${esc(name)}">${icon("edit")}</button>`;
export const addForm = (kind, hint, label, button) => `<form class="add" data-form="${kind}"><input type="text" name="text" placeholder="${esc(hint)}" aria-label="${esc(label)}" maxlength="200" autocomplete="off"><button class="btn main">${button}</button></form>`;
export const title = (x, l) => safeUrl(l) ? `<a class="name" href="${safeUrl(l)}" ${ext}>${esc(x)}</a>` : `<span class="name">${esc(x)}</span>`;
/* Photo files that are no longer needed wait until the next start, so Undo can still bring them back. */
const BIN = "raghav-bin", binned = () => { try { return JSON.parse(localStorage.getItem(BIN)) || []; } catch { return []; } };
export const bin = f => { if (photo(f)) try { localStorage.setItem(BIN, JSON.stringify([...binned(), f].slice(-400))); } catch { /* private window: the file just stays */ } };
export async function emptyBin() {
  const used = JSON.stringify(A.S), list = binned(); if (!list.length || A.blocked) return; try { localStorage.removeItem(BIN); } catch { return; }
  for (const f of new Set(list)) if (photo(f) && !used.includes(f)) await api("/api/photos/" + f, { method: "DELETE" }).catch(() => {});
}
export const photo = f => /^[0-9a-f]{12}\.jpg$/.test(f || "") ? "/photos/" + f : "";
export const chips = (opts, on, act) => opts.map(([k, v]) => `<button class="chip" data-do="${act}" data-id="${k}" aria-pressed="${on === k}">${v}</button>`).join("");
export const hit = x => !A.filter.q || [x.title, x.place, x.venue, x.note].join(" ").toLowerCase().includes(A.filter.q.toLowerCase());
export const search = what => `<input type="search" data-in="q" placeholder="Search ${what}" aria-label="Search ${what}" value="${esc(A.filter.q)}">`;
export const CATICON = { Food: "food", Household: "household", Luxury: "luxury", Travel: "bus", College: "college", Health: "health", Other: "other", Income: "income" };
export { uid, esc, MONTHS_LONG };
