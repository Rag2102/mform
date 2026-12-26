/* Sleep, steps and heart rate: from a band through Google Health, from a file, or typed in. All of it lands in S.body, by date. */
import { DAYS, MONTHS, ymd, dayOf, addDays, esc, clock, gap, nice, uid, ago } from "./lib.js";
import { A, $, api, icon, head, sub, link, bars, line, save, toast, ext } from "./ui.js";

let state = null, busy = "", trouble = "";
const num = n => n.toLocaleString("en-IN"), wd = d => `${dayOf(d).getDate()} ${MONTHS[dayOf(d).getMonth()]}`;
export const embedded = /Electron|Claude\//.test(navigator.userAgent);

/* Puts days from the band or a file into the record. What you typed yourself for a day stays. */
export function mergeDays(days, by) {
  const S = A.S; let n = 0;
  for (const [k, d] of Object.entries(days)) {
    if (!/^\d{4}-\d\d-\d\d$/.test(k)) continue; const old = S.body[k] || {}, hand = old.hand || [], now = { ...old, band: by }; let any = false;
    for (const f of ["steps", "km", "kcal", "active", "rhr", "sleep"]) if (d[f] && !hand.includes(f)) { now[f] = d[f]; any = true; }
    if (any) { S.body[k] = now; n++; }
    for (const [f, list] of [["kg", S.weights], ["cm", S.waists]]) if (d[f]) { const w = list.find(x => x.date === k); if (!w) { list.push({ id: uid(), at: Date.now(), date: k, [f]: d[f], band: true }); n += any ? 0 : 1; any = true; } else if (w.band) w[f] = d[f]; }
  }
  return n;
}
export async function loadBand() { try { state = await api("/api/band"); } catch { state = null; } }
export async function syncBand(quiet) {
  if (busy) return; busy = "sync"; trouble = ""; if (!quiet) A.render();
  try { const last = state?.last, days = last ? Math.min(30, Math.ceil((Date.now() - last) / 864e5) + 3) : 60, r = await api("/api/band/sync", { method: "POST", body: JSON.stringify({ days }) }), n = mergeDays(r.days, "google"); await loadBand(); if (n) save(quiet); if (!quiet) toast(n ? `${n} ${n === 1 ? "day" : "days"} brought in from your band.` : "Connected, but Google Health has nothing for these days yet. Sync the band with your phone first."); }
  catch (e) { trouble = e.message; await loadBand(); } finally { busy = ""; A.render(); }
}
/* When the app opens, and once an hour while it stays open. */
export async function freshBand() { const was = JSON.stringify(state); await loadBand(); if (was !== JSON.stringify(state) && A.tab === "fitness" && !$("dialog[open]")) A.render(); if (state?.on && !state.again && Date.now() - (state.last || 0) > 36e5) await syncBand(true); }

export const BAND = {
  "band-sync": () => syncBand(), async "band-start"() { try { const { url } = await api("/api/band/start", { method: "POST", body: "{}" }); location.href = url; } catch (e) { trouble = e.message; A.render(); } },
  async "band-off"() { state = await api("/api/band/forget", { method: "POST", body: "{}" }).catch(() => state); trouble = ""; toast("Band disconnected. The days already here stay."); A.render(); }, "band-edit": () => { A.bandSetup = true; A.render(); }
};
export async function bandSetup(f) { const v = Object.fromEntries(new FormData(f)); try { state = await api("/api/band/setup", { method: "POST", body: JSON.stringify({ id: v.client, secret: v.secret }) }); trouble = ""; A.bandSetup = false; f.reset(); } catch (e) { trouble = e.message; } A.render(); }

/* ---------- files: Google Takeout, a Fitbit export or a simple table ---------- */
const local = (t, utc) => { const m = /^(\d\d)\/(\d\d)\/(\d\d) (\d\d):(\d\d)/.exec(t); if (m) return utc ? new Date(Date.UTC(2000 + +m[3], m[1] - 1, +m[2], +m[4], +m[5])) : new Date(2000 + +m[3], m[1] - 1, +m[2], +m[4], +m[5]); const d = new Date(t); return isNaN(d) ? null : d; };
const hm = s => String(s || "").slice(11, 16), LV = { wake: "w", awake: "w", restless: "w", light: "l", asleep: "l", deep: "d", rem: "r" };
function csvRows(t) { const sep = (t.split("\n")[0].match(/\t/) ? "\t" : (t.split("\n")[0].match(/;/g) || []).length > (t.split("\n")[0].match(/,/g) || []).length ? ";" : ","); return t.replace(/^\ufeff/, "").split(/\r?\n/).filter(l => l.trim()).map(l => { const out = []; let c = "", q = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (ch === '"') { if (q && l[i + 1] === '"') { c += '"'; i++; } else q = !q; } else if (ch === sep && !q) { out.push(c.trim()); c = ""; } else c += ch; } out.push(c.trim()); return out; }); }
const dateIn = v => { let m; if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(v))) return `${m[1]}-${m[2].padStart(2, 0)}-${m[3].padStart(2, 0)}`; if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/.exec(v))) return `${m[3].length === 2 ? "20" + m[3] : m[3]}-${m[2].padStart(2, 0)}-${m[1].padStart(2, 0)}`; return ""; };
export const asMins = v => { let m; v = String(v).trim().toLowerCase(); if ((m = /^(\d{1,2}):(\d\d)(?::\d\d)?$/.exec(v))) return +m[1] * 60 + +m[2]; if ((m = /^(\d+(?:\.\d+)?)\s*h(?:(?:ou)?rs?)?\s*(?:(\d+)\s*m(?:in(?:ute)?s?)?)?$/.exec(v))) return Math.round(+m[1] * 60 + +(m[2] || 0)); const n = parseFloat(v); return !n ? 0 : n <= 16 ? Math.round(n * 60) : Math.round(n); };
export function readFile(name, text) {
  const out = {}, put = (k, o) => { if (k) out[k] = { ...(out[k] || {}), ...o }; }, base = name.split("/").pop().toLowerCase();
  if (/\.json$/.test(base)) {
    let j; try { j = JSON.parse(text); } catch { return out; } if (!Array.isArray(j)) return out;
    if (/^steps/.test(base)) { const by = {}; for (const x of j) { const d = local(x.dateTime, true), v = +x.value; if (d && v > 0) by[ymd(d)] = (by[ymd(d)] || 0) + v; } for (const k in by) put(k, { steps: by[k] }); }
    else if (/^resting_heart_rate/.test(base)) for (const x of j) { const d = local(x.dateTime), v = +x.value?.value; if (d && v > 25) put(ymd(d), { rhr: Math.round(v) }); }
    else if (/^sleep/.test(base)) for (const x of j) { if (!x.dateOfSleep || !(+x.minutesAsleep > 0)) continue; const old = out[x.dateOfSleep]?.sleep; if (old && old.asleep >= +x.minutesAsleep) continue; const s = { from: hm(x.startTime), to: hm(x.endTime), asleep: Math.round(+x.minutesAsleep), awake: Math.round(+x.minutesAwake || 0) }, a = new Date(x.startTime);
      if (x.type === "stages" && x.levels?.data) { s.segs = x.levels.data.map(q => [Math.round((new Date(q.dateTime) - a) / 6e4), Math.round(q.seconds / 60), LV[q.level]]).filter(q => q[2] && q[1] > 0).slice(0, 200); for (const [k, c] of [["deep", "d"], ["light", "l"], ["rem", "r"]]) s[k] = Math.round(x.levels.summary?.[k]?.minutes ?? s.segs.filter(q => q[2] === c).reduce((n, q) => n + q[1], 0)); } put(x.dateOfSleep, { sleep: s }); }
    return out;
  }
  const rows = csvRows(text), h = (rows.shift() || []).map(x => x.toLowerCase()), at = re => h.findIndex(x => re.test(x)), stamp = at(/^timestamp$/), st = at(/\bsteps?\b|step ?count/), dt = at(/^(date|day|recorded date)|\bdate\b/);
  if (stamp >= 0 && st >= 0) { const by = {}; for (const r of rows) { const d = local(r[stamp]), v = +r[st]; if (d && v > 0) by[ymd(d)] = (by[ymd(d)] || 0) + v; } for (const k in by) put(k, { steps: Math.round(by[k]) }); return out; }
  if (dt < 0) return out; const cols = { sleep: at(/sleep|asleep/), kg: at(/weight/), cm: at(/waist/), rhr: at(/resting|rhr/), km: at(/distance|\bkm\b/), kcal: at(/calor|kcal/) }, n = v => +String(v || "").replace(/,/g, "") || 0;
  for (const r of rows) { const k = dateIn(r[dt] || ""), o = {}; if (!k) continue; if (st >= 0 && n(r[st]) > 0 && n(r[st]) < 2e5) o.steps = Math.round(n(r[st])); if (cols.sleep >= 0) { const v = r[cols.sleep], m = /\bmin/.test(h[cols.sleep]) ? Math.round(n(v)) : asMins(v || ""); if (m > 0 && m < 1440) o.sleep = { asleep: m }; } if (cols.kg >= 0 && n(r[cols.kg]) > 20) o.kg = n(r[cols.kg]); if (cols.cm >= 0 && n(r[cols.cm]) > 30) o.cm = n(r[cols.cm]); if (cols.rhr >= 0 && n(r[cols.rhr]) > 25) o.rhr = Math.round(n(r[cols.rhr])); if (cols.km >= 0 && n(r[cols.km]) > 0) o.km = Math.round(n(r[cols.km]) * 10) / 10; if (cols.kcal >= 0 && n(r[cols.kcal]) > 0) o.kcal = Math.round(n(r[cols.kcal])); if (Object.keys(o).length) put(k, o); }
  return out;
}
/* Reads the files it needs out of a zip without unpacking the rest, so a big Takeout file is fine. */
async function* unzip(file) {
  const tail = new DataView(await file.slice(Math.max(0, file.size - 66000)).arrayBuffer()); let e = tail.byteLength - 22; while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error("That zip couldn't be opened.");
  const size = tail.getUint32(e + 12, true), from = tail.getUint32(e + 16, true); if (from === 0xffffffff) throw new Error("That zip is too large. Unzip it and choose the files inside the Fitbit folder."); const dir = new DataView(await file.slice(from, from + size).arrayBuffer()), dec = new TextDecoder(); let p = 0, n = 0;
  while (p + 46 <= dir.byteLength && dir.getUint32(p, true) === 0x02014b50) {
    const how = dir.getUint16(p + 10, true), len = dir.getUint32(p + 20, true), big = dir.getUint32(p + 24, true), a = dir.getUint16(p + 28, true), b = dir.getUint16(p + 30, true), c = dir.getUint16(p + 32, true), at = dir.getUint32(p + 42, true), name = dec.decode(new Uint8Array(dir.buffer, dir.byteOffset + p + 46, a)); p += 46 + a + b + c;
    if (!/(^|\/)(sleep-|steps-|steps_|resting_heart_rate-)[^/]*\.(json|csv)$/i.test(name) || big > 6e7 || ++n > 2500) continue;
    const loc = new DataView(await file.slice(at, at + 30).arrayBuffer()), start = at + 30 + loc.getUint16(26, true) + loc.getUint16(28, true), raw = file.slice(start, start + len); if (how !== 0 && how !== 8) continue;
    yield [name, await new Response(how ? raw.stream().pipeThrough(new DecompressionStream("deflate-raw")) : raw).text()];
  }
}
export async function importFiles(files) {
  busy = "file"; trouble = ""; A.render(); const all = {}, add = d => { for (const k in d) all[k] = { ...(all[k] || {}), ...d[k], ...(all[k]?.steps && d[k].steps ? { steps: all[k].steps + d[k].steps } : {}) }; };
  try { for (const f of files) { if (/\.zip$/i.test(f.name)) { for await (const [n, t] of unzip(f)) add(readFile(n, t)); } else if (f.size < 6e7) add(readFile(f.name, await f.text())); } const n = mergeDays(all, "file"); busy = ""; if (n) { save(); toast(`${n} ${n === 1 ? "day" : "days"} added to your record.`, true); } else trouble = "No steps, sleep or heart rate found in that file. It should be a Google Takeout zip, a Fitbit export, or a table with a date column."; }
  catch (e) { trouble = e.message || "That file couldn't be read."; } finally { busy = ""; A.render(); }
}

/* ---------- what you see ---------- */
const STAGES = [["w", "Awake"], ["r", "REM"], ["l", "Light"], ["d", "Deep"]];
function hypno(s) {
  if (!s.segs?.length) return ""; const all = Math.max(...s.segs.map(q => q[0] + q[1])), h0 = +s.from.slice(0, 2) * 60 + +s.from.slice(3), marks = []; for (let t = Math.ceil(h0 / 60) * 60; t - h0 <= all; t += 60) marks.push([t - h0, clock(`${String(Math.floor(t / 60) % 24).padStart(2, 0)}:00`)]); const step = marks.length > 7 ? 2 : 1;
  return `<div class="hypno" role="img" aria-label="Sleep through the night: deep ${gap(s.deep || 0)}, light ${gap(s.light || 0)}, REM ${gap(s.rem || 0)}, awake ${gap(s.awake || 0)}">${STAGES.map(([c, n]) => `<div class="hy-row"><span>${n}</span><div>${s.segs.filter(q => q[2] === c).map(q => `<i class="s-${c}" style="left:${100 * q[0] / all}%;width:${100 * q[1] / all}%" data-tip="${n}, ${gap(q[1])}"></i>`).join("")}</div><b>${gap({ w: s.awake, r: s.rem, l: s.light, d: s.deep }[c] || 0)}</b></div>`).join("")}<div class="hy-row hours" aria-hidden="true"><span></span><div>${marks.filter((_, i) => i % step === 0).map(([m, t]) => `<small style="left:${100 * m / all}%">${t}</small>`).join("")}</div><b></b></div></div>`;
}
const nightly = (now, n) => Array.from({ length: n }, (_, i) => ymd(addDays(now, i - n + 1)));
function sleepCard(now) {
  const S = A.S, days = nightly(now, 14), with1 = days.filter(k => S.body[k]?.sleep?.asleep), last = with1[with1.length - 1], s = last && S.body[last].sleep, avg = with1.length && Math.round(with1.reduce((a, k) => a + S.body[k].sleep.asleep, 0) / with1.length), beds = with1.map(k => S.body[k].sleep.from).filter(Boolean).map(t => (+t.slice(0, 2) * 60 + +t.slice(3) + 720) % 1440), mid = beds.length > 3 && (Math.round(beds.reduce((a, b) => a + b, 0) / beds.length) + 720) % 1440, short = with1.filter(k => S.body[k].sleep.asleep < 420).length;
  return `<section class="panel k-course">${sub("Sleep", link("Add a night", "body", ymd(now)))}${s ? `<p class="figure huge">${gap(s.asleep)}<small>${last === ymd(now) ? "last night" : `on ${nice(last)}`}${s.from ? `, ${clock(s.from)} to ${clock(s.to)}` : ""}</small></p>${hypno(s)}${bars(days.map((k, i) => ({ v: S.body[k]?.sleep?.asleep || 0, name: nice(k), label: i % 2 ? "" : DAYS[dayOf(k).getDay()], on: k === last })), { title: "Sleep each night, last 14 nights", k: "course", fmt: v => gap(Math.round(v)), unit: "Asleep", first: "Night", scale: 60 })}<p>${avg ? `Your average is ${gap(avg)}${mid !== false ? `, going to bed around ${clock(`${String(Math.floor(mid / 60)).padStart(2, 0)}:${String(mid % 60).padStart(2, 0)}`)}` : ""}. ${avg < 420 ? "Adults need at least 7 hours, and short nights make losing belly fat harder." : short ? `${short} of the last ${with1.length} nights were under 7 hours.` : "Every night was 7 hours or more."}` : ""}</p>` : `<p class="dim">No nights here yet. Connect a band, bring in a file, or say "I slept 7 hours".</p>`}</section>`;
}
function moveCard(now) {
  const S = A.S, days = nightly(now, 14), st = days.map(k => S.body[k]?.steps || 0), hr = nightly(now, 60).filter(k => S.body[k]?.rhr), goal = +S.plan.steps || 8000, got = st.filter(Boolean), last = days.filter(k => S.body[k]?.steps).pop();
  return `<section class="panel k-workout">${sub("Steps", `${link("Change the aim", "fit-goal")}${link("Add", "body", ymd(now))}`)}${got.length ? `<p class="figure huge">${num(S.body[last].steps)}<small>${last === ymd(now) ? "today" : `on ${nice(last)}`}</small></p>${bars(days.map((k, i) => ({ v: st[i], name: nice(k), label: i % 2 ? "" : DAYS[dayOf(k).getDay()], on: k === last })), { title: "Steps each day, last 14 days", k: "workout", fmt: v => num(Math.round(v)), unit: "Steps", scale: 1000 })}<p>${st.filter(v => v >= goal).length} of ${got.length} days reached ${num(goal)}. The average is ${num(Math.round(got.reduce((a, b) => a + b, 0) / got.length))}.</p>` : `<p class="dim">Your phone counts steps too. Type today's number in, or let the band do it.</p>`}
    ${hr.length > 1 ? `<h3>Resting heart rate</h3>${line(hr.map(k => ({ t: +dayOf(k), v: S.body[k].rhr, name: wd(k) })), { title: "Resting heart rate, last 60 days", k: "test", fmt: v => Math.round(v) + "", unit: "Beats a minute" })}<p class="dim small">Beats a minute while you rest. It usually drifts down as you get fitter.</p>` : hr.length ? `<p>Resting heart rate: <b>${S.body[hr[0]].rhr}</b> beats a minute.</p>` : ""}</section>`;
}
const fileBox = `<label class="btn">${icon("file")}Bring in a file<input type="file" data-up="band" accept=".json,.csv,.zip,text/csv,application/json,application/zip" multiple class="sr"></label>`;
function connect() {
  const s = state || {}, err = trouble ? `<p class="err" role="alert">${esc(trouble)}</p>` : "";
  if (busy) return `<section class="panel wrist">${wrist(true)}<div class="main"><h2>${busy === "file" ? "Reading your file" : "Asking Google Health"}</h2><p class="dim">This can take up to a minute the first time.</p></div></section>`;
  if (s.on && !s.again) return `<section class="panel wrist">${wrist(true)}<div class="main"><h2>Your band is connected</h2><p class="dim">${s.last ? `Last brought in ${ago(s.last)}.` : "Press Sync to bring in the last 60 days."} New days come in by themselves while the app is open.${s.sees && !(s.sees.sleep && s.sees.moving && s.sees.heart) ? ` You didn't allow ${[!s.sees.moving && "steps", !s.sees.sleep && "sleep", !s.sees.heart && "heart rate"].filter(Boolean).join(" or ")}. Sign in again to add it.` : ""}</p>${err}<div class="acts"><button class="btn main" data-do="band-sync">${icon("sync")}Sync now</button>${s.sees && !(s.sees.sleep && s.sees.moving && s.sees.heart) ? `<button class="btn" data-do="band-start">Sign in again</button>` : ""}${link("Disconnect", "band-off")}</div></div></section>`;
  if (s.setup && !A.bandSetup) return `<section class="panel wrist">${wrist()}<div class="main"><h2>${s.again ? "Sign in to Google again" : "One step left: sign in"}</h2><p class="dim">${s.again ? "Google ends test connections after 7 days, so this comes round now and then. Your days here are safe." : "Google will ask which account and what this app may read. It can only read, never change anything. Tick every box."}</p>${embedded ? `<p>Google doesn't allow signing in inside this window. Open <b>http://localhost:4817</b> in Chrome or Safari and press the button there.</p>` : ""}${err}<div class="acts"><button class="btn main" data-do="band-start">Sign in with Google</button>${link("Change the client ID", "band-edit")}${link("Remove it", "band-off")}</div></div></section>`;
  return `<section class="panel wrist">${wrist()}<div class="main"><h2>Connect your band</h2><p>Works with the Google Fitbit Air, other Fitbits, Pixel Watch, and anything else that sends its data to the <b>Google Health</b> app on your phone. Sleep, steps, distance, active minutes, resting heart rate and weight come in by themselves.</p>${err}
    <details${s.setup || A.bandSetup ? " open" : ""}><summary>Set it up once, about 10 minutes</summary><ol class="how-to">
      <li>On your phone, open Google Health, sign in and check your band shows up there.</li>
      <li>Open <a href="https://console.cloud.google.com/projectcreate" ${ext}>Google Cloud</a> with the same Google account and create a project. Any name works, and it's free.</li>
      <li>In that project, open the <a href="https://console.cloud.google.com/apis/library/health.googleapis.com" ${ext}>Google Health API</a> page and press Enable.</li>
      <li>Open <a href="https://console.cloud.google.com/auth/overview" ${ext}>Google Auth Platform</a>. Choose External, and under Audience add your own Gmail as a test user.</li>
      <li>Under Data Access, press Add or remove scopes and tick the three Google Health ones that end in <code>activity_and_fitness.readonly</code>, <code>sleep.readonly</code> and <code>health_metrics_and_measurements.readonly</code>. Save.</li>
      <li>Under Clients, create one of type <b>Web application</b> and add this as an authorised redirect URI: <code>http://localhost:4817/band/done</code></li>
      <li>Copy the client ID and client secret into the two boxes here.</li></ol>
      <form class="keys-form" data-form="band"><label class="field"><span>Client ID</span><input type="text" name="client" autocomplete="off" spellcheck="false" placeholder="ends in .apps.googleusercontent.com"></label><label class="field"><span>Client secret</span><input type="password" name="secret" autocomplete="off"></label><button class="btn main">Save</button></form><p class="dim small">They stay on this computer in a private file, and aren't part of your backups.</p></details></div></section>`;
}
const wrist = on => `<svg class="band-pic${on ? " on" : ""}" viewBox="0 0 120 150" aria-hidden="true"><path d="M44 4h32l5 40H39z"/><path d="M39 106h42l-5 40H44z"/><rect x="33" y="38" width="54" height="74" rx="20"/><path class="pulse" d="M41 76h12l5-13 8 26 6-13h9"/></svg>`;
export function bandPanel(now) {
  return `${connect()}<section class="panel by-hand"><div class="main"><h3>No band, or don't want to set that up?</h3><p class="dim">Bring in a file from <a href="https://takeout.google.com" ${ext}>Google Takeout</a>, a Fitbit export, or any table with a date column and steps, sleep, weight or waist. Or type a day in.</p></div><div class="acts">${fileBox}<button class="btn" data-do="body" data-id="${ymd(now)}">${icon("edit")}Type it in</button></div></section><div class="split even">${sleepCard(now)}${moveCard(now)}</div>`;
}
/* One line about the band on the main Fitness page. */
export function bandLine(now) {
  const s = state || {}, b = A.S.body[ymd(now)] || {}, on = s.on && !s.again;
  if (on) return `<section class="panel wrist slim">${wrist(true)}<div class="main"><h3>Band connected</h3><p class="dim small">${s.last ? `Brought in ${ago(s.last)}` : "Not synced yet"}${b.rhr ? `. Resting heart rate ${b.rhr}` : ""}.</p>${trouble && s.again ? `<p class="err small">${esc(trouble)}</p>` : ""}</div><button class="icon" data-do="band-sync" aria-label="Sync now" data-tip="Sync now">${icon("sync")}</button></section>`;
  return `<section class="panel wrist slim">${wrist()}<div class="main"><h3>${s.again ? "Your band needs a new sign-in" : "Got a fitness band?"}</h3><p class="dim small">${s.again ? "Google ended the test connection." : "Sleep, steps and heart rate can fill themselves in."}</p></div>${link(s.again ? "Sign in" : "Connect", "fit-tab", "sleep")}</section>`;
}
