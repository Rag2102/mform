/* Today, made of widgets. Each one draws itself at the size you pick; the order and sizes are saved with your data. */
import { DAYS, LONG, MONTHS_LONG, WEEK, ymd, ym, pad, dayOf, addDays, mins, esc, clock, gap, daysTo, when, nice, span, matchList, tripPhase, dayPlan, upNext, rupees, monthMoney, fitWeek, hackSort } from "./lib.js";
import { A, icon, go, dateBox, link, meter, count, tick, title, photo, addForm } from "./ui.js";
import { habitTicks, noticed } from "./habits.js";
import { cover, stampFace, tilt } from "./travel.js";
import { shirt } from "./kit.js";
import { matchScore } from "./cricket.js";
import { pan, finding, IDEAS } from "./bucket.js";
import { envelopes } from "./money.js";
import { designBar } from "./looks.js";
import { attendWidget, markPair } from "./attend.js";

const daily = (list, key) => list.length ? list[Math.floor(dayOf(key) / 864e5) % list.length] : null;
const bare = (text, label, act, id) => `<div class="bare"><p>${text}</p>${label ? `<button class="btn small" data-do="${act}"${id ? ` data-id="${esc(id)}"` : ""}>${label}</button>` : ""}</div>`;
const KIND = { test: "test", match: "game" };

/* What opens when you press something in your plan. */
const OPENS = { class: "class", course: "course", task: "task", habit: "habit", trip: "trip-open", workout: "workout" };
function row(x, t) {
  const over = x.t && !x.tick && !["match", "deadline"].includes(x.kind) && mins(x.end || x.t) < t, on = x.t && x.end && mins(x.t) <= t && mins(x.end) > t, own = !x.hack && A.S.mine.some(m => m.id === x.id);
  const act = x.hack ? ["hack", x.id] : x.m?.event ? ["match", x.m.event] : OPENS[x.kind] ? [OPENS[x.kind], x.id] : own ? ["own", x.id] : null, name = `<span class="name">${esc(x.name)}</span>${x.meta || on ? `<small>${esc([on && `On now, until ${clock(x.end)}`, x.meta].filter(Boolean).join(". "))}</small>` : ""}${x.m ? matchScore(x.m) : ""}`;
  return `<li class="k-${x.kind}${x.done ? " done" : ""}${over ? " past" : ""}${on ? " now" : ""}"><span class="badge">${icon(x.repeat ? "repeat" : x.kind)}</span>
    ${act ? `<button class="main" data-do="${act[0]}" data-id="${esc(act[1])}"${x.kind === "workout" ? ` data-routine="${esc(x.id)}"` : ""}>${name}</button>` : `<div class="main">${name}</div>`}
    ${x.t ? `<span class="at">${clock(x.t)}</span>` : ""}${x.m || (over && x.kind === "class") ? "" : go(x.link, (x.go || "Open").split(" ")[0])}${x.kind === "class" && mins(x.t) <= t ? markPair({ id: x.id, name: x.name, start: x.t }, ymd(new Date())) : ""}${x.tick ? tick(x.kind, x.id, x.done, x.name) : ""}</li>`;
}
export function weekDots(now) {
  const w = fitWeek(A.S, now), t = ymd(now);
  return `<div class="dots" role="group" aria-label="${count(w.count, "workout")} this week">${w.days.map((d, i) => `<button class="${d.n ? "on" : ""}${d.date === t ? " today" : ""}" data-do="workout" data-date="${d.date}" ${d.date > t ? "disabled" : ""} aria-label="${LONG[WEEK[i]]}: ${d.n ? count(d.n, "workout") : "none yet"}. Log one"><i>${d.n ? icon("check") : ""}</i><span>${DAYS[WEEK[i]][0]}</span></button>`).join("")}</div>`;
}

/* The next few timed things over the coming week. */
export function coming(now, n) {
  const out = []; for (let i = 0; i < 8 && out.length < n; i++) { const d = addDays(now, i), key = ymd(d); for (const x of dayPlan(A.S, A.feed, d, now)) if (x.t && !x.done && x.kind !== "habit" && (!x.m || x.m.start.slice(0, 10) === key) && (i || mins(x.t) > now.getHours() * 60 + now.getMinutes())) out.push({ ...x, key }); }
  return out.slice(0, n);
}
/* name, sizes it can take (s, m, l), first size, where its title leads, and how to draw it */
export const WIDGETS = {
  now: { name: "Next up", sizes: "ml", first: "m", tab: "calendar", draw(now, z) {
    const nx = upNext(A.S, A.feed, now), h = now.getHours(), line = nx ? (nx.now ? `On now until ${clock(nx.end)}` : daysTo(ymd(nx.d), now) === 0 ? `In ${gap(nx.until)}` : `${daysTo(ymd(nx.d), now) === 1 ? "Tomorrow" : LONG[nx.d.getDay()]} at ${clock(nx.t)}`) : "";
    const t = h * 60 + now.getMinutes(), on = dayPlan(A.S, A.feed, now, now).filter(x => x.t && (!x.m || x.m.start.slice(0, 10) === ymd(now))), a = Math.min(360, t, ...on.map(x => mins(x.t))), at = m => Math.min(100, Math.max(0, 100 * (m - a) / (1440 - a)));
    const later = z === "l" ? coming(now, 5).filter(x => !nx || x.id !== nx.id || x.key !== ymd(nx.d)).slice(0, 4) : [];
    return ["", `<div class="upnext">${nx ? `<div><b>${line}</b><span>${esc(nx.name)}</span>${nx.meta ? `<small>${esc(nx.meta)}</small>` : ""}</div>${nx.m?.event ? `<button class="btn main" data-do="match" data-id="${esc(nx.m.event)}">Match centre</button>` : go(nx.link, nx.go, "btn main")}` : `<div><b>Free</b><span>Nothing timed this week</span></div><button class="btn" data-do="ask">Plan my day</button>`}</div>
      ${later.length ? `<ul class="w-list">${later.map(x => `<li class="k-${x.kind}"><span class="badge">${icon(x.kind)}</span><div class="main"><span class="name">${esc(x.name)}</span></div><span class="at">${x.key === ymd(now) ? "" : when(daysTo(x.key, now)).replace("In ", "") + ", "}${clock(x.t)}</span></li>`).join("")}</ul>` : ""}
      <div class="dayline" role="img" aria-label="${on.length ? `Today: ${esc(on.map(x => `${x.name} at ${clock(x.t)}`).join(", "))}` : "Nothing timed today"}"><div class="track"><i class="gone" style="width:${at(t)}%"></i>${on.map(x => `<i class="k-${x.kind}${x.done ? " done" : ""}" style="left:${at(mins(x.t))}%;width:${Math.max(1.6, x.end ? at(mins(x.end)) - at(mins(x.t)) : 0)}%" data-tip="${esc(x.name)}, ${clock(x.t)}"></i>`).join("")}<b style="left:${at(t)}%"></b></div><p>${[360, 720, 1080].filter(m => m >= a).map(m => `<span style="left:${at(m)}%">${{ 360: "6 am", 720: "Noon", 1080: "6 pm" }[m]}</span>`).join("")}<span class="last">Midnight</span></p></div>`]; } },
  plan: { name: "Today's schedule", sizes: "ml", first: "l", tab: "calendar", head: "Today", draw(now, z) {
    const plan = dayPlan(A.S, A.feed, now, now).filter(x => x.kind !== "habit"), t = now.getHours() * 60 + now.getMinutes(), ticks = plan.filter(x => x.tick), done = ticks.filter(x => x.done).length;
    return [ticks.length ? `<span class="dim small">${done} of ${ticks.length} done</span>${link("Plan my day", "ask")}` : link("Plan my day", "ask"),
      plan.length ? `${ticks.length && z === "l" ? meter(done, ticks.length) : ""}<ul class="w-list">${plan.map(x => row(x, t)).join("")}</ul>` : bare("Classes, tasks, workouts and matches line up here.", "Paste my timetable", "paste")]; } },
  tasks: { name: "Tasks", sizes: "ml", first: "m", tab: "tasks", draw(now, z) {
    const key = ymd(now), list = A.S.tasks.filter(t => !t.done && !(t.repeat || []).length).sort((a, b) => (a.due || "9").localeCompare(b.due || "9") || (a.time || "99").localeCompare(b.time || "99"));
    return [list.length ? `<span class="dim small">${list.length} to do</span>` : "", `${addForm("task", "Submit assignment fri 5pm", "New task", icon("plus") + '<span class="sr">Add task</span>')}${list.length ? `<ul class="w-list">${list.slice(0, z === "l" ? 30 : 12).map(t => `<li class="k-task">${tick("task", t.id, false, t.text)}<button class="main" data-do="task" data-id="${esc(t.id)}"><span class="name">${esc(t.text)}</span></button>${t.due ? `<span class="at${t.due < key ? " late" : ""}">${t.due === key ? (t.time ? clock(t.time) : "Today") : when(daysTo(t.due, now))}</span>` : ""}</li>`).join("")}</ul>` : `<p class="dim small">Nothing to do. Add a day and time and you'll get a reminder.</p>`}`]; } },
  habits: { name: "Habits", sizes: "ml", first: "m", tab: "habits", draw(now, z) { return [link("Add a habit", "habit"), habitTicks(now) + (z === "l" ? noticed(now, 2) : "")]; } },
  match: { name: "Next match", sizes: "sml", first: "m", tab: "cricket", cls: "ground", draw(now, z) {
    const live = Object.values(A.live).find(m => m.state === "in" && (m.india || m.teams.some(t => A.S.settings.teams.includes(t.name)))), m = live || matchList(A.S, A.feed, now).find(m => m.event || m.sport !== "cricket"), mine = A.S.mine.filter(x => x.type === "match" && x.start && x.start.slice(0, 10) >= ymd(now)).sort((a, b) => a.start.localeCompare(b.start))[0];
    if (mine && (!m || (!live && mine.start < m.start))) return ["", `<button class="tie-in" data-do="own" data-id="${esc(mine.id)}"><b>${esc(mine.title)}</b><small>${nice(mine.start)}${mine.start.length > 10 ? `, ${clock(mine.start.slice(11, 16))}` : ""}</small></button>`];
    if (!m) return ["", bare("No match coming up in the sports you follow.", "Open Cricket", "cricket-back")];
    const n = daysTo(m.start, now), until = Math.round((new Date(m.start) - now) / 6e4), t = m.teams || [];
    return [live ? `<span class="live">Live</span>` : "", `<button class="tie-in" ${m.event ? `data-do="match" data-id="${esc(m.event)}"` : `data-tab="sports"`}>${t.length > 1 ? `<span class="pair-up">${shirt(t[0])}${z === "s" ? "" : `<span class="vs"><b>${live ? esc(t.map(x => x.score).filter(Boolean).map(s => s.split(" (")[0]).join("  ")) || "Live" : until > 0 && until < 1440 ? gap(until) : n > 0 ? when(n).replace("In ", "") : "Today"}</b><small>${live ? "" : until > 0 && until < 1440 ? "to go" : n > 1 ? "to go" : clock(m.start.slice(11, 16))}</small></span>`}${shirt(t[1])}</span>` : ""}<span class="who">${esc(m.title)}<small>${live ? esc(live.summary || "") : `${n > 1 ? nice(m.start) : when(n)}${m.weekend ? "" : `, ${clock(m.start.slice(11, 16))}`}`}</small></span></button>`]; } },
  money: { name: "Money", sizes: "sm", first: "s", tab: "money", draw(now, z) {
    const m = monthMoney(A.S, ym(now), now), b = A.S.budget.total;
    return [z === "m" ? link("Add", "spend") : `<button class="icon" data-do="spend" aria-label="Add spending">${icon("plus")}</button>`, `<p class="figure">${rupees(b ? Math.abs(m.left) : m.spent)}<small>${b ? (m.left >= 0 ? "left" : "over") : "spent"}</small></p>${envelopes(m, z === "m")}`]; } },
  fitness: { name: "Fitness", sizes: "sm", first: "s", tab: "fitness", cls: "k-workout", draw(now) { const w = fitWeek(A.S, now); return [`<button class="icon" data-do="workout" aria-label="Log a workout">${icon("plus")}</button>`, `<p class="figure">${w.count}<small>of ${A.S.fitGoal} this week</small></p>${weekDots(now)}`]; } },
  bucket: { name: "Bucket list", sizes: "sml", first: "l", tab: "bucket", cls: "pictured", draw(now, z) {
    const left = A.S.bucket.filter(b => !b.done), b = left.find(b => finding(b.id) || Date.now() - (A.fresh[b.id] || 0) < 6e4) || daily(left, ymd(now)), young = b ? Date.now() - (A.fresh[b.id] || 0) : 9e9, src = b && photo(b.pic?.f);
    return [left.length ? `<span class="small">${left.length} to go</span>` : "", b ? `<button class="wish-open${finding(b.id) ? " finding" : ""}" data-do="wish" data-id="${esc(b.id)}">${src ? `<span class="develop${young < 2600 ? " fresh" : ""}"${young < 2600 ? ` style="animation-delay:-${young}ms"` : ""}><img src="${src}" alt="" ${pan(b.id)}></span>` : `<span class="blankpic" aria-hidden="true">${icon("bucket")}</span>`}<span class="wish-name">${esc(b.text)}</span></button>` : `<div class="bare tempt"><p>${z === "l" ? "What do you want to do one day? Pick one and watch its photo appear, or write your own." : "Pick something for the list."}</p><div class="filters">${IDEAS.filter(i => !A.S.bucket.some(b => b.text === i)).slice(z === "l" ? 1 : 2, z === "l" ? 5 : 3).map(i => `<button class="chip" data-do="idea" data-id="${esc(i)}">${icon("plus")}${esc(i)}</button>`).join("")}${z === "s" ? "" : `<button class="chip" data-do="bucket-go">Write my own</button>`}</div></div>`]; } },
  dates: { name: "Dates coming up", sizes: "sml", first: "m", tab: "hackathons", draw(now, z) {
    const S = A.S, soon = [...Object.values(S.saved), ...S.mine.filter(x => x.type !== "match"), ...hackSort(S).flatMap(x => [{ id: x.id, hack: 1, title: x.name, start: x.start, deadline: x.deadline, place: x.place || "Hackathon" }, x.finals && { id: x.id, hack: 1, title: x.name, start: x.finals, place: `Final${x.finalsAt ? `, ${x.finalsAt}` : ""}` }]).filter(Boolean)].flatMap(x => [x.deadline && { ...x, at: x.deadline, what: "Registration closes" }, x.start && { ...x, at: x.start, what: x.venue || x.place || (x.type === "test" ? "Test" : "Starts") }]).filter(x => x && daysTo(x.at, now) >= 0).sort((a, b) => a.at.localeCompare(b.at));
    const hacks = soon.length ? [] : A.feed.hackathons.filter(x => x.ncr && x.deadline && daysTo(x.deadline, now) >= 0 && !S.hidden[x.id]).sort((a, b) => a.deadline.localeCompare(b.deadline)).slice(0, z === "l" ? 6 : 3).map(x => ({ ...x, at: x.deadline, what: "Hackathon in Delhi NCR closes" }));
    const list = [...soon, ...hacks];
    return [z === "s" ? `<button class="icon" data-do="own" aria-label="Add a date">${icon("plus")}</button>` : link("Add a date", "own"), list.length ? `<ul class="w-list">${list.slice(0, 12).map(x => `<li class="k-${KIND[x.type] || "event"}">${dateBox(x.at, daysTo(x.at, now) < 4)}<div class="main">${x.hack || S.mine.some(m => m.id === x.id) ? `<button class="name" data-do="${x.hack ? "hack" : "own"}" data-id="${esc(x.id)}">${esc(x.title)}</button>` : title(x.title, x.url)}<small>${esc(x.what)}, ${when(daysTo(x.at, now)).toLowerCase()}</small></div></li>`).join("")}</ul>` : bare("Tests and starred hackathons show here with their deadlines.", z === "s" ? "" : "Find a hackathon", "hack-go")]; } },
  week: { name: "This week", sizes: "ml", first: "m", tab: "calendar", draw(now, z) {
    return ["", `<div class="week-strip">${Array.from({ length: 7 }, (_, i) => { const d = addDays(now, i), k = ymd(d), p = dayPlan(A.S, A.feed, d, now).filter(x => x.kind !== "habit"); return `<button data-do="day" data-id="${k}" class="${i ? "" : "is-today"}"><small>${i ? DAYS[d.getDay()] : "Today"}</small><b>${d.getDate()}</b><span class="sr">, ${p.length} planned</span><span class="pips" aria-hidden="true">${p.slice(0, z === "l" ? 5 : 4).map(x => z === "l" ? `<i class="k-${x.kind}">${esc(x.name)}</i>` : `<i class="k-${x.kind}"></i>`).join("")}</span></button>`; }).join("")}</div>`]; } },
  college: { name: "College", sizes: "sm", first: "s", tab: "college", cls: "k-class", draw(now, z) {
    const S = A.S; if (!S.classes.length) return ["", bare(z === "s" ? "No timetable yet." : "Paste your timetable once and every class shows up on its day.", "Paste it", "paste")];
    for (let i = 0; i < 8; i++) { const d = addDays(now, i), c = S.classes.filter(c => c.day === d.getDay() && !S.skips[ymd(d) + c.id] && (i || mins(c.end) > now.getHours() * 60 + now.getMinutes())).sort((a, b) => a.start.localeCompare(b.start)); if (c.length) return ["", `<button class="next-class" data-do="class" data-id="${esc(c[0].id)}"><small>${i === 0 && mins(c[0].start) <= now.getHours() * 60 + now.getMinutes() ? `On now, until ${clock(c[0].end)}` : `${i === 0 ? "Next class" : i === 1 ? "Tomorrow" : LONG[d.getDay()]}, ${clock(c[0].start)}`}</small><b>${esc(c[0].name)}</b><small>${esc(c[0].room)}</small></button>${z === "m" && c.length > 1 ? `<p class="dim small">Then ${esc(c.slice(1).map(x => `${x.name} at ${clock(x.start)}`).join(", "))}</p>` : ""}${i === 0 || z === "m" ? go(c[0].link, "Join class") : ""}`]; }
    return ["", bare("No classes this week.")]; } },
  attend: { name: "Attendance", sizes: "sml", first: "m", tab: "college", cls: "k-class", draw: attendWidget },
  trip: { name: "Travel", sizes: "sm", first: "s", tab: "travel", cls: "journey", draw(now, z) {
    const S = A.S, next = S.trips.filter(x => ["now", "next"].includes(tripPhase(x, now))).sort((a, b) => a.start.localeCompare(b.start))[0], n = next && daysTo(next.start, now);
    if (next) return ["", `<button class="boarding" data-do="trip-open" data-id="${esc(next.id)}"><b>${esc(next.place)}</b><small>${n > 0 ? `${count(n, "day")} to go` : "You're there now"}</small>${z === "m" ? `<small>${span(next.start, next.end)}</small>` : ""}</button>`];
    const past = daily(S.trips.filter(x => tripPhase(x, now) === "past"), ymd(now)); if (past) return ["", `<button class="stamp mini" style="--tilt:${tilt(past.id)}deg" data-do="trip-open" data-id="${esc(past.id)}" >${stampFace(past, cover(past))}</button>`];
    return ["", bare("Where to next?", "Plan a trip", "trip")]; } },
  memory: { name: "Favourite photo", sizes: "sml", first: "m", tab: "travel", cls: "pictured", draw(now) {
    const favs = A.S.trips.flatMap(x => (x.photos || []).filter(p => p.fav && photo(p.f)).map(p => ({ ...p, t: x }))), m = daily(favs, ymd(now)), last = A.S.trips.find(x => tripPhase(x, now) === "past");
    return ["", m ? `<button class="wish-open" data-do="light" data-id="${esc(m.t.id)}/${esc(m.f)}"><img src="${photo(m.f)}" alt="" ${pan(m.f)}><span class="wish-name">${esc(m.t.place)}${m.t.start ? `<small>${MONTHS_LONG[dayOf(m.t.start).getMonth()]} ${m.t.start.slice(0, 4)}</small>` : ""}</span></button>` : last ? bare(`Add photos from ${esc(last.place)} and heart your favourites. They take turns here.`, "Add photos", "trip-open", last.id) : bare("Heart a travel photo and it shows up here.", "Add a place I've been", "trip-past")]; } }
};
const FIRST = ["now", "match", "plan", "attend", "habits", "tasks", "bucket", "fitness", "money", "dates", "week", "trip", "college", "memory"];
export const SIZES = { s: "Small", m: "Wide", l: "Large" };
/* The saved arrangement, or the first one. Unknown and repeated names are dropped, so old data still opens. */
export function board(S) {
  const seen = new Set(), ok = (S.widgets || []).filter(w => WIDGETS[w.k] && !seen.has(w.k) && seen.add(w.k)).map(w => ({ k: w.k, z: WIDGETS[w.k].sizes.includes(w.z) ? w.z : WIDGETS[w.k].first }));
  return ok.length ? ok : FIRST.map(k => ({ k, z: WIDGETS[k].first }));
}
function frame(w, now, i, n) {
  const d = WIDGETS[w.k], out = d.draw(now, w.z), [right, body] = Array.isArray(out) ? out : [null, out], name = d.head || d.name;
  return `<section class="widget z-${w.z} w-${w.k} ${d.cls || ""}" data-w="${w.k}" aria-label="${d.name}">
    <div class="w-in"${A.arrange ? " inert" : ""}>${right === null ? body : `<div class="w-head"><h2><button data-tab="${d.tab}">${name}</button></h2>${right}</div><div class="w-body">${body}</div>`}</div>
    ${A.arrange ? `<div class="w-edit"><span class="grip" data-grip>${icon("grip")}</span><b>${d.name}</b><div class="w-tools"><button class="round" data-do="w-move" data-id="${w.k}" data-i="-1" aria-label="Move ${d.name} earlier" ${i ? "" : "disabled"}>${icon("earlier")}</button><button class="round" data-do="w-move" data-id="${w.k}" data-i="1" aria-label="Move ${d.name} later" ${i < n - 1 ? "" : "disabled"}>${icon("later")}</button>${d.sizes.length > 1 ? `<button class="btn small" data-do="w-size" data-id="${w.k}" aria-label="${d.name}: ${SIZES[w.z]}. Change size">${icon("size")}${SIZES[w.z]}</button>` : ""}<button class="round" data-do="w-hide" data-id="${w.k}" aria-label="Remove ${d.name}" ${n > 1 ? "" : "disabled"}>${icon("x")}</button></div></div>` : ""}</section>`;
}
export function todayView(now) {
  const S = A.S, h = now.getHours(), list = board(S), off = Object.keys(WIDGETS).filter(k => !list.some(w => w.k === k));
  return `<header class="page hello${A.arrange ? " arrange-on" : ""}"><p class="clock"><span id="clock">${h % 12 || 12}:${pad(now.getMinutes())}</span><small>${h < 12 ? "am" : "pm"}</small></p><div class="greet"><h1>Good ${h < 12 ? "morning" : h < 17 ? "afternoon" : "evening"}, ${esc(S.name)}</h1><p class="date-line">${LONG[now.getDay()]} ${now.getDate()} ${MONTHS_LONG[now.getMonth()]}</p></div>${A.arrange ? `<div class="acts">${link("Put back the first layout", "w-reset")}<button class="btn main" data-do="arrange">Done</button></div>` : designBar()}</header>
    ${A.arrange ? `<div class="tray"><p>Drag widgets to move them. Use the buttons to change their size or remove them.</p>${off.length ? `<div class="filters">${off.map(k => `<button class="chip" data-do="w-show" data-id="${k}">${icon("plus")}${WIDGETS[k].name}</button>`).join("")}</div>` : ""}</div>`
      : `<form class="command glass" data-form="command"><input type="text" name="text" placeholder="Tell me anything: chai 20, worked out 40 min, class test tomorrow" aria-label="Tell the app anything" maxlength="300" autocomplete="off"><button type="button" class="round" data-do="talk" aria-label="Speak">${icon("mic")}</button><button class="round main" aria-label="Add">${icon("send")}</button></form>`}
    <div class="board${A.arrange ? " arranging" : ""}">${list.map((w, i) => frame(w, now, i, list.length)).join("")}</div>`;
}
