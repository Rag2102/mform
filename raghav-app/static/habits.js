/* Habits: a punch card for each one. Doing it punches a hole through that day, and what's behind shows through. */
import { WEEK, DAYS, LONG, MONTHS, MONTHS_LONG, ymd, ym, pad, dayOf, addDays, esc, clock, nice, habitDue, habitDone, habitStreak, habitRate, habitDay, learn, LINKS } from "./lib.js";
import { A, icon, head, sub, link, count, addForm } from "./ui.js";

const IDEAS = ["Read 20 pages", "Practise coding", "Batting practice", "Revise one subject", "No junk food", "Write one line about the day"];
/* Card colours, by their angle on the colour wheel. A new habit takes the next one that isn't used. */
export const PAPERS = [[70, "Marigold"], [148, "Leaf"], [12, "Rose"], [192, "Aqua"], [318, "Orchid"], [108, "Lime"], [40, "Tangerine"]];
export const paperOf = h => { const i = A.S.habits.findIndex(x => x.id === h.id); return PAPERS.some(p => p[0] === h.hue) ? h.hue : PAPERS[(i < 0 ? A.S.habits.length : i) % PAPERS.length][0]; };
const ink = h => `style="--pc:${paperOf(h)}"`;
const isAuto = (h, key, done) => done && !(h.log || []).includes(key);
const fresh = (id, day) => Date.now() - (A.punched?.[id + day] || 0) < 700;
const when = h => (h.days.length === 7 ? "Every day" : h.days.length === 5 && !h.days.includes(0) && !h.days.includes(6) ? "Weekdays" : WEEK.filter(d => h.days.includes(d)).map(d => DAYS[d]).join(", ")) + (h.time ? ` at ${clock(h.time)}` : "");

/* Today's habits as ticket stubs. Used here, on the home screen and beside the menu. */
export function habitTicks(now) {
  const S = A.S, key = ymd(now), due = S.habits.filter(h => habitDue(h, key));
  if (!S.habits.length) return `<p class="dim">Small things you want to do every day. Press one when it's done and it's punched on its card.</p>`;
  return due.length ? `<div class="tkts">${due.map(h => { const done = habitDone(S, h, key), s = habitStreak(S, h, now).now; return `<button class="tkt${fresh(h.id, key) && done ? " new" : ""}" ${ink(h)} data-do="habit-tick" data-id="${esc(h.id)}" aria-pressed="${done}"${isAuto(h, key, done) ? ' data-auto="1"' : ""}><span class="paper-in"><b>${esc(h.name)}</b><small>${s > 1 ? `${s} in a row` : done ? "Done" : h.time ? clock(h.time) : "Not yet"}</small></span></button>`; }).join("")}</div>` : `<p class="dim">No habits due today.</p>`;
}
export function noticed(now, max = 9) {
  const l = learn(A.S, now).slice(0, max); if (!l.length) return "";
  return `<ul class="rows noticed">${l.map(x => `<li><span class="badge">${icon("idea")}</span><div class="main"><span class="name">${esc(x.text)}</span><div class="dim small">From ${esc(x.from)}</div></div><div class="acts">${x.act ? `<button class="btn small" data-do="learn-act" data-id="${esc(x.id)}">${esc(x.act.label)}</button>` : ""}<button class="icon" data-do="learn-no" data-id="${esc(x.id)}" aria-label="Hide this">${icon("x")}</button></div></li>`).join("")}</ul>`;
}

/* One card for one month. The paper is a drawing with real holes in it, so the wallpaper shows through. */
const TOP = 104, CELL = 38;
function card(h, days, now, big) {
  const S = A.S, key = ymd(now), lead = (dayOf(days[0]).getDay() + 6) % 7, rows = Math.ceil((lead + days.length) / 7), s = habitStreak(S, h, now), r = habitRate(S, h, days[0], days[days.length - 1] < key ? days[days.length - 1] : key), spot = i => { const n = lead + i; return `cx:calc(14px + (100% - 28px) * ${((n % 7) + .5) / 7});cy:${TOP + 20 + Math.floor(n / 7) * CELL + CELL / 2}px`; };
  const state = days.map(d => ({ d, on: habitDone(S, h, d), due: habitDue(h, d) })), id = `hole-${h.id.replace(/\W/g, "")}${big ? "-b" : ""}`, due = habitDue(h, key), done = habitDone(S, h, key);
  return `<article class="punch" ${ink(h)}><svg class="paper-sheet" width="100%" height="100%" aria-hidden="true"><mask id="${id}"><rect width="100%" height="100%" rx="22" fill="#fff"/><circle style="cx:50%;cy:0px" r="15" fill="#000"/>${state.map((x, i) => x.on ? `<circle class="hole${fresh(h.id, x.d) ? " new" : ""}" style="${spot(i)}" r="13.5" fill="#000"/>` : "").join("")}</mask><rect width="100%" height="100%" mask="url(#${id})"/></svg>
    <div class="punch-top"><${big ? "div" : `button data-do="habit-open" data-id="${esc(h.id)}"`} class="punch-name"><b>${esc(h.name)}</b><small>${esc(when(h))}</small></${big ? "div" : "button"}><p class="punch-run"><b>${s.now}</b><small>in a row</small></p></div>
    <div class="punch-week" aria-hidden="true">${WEEK.map(d => `<span>${DAYS[d][0]}</span>`).join("")}</div>
    <div class="punch-days" role="group" aria-label="${esc(h.name)}, day by day">${"<span></span>".repeat(lead)}${state.map(x => { const n = +x.d.slice(8), auto = isAuto(h, x.d, x.on); return !x.due && !x.on ? `<span class="skip-day"></span>` : x.d > key ? `<span class="later">${n}</span>` : `<button class="${x.d === key ? "now" : ""}" data-do="habit-tick" data-id="${esc(h.id)}" data-day="${x.d}" aria-pressed="${x.on}"${auto ? ' data-auto="1"' : ""} aria-label="${nice(x.d)}">${x.on ? "" : n}</button>`; }).join("")}</div>
    <div class="punch-foot"><span>${r.due ? `${r.done} of ${r.due} this month` : "Starts later this month"}</span>${big ? "" : due && days.includes(key) ? (done ? `<span class="done-word">${icon("check")}Punched today</span>` : `<button class="punch-now" data-do="habit-tick" data-id="${esc(h.id)}" data-day="${key}">Punch today</button>`) : `<button class="punch-more" data-do="habit-open" data-id="${esc(h.id)}">Look back</button>`}</div></article>`;
}

/* How many were done each day. Press a day to see, and fix, just that day. */
function month(days, now) {
  const key = ymd(now), list = days.filter(d => d <= key).map(d => ({ d, ...habitDay(A.S, d) })), top = Math.max(1, ...list.map(x => x.due));
  return `<div class="chart k-habit"><div class="plot short"><div class="grid" aria-hidden="true"><span>${top}</span>${top > 1 ? `<span>${Math.round(top / 2 * 10) / 10}</span>` : "<span></span>"}</div><div class="bars">${days.map(d => { const x = list.find(l => l.d === d); if (!x?.due) return `<span class="dcol"></span>`; const t = `${nice(d)}: ${x.done} of ${x.due}`; return `<button class="dcol${d === key ? " on" : ""}" data-do="habit-day" data-id="${d}" aria-pressed="${A.habitPick === d}" aria-label="${t}" data-tip="${t}"><i class="of" style="height:${100 * x.due / top}%"><i style="height:${100 * x.done / x.due}%"></i></i></button>`; }).join("")}</div></div>
    <div class="ticks" aria-hidden="true">${days.map((d, i) => `<span>${i % 5 === 0 ? i + 1 : ""}</span>`).join("")}</div></div>`;
}
function oneDay(d) {
  const S = A.S, l = S.habits.filter(h => habitDue(h, d));
  return `<div class="picked"><div class="head"><h3>${nice(d)}</h3>${link("Close", "habit-day", d)}</div><div class="tkts">${l.map(h => { const on = habitDone(S, h, d); return `<button class="tkt" ${ink(h)} data-do="habit-tick" data-id="${esc(h.id)}" data-day="${d}" aria-pressed="${on}"${isAuto(h, d, on) ? ' data-auto="1"' : ""}><span class="paper-in"><b>${esc(h.name)}</b><small>${on ? "Done" : "Missed"}</small></span></button>`; }).join("")}</div></div>`;
}

const monthDays = m => { const a = dayOf(m + "-01"); return Array.from({ length: new Date(a.getFullYear(), a.getMonth() + 1, 0).getDate() }, (_, i) => ymd(addDays(a, i))); };
const nav = (m, now) => { const a = dayOf(m + "-01"); return `<button class="round" data-do="habit-month" data-id="-1" aria-label="Previous month">${icon("left")}</button><span class="month-name">${MONTHS_LONG[a.getMonth()]} ${a.getFullYear()}</span><button class="round" data-do="habit-month" data-id="1" aria-label="Next month" ${m >= ym(now) ? "disabled" : ""}>${icon("right")}</button>`; };

export function habitsView(now) {
  const S = A.S, m = A.habitMonth || ym(now), days = monthDays(m), key = ymd(now), one = S.habits.find(h => h.id === A.item); if (one) return inside(one, days, m, now);
  const t = habitDay(S, key), notes = noticed(now), ideas = IDEAS.filter(i => !S.habits.some(h => h.name === i)), pick = A.habitPick?.slice(0, 7) === m ? A.habitPick : "", week = Array.from({ length: 7 }, (_, i) => habitDay(S, ymd(addDays(now, i - 6)))), full = week.filter(x => x.due && x.done === x.due).length, add = addForm("habit", "Read 20 pages every day 9pm", "New habit", "Add habit");
  return head("Habits", S.habits.length ? nav(m, now) : "") + `<div class="punch-desk"><div><p class="figure huge">${t.due ? t.done : 0}<small>of ${count(t.due, "habit")} punched today</small></p>${S.habits.length ? `<p class="small">${t.due && t.done === t.due ? "Everything done. " : ""}${full ? `${count(full, "full day")} in the last seven.` : "Finish all of them once and it counts as a full day."}</p>` : ""}</div>${S.habits.length ? habitTicks(now) : ""}</div>
    ${add}
    ${S.habits.length ? `<div class="punches">${S.habits.map(h => card(h, days, now)).join("")}</div>` : `<section class="panel first-card"><h2>Pick your first card</h2><p class="dim">Each habit gets its own card, one hole for every day you do it. Some punch themselves from what you log elsewhere in the app.</p></section>`}
    ${ideas.length ? `<section>${sub(S.habits.length ? "More to try" : "Ideas to start with")}<div class="filters">${ideas.map(i => `<button class="chip" data-do="habit-idea" data-id="${esc(i)}">${icon("plus")}${esc(i)}</button>`).join("")}${[["Work out", "workout", "punches itself when you log one"], ["Hit my steps", "steps", "from your band or what you type in"], ["Sleep 7 hours", "sleep", "from your band or what you type in"]].filter(([n, k]) => !S.habits.some(h => h.link === k)).map(([n, k, w]) => `<button class="chip" data-do="habit-idea" data-id="${n}" data-link="${k}">${icon("plus")}${n}, ${w}</button>`).join("")}</div></section>` : ""}
    <div class="split">${S.habits.length ? `<section class="panel">${sub("Day by day")}${month(days, now)}${pick ? oneDay(pick) : `<p class="dim small">Press a day to see it, or to fill in something you forgot.</p>`}</section>` : ""}
    <section class="panel">${sub("What I've noticed")}${notes || `<p class="dim">Keep logging workouts, lessons, tasks and spending. After about two weeks, patterns show up here, like the days you usually work out, with a button to turn each one into a habit. It's all worked out on this computer.</p>`}</section></div>`;
}

/* Inside one card: the whole year, which weekdays go well, and the time you usually do it. */
function inside(h, days, m, now) {
  const S = A.S, key = ymd(now), s = habitStreak(S, h, now), from = h.since || key, all = habitRate(S, h, from, key), wk = WEEK.map(d => { let due = 0, done = 0; for (let x = dayOf(from < ymd(addDays(now, -365)) ? ymd(addDays(now, -365)) : from); ymd(x) <= key; x = addDays(x, 1)) if (x.getDay() === d && habitDue(h, ymd(x))) { due++; if (habitDone(S, h, ymd(x))) done++; } return { d, due, done, v: due ? done / due : 0 }; });
  const first = dayOf(from), span12 = Math.min(12, Math.max(3, (now.getFullYear() - first.getFullYear()) * 12 + now.getMonth() - first.getMonth() + 1)), year = Array.from({ length: span12 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - span12 + 1 + i, 1)), ts = Object.values(h.times || {}).slice(-30).sort((a, b) => a - b), mid = ts.length >= 3 ? ts[Math.floor(ts.length / 2)] : null, i = S.habits.indexOf(h), more = S.habits.length > 1;
  return head(esc(h.name), `<button class="btn" data-do="habit-back">${icon("left")}All habits</button>${nav(m, now)}<button class="btn" data-do="habit" data-id="${esc(h.id)}">${icon("edit")}Edit</button>`) + `<div class="inside-card" ${ink(h)}>${card(h, days, now, true)}
    <div class="stack"><section class="panel facts"><dl><div><dt>In a row now</dt><dd>${s.now}</dd></div><div><dt>Best run</dt><dd>${s.best}</dd></div><div><dt>Done in all</dt><dd>${all.done}</dd></div><div><dt>Kept to it</dt><dd>${all.due ? Math.round(100 * all.done / all.due) + "%" : "0%"}</dd></div></dl>
      <p class="dim small">${esc(when(h))}, since ${nice(from)}.${LINKS[h.link] ? ` Punches itself when you ${LINKS[h.link][0].toLowerCase().replace("my ", "your ")}.` : ""}${mid !== null ? ` You usually do it around ${clock(`${pad(Math.floor(mid / 60))}:${pad(mid % 60)}`)}.` : ""}</p></section>
      <section class="panel">${sub("Which days go well")}<ul class="by-day">${wk.map(x => `<li><span>${DAYS[x.d]}</span><div class="meter"><i style="width:${100 * x.v}%"></i></div><b>${x.due ? `${x.done} of ${x.due}` : "Off"}</b></li>`).join("")}</ul></section></div></div>
    <section class="panel" ${ink(h)}>${sub("Month by month")}<div class="year-card">${year.map(a => { const l = monthDays(ym(a)), lead = (a.getDay() + 6) % 7, r = habitRate(S, h, l[0], l[l.length - 1] < key ? l[l.length - 1] : key); return `<button data-do="habit-to" data-id="${ym(a)}" aria-pressed="${ym(a) === m}"><b>${MONTHS[a.getMonth()]}</b><span class="mini-days">${"<i class='gap'></i>".repeat(lead)}${l.map(d => `<i class="${d > key || !habitDue(h, d) ? "off" : habitDone(S, h, d) ? "on" : ""}"></i>`).join("")}</span><small>${r.due ? `${r.done} of ${r.due}` : "Not yet"}</small></button>`; }).join("")}</div></section>
    ${more ? `<div class="acts center"><button class="btn" data-do="habit-open" data-id="${esc(S.habits[(i + S.habits.length - 1) % S.habits.length].id)}">${icon("left")}${esc(S.habits[(i + S.habits.length - 1) % S.habits.length].name)}</button><button class="btn" data-do="habit-open" data-id="${esc(S.habits[(i + 1) % S.habits.length].id)}">${esc(S.habits[(i + 1) % S.habits.length].name)}${icon("right")}</button></div>` : ""}`;
}
