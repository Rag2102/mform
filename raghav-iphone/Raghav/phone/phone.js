/* The parts only the iPhone app and the Mac app have: reminders that arrive when it's closed, sharing, and matching the edges of the screen. */
import { A, $, api, flush, sync, toast } from "./ui.js";
import { dayPlan, habitDue, habitDone, addDays, ymd, mins, pad, clock, safeUrl } from "./lib.js";
import { listen } from "./voice.js";
import { ATTENDFORMS, arrived, reader } from "./attend.js";
const { send, on } = window.phone;

/* ---------- reminders ---------- */
const DAYS = 14, KEY = "raghav-planned", stamp = d => `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const TAB = { class: "college", course: "college", test: "college", workout: "fitness", match: "cricket", game: "cricket", event: "hackathons", trip: "travel", habit: "habits", task: "tasks" };
/* Everything with a time in the next two weeks, and the habits you usually do by a certain time. */
export function upcoming(S, feed, now) {
  const out = [], early = +S.settings.remind || 10;
  for (let i = 0; i < DAYS; i++) {
    const day = addDays(now, i), key = ymd(day), at = m => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, m);
    for (const x of dayPlan(S, feed, day, now)) {
      if (!x.t || x.done || x.kind === "deadline" || (x.m && x.m.start.slice(0, 10) !== key)) continue;
      const t = mins(x.t), start = at(t), when = at(t - early), h = when.getHours(); if (start < now) continue;
      const late = when <= now, left = Math.round((start - now) / 6e4);
      out.push({ id: `${key} ${x.kind} ${x.id} ${x.t}`, at: stamp(when), sort: +when, now: late, title: late ? `${x.name} ${left ? `in ${left} min` : "now"}` : `${x.name} at ${clock(x.t)}`, body: [x.meta, safeUrl(x.link) && x.kind !== "match" && "Press to open"].filter(Boolean).join(". "), link: x.kind === "match" ? "" : safeUrl(x.link) ? x.link : "", tab: TAB[x.kind] || "today", quiet: x.kind === "match" && (h >= 23 || h < 7) });
    }
    if (i < 7) for (const h of S.habits) {
      const ts = Object.values(h.times || {}).sort((a, b) => a - b); if (h.time || ts.length < 5 || !habitDue(h, key) || habitDone(S, h, key)) continue;
      const usual = ts[Math.floor(ts.length / 2)], when = at(usual + 30); if (when <= now) continue;
      out.push({ id: `${key} late ${h.id}`, at: stamp(when), sort: +when, now: false, title: h.name, body: `You usually do this by ${clock(`${pad(Math.floor(usual / 60))}:${pad(usual % 60)}`)}.`, link: "", tab: "habits", quiet: false });
    }
  }
  return out.sort((a, b) => a.sort - b.sort);
}
let last = "";
function plan(force) {
  if (!A.S || A.blocked || Notification.permission !== "granted") return;
  const mark = [A.edits, A.feed.updated, ymd(new Date())].join(); if (mark === last && !force) return; last = mark;
  const now = new Date(); let sent = {}; try { sent = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* none kept */ }
  /* One that was planned earlier has already arrived by its time, so it isn't sent again. */
  const list = upcoming(A.S, A.feed, now).filter(x => !(x.now && sent[x.id])).slice(0, 60), key = ymd(now), kept = {};
  for (const k in sent) if (k.slice(0, 10) === key && sent[k] <= +now) kept[k] = sent[k]; for (const x of list) kept[x.id] = x.now ? +now : x.sort;
  try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* storage is full */ }
  send("plan", { list });
}
setInterval(plan, 2000);
on.notify = () => { if (A.tab === "me" && !$("dialog[open]")) A.render(); plan(true); };
/* New matches and hackathons have arrived. */
on.fresh = async () => { try { A.feed = await api("/api/feed"); if (!$("dialog[open]") && !A.arrange) A.render(); } catch { /* the next check brings them */ } };
on.back = sync; /* the browser version may have saved something meanwhile */
on.leave = async () => { await flush(); await api("/api/state"); };
on.visit = tab => { document.querySelectorAll("dialog[open]").forEach(d => d.close()); A.go(tab); };

on.watching = (event, app, place) => { const was = A.watching?.event; A.watching = app ? { event, app, place } : null; document.body.classList.toggle("watching", !!app); if (was !== A.watching?.event && !A.arrange) A.render(true); };

/* IMS opens in its own screen. When you press the button there, the rows of the attendance table arrive here to be checked and saved. */
on.ims = rows => arrived(ATTENDFORMS, rows);
document.addEventListener("click", e => { if (e.target.closest?.("[data-do=phone-ims]")) send("portal", { read: String(reader) }); }, true);

/* ---------- leaving and coming back ---------- */
document.addEventListener("visibilitychange", () => { if (!document.hidden) return; if (document.body.classList.contains("listening")) listen(); flush(); plan(); });

/* ---------- sharing ---------- */
document.addEventListener("click", async e => {
  const a = e.target.closest?.("a[href='/api/backup']"); if (a) { e.preventDefault(); toast("Packing your backup."); await flush(); send("backup").catch(m => toast(String(m.message || m))); return; }
  const s = e.target.closest?.("[data-do=phone-settings]"); if (s) send("settings", { what: s.dataset.what || "notify" });
}, true);

/* ---------- small touches ---------- */
/* An empty date or time box shows an example, such as 12:30 PM. mac.css fades it, so it doesn't look filled in. */
document.addEventListener("input", e => { if (/^(date|time|month|datetime-local)$/.test(e.target.type)) e.target.dataset.has = e.target.value ? "yes" : "no"; }, true);
document.addEventListener("change", e => { if (e.target.matches?.("input.tick") && e.target.checked) send("tap"); }, true);
document.addEventListener("click", e => { if (e.target.closest?.("[data-do=habit-tick], [data-do=mic], [data-do=listen], [data-do=p-pause]")) send("tap"); }, true);
/* The clock and battery at the top turn dark on light screens, and the edges take the page's colour. */
let look = "";
const match = () => {
  const c = document.createElement("canvas").getContext("2d", { willReadFrequently: true }), light = document.body.classList.contains("light");
  c.fillStyle = getComputedStyle(document.body).backgroundColor; c.fillRect(0, 0, 1, 1); const back = [...c.getImageData(0, 0, 1, 1).data].slice(0, 3), now = light + back.join(); if (now === look) return; look = now; send("look", { light, back });
};
new MutationObserver(() => { match(); setTimeout(match, 800); }).observe(document.body, { attributes: true, attributeFilter: ["class", "data-look", "data-tone"] });
const ready = () => { match(); send("ready"); };
if (document.documentElement.classList.contains("ready")) ready(); else { const o = new MutationObserver(() => { if (document.documentElement.classList.contains("ready")) { o.disconnect(); ready(); } }); o.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] }); setTimeout(ready, 4000); }
