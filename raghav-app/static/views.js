/* One function per screen. Each returns HTML from the saved data and changes nothing. */
import { DAYS, LONG, MONTHS, MONTHS_LONG, WEEK, ymd, dayOf, addDays, esc, safeUrl, clock, gap, daysTo, when, nice, span, lastDay, matchEnd, matchList, dayPlan, fitWeek, weeksBack, weekStreak, bests, activityLog } from "./lib.js";
import { A, $, icon, go, ext, dateBox, empty, head, sub, link, meter, bars, line, avatarSrc, myFace, count, tick, edit, addForm, title, photo, chips, hit, search } from "./ui.js";
import { todayView, weekDots } from "./today.js";
import { attendPanel } from "./attend.js";
import { bucketView } from "./bucket.js";
import { moneyView } from "./money.js";
import { cricketView, matchScore } from "./cricket.js";
import { habitsView } from "./habits.js";
import { travelView } from "./travel.js";
import { hacksView } from "./hacks.js";
import { lookCards } from "./looks.js";
import { fitnessView } from "./fitness.js";
import { WALLPAPERS } from "./wallpapers.js";

export const NAV = [["today", "Today"], ["calendar", "Calendar"], ["tasks", "Tasks"], ["habits", "Habits"], null, ["college", "College"], ["fitness", "Fitness"], ["money", "Money"], null, ["cricket", "Cricket"], ["sports", "Sports"], ["hackathons", "Hackathons"], null, ["travel", "Travel"], ["bucket", "Bucket list"], ["activity", "Activity"]];
const inWhen = (s, now) => { const n = daysTo(s, now); return n < 0 ? "on now" : when(n).toLowerCase(); };
const mine = (...types) => A.S.mine.filter(x => types.includes(x.type || "event") && lastDay({ ...x, end: x.end || x.start || x.deadline }) >= ymd(new Date())).sort((a, b) => (a.start || a.deadline).localeCompare(b.start || b.deadline));

function matchRow(m, now) {
  const end = matchEnd(m), multi = end > m.start.slice(0, 10), n = daysTo(m.start, now);
  return `<li class="k-match">${dateBox(m.start, n <= 0)}<div class="main">${m.event ? `<button class="name" data-do="match" data-id="${esc(m.event)}">${esc(m.title)}</button>` : title(m.title, m.url)}
    <div class="dim small">${esc([m.sport === "cricket" ? (m.detail || "").split(",")[0].replace(/ \((D\/)?N\)/, "") : m.detail, m.venue].filter(Boolean).join(", "))}</div>
    <div class="small">${multi ? span(m.start, end) : nice(m.start)}${m.weekend ? "" : `, ${clock(m.start.slice(11, 16))}`}, ${inWhen(m.start, now)}</div>${matchScore(m)}</div>
    ${m.weekend ? "" : `<button class="icon" data-do="ics" data-id="${esc(m.id)}" aria-label="Add ${esc(m.title)} to Calendar" data-tip="Add to Calendar">${icon("calendar")}</button>`}</li>`;
}
const often = x => x.repeat || ["workout", "course"].includes(x.kind) ? 1 : 0; /* one-off things come first in a calendar square */
const KIND = { test: "test", match: "game", hackathon: "event", event: "event" };
function ownRow(x, now) {
  const at = x.start || x.deadline;
  return `<li class="k-${KIND[x.type] || "event"}">${dateBox(at, daysTo(at, now) < 4)}<div class="main">${title(x.title, x.url)}
    <div class="dim small">${esc([x.start && nice(x.start) + (x.start.length > 10 ? " at " + clock(x.start.slice(11, 16)) : ""), x.end && x.end !== x.start.slice(0, 10) && "until " + nice(x.end), x.deadline && "register by " + nice(x.deadline), x.venue].filter(Boolean).join(", "))}</div>${x.note ? `<div class="small">${esc(x.note)}</div>` : ""}<div class="small">${x.start ? `${daysTo(x.start, now) < 0 ? "On now" : when(daysTo(x.start, now))}` : ""}</div></div>
    ${x.start ? `<button class="icon" data-do="ics" data-id="${esc(x.id)}" aria-label="Add ${esc(x.title)} to Calendar" data-tip="Add to Calendar">${icon("calendar")}</button>` : ""}${edit("own", x.id, x.title)}</li>`;
}
const age = () => {
  const src = { sports: ["cricket", "f1", "football"], hackathons: ["devfolio", "unstop"] }[A.tab] || [], f = A.feed;
  if (!f.updated) return `<span class="dim small">Getting the first listings. This takes about a minute.</span>`;
  const m = Math.round((Date.now() - new Date(f.updated)) / 6e4), bad = src.filter(k => f.sources[k] && !f.sources[k].ok);
  return `<span class="dim small">${bad.length ? `Couldn't reach ${bad.join(", ")}. ` : ""}Updated ${m < 1 ? "just now" : gap(m) + " ago"}</span>${link("Refresh", "refresh")}`;
};

export const VIEWS = {
  today: todayView,
  bucket: bucketView,
  money: moneyView,
  calendar(now) {
    const [y, mo] = A.month || [now.getFullYear(), now.getMonth()], lead = (new Date(y, mo, 1).getDay() + 6) % 7, size = new Date(y, mo + 1, 0).getDate(), cells = [];
    for (let i = 0; i < Math.ceil((lead + size) / 7) * 7; i++) {
      const d = new Date(y, mo, 1 - lead + i), k = ymd(d), plan = dayPlan(A.S, A.feed, d, now), cls = plan.filter(x => x.kind === "class").length, rest = plan.filter(x => x.kind !== "class" && x.kind !== "habit").sort((a, b) => often(a) - often(b)), j = A.S.days[k] || {}, pic = photo((j.photos || [])[0]);
      cells.push(`<button class="cell${d.getMonth() !== mo ? " out" : ""}${k === ymd(now) ? " is-today" : ""}${pic ? " pic" : ""}" data-do="day" data-id="${k}"${pic ? ` style="background-image:linear-gradient(rgb(0 0 0 / .35), rgb(0 0 0 / .72)), url('${pic}')"` : ""}><span class="sr">${LONG[d.getDay()]} </span><span class="num">${d.getDate()}</span><span class="sr"> ${MONTHS_LONG[d.getMonth()]}, ${plan.length} planned. </span>${rest.slice(0, 3).map(x => `<span class="ev k-${x.kind}${x.done ? " done" : ""}">${esc(x.name)}</span>`).join("")}${rest.length > 3 ? `<span class="more">${rest.length - 3} more</span>` : ""}${cls ? `<span class="more">${count(cls, "class", "classes")}</span>` : ""}${j.note ? `<span class="more note">${esc(j.note)}</span>` : ""}</button>`);
    }
    return head(`${MONTHS_LONG[mo]} ${y}`, `<button class="round" data-do="month" data-id="-1" aria-label="Previous month">${icon("left")}</button><button class="btn" data-do="month" data-id="0">This month</button><button class="round" data-do="month" data-id="1" aria-label="Next month">${icon("right")}</button>`)
      + `<section class="panel tight"><div class="month dows" aria-hidden="true">${WEEK.map(d => `<div>${DAYS[d]}</div>`).join("")}</div><div class="month">${cells.join("")}</div></section>
      <p class="legend small">${[["match", "Match"], ["test", "Test"], ["event", "Event or hackathon"], ["deadline", "Register by"], ["workout", "Workout"], ["trip", "Trip"], ["task", "Task"]].map(([k, v]) => `<span class="k-${k}">${icon(k)}${v}</span>`).join("")}</p><p class="dim small">Open a date to see everything on it, write a line about the day or add photos.</p>`;
  },

  tasks(now) {
    const key = ymd(now), all = A.S.tasks, rep = all.filter(t => (t.repeat || []).length), one = all.filter(t => !(t.repeat || []).length), openT = one.filter(t => !t.done).sort((a, b) => (a.due || "9").localeCompare(b.due || "9") || (a.time || "99").localeCompare(b.time || "99")), done = one.filter(t => t.done).sort((a, b) => (b.doneOn || "").localeCompare(a.doneOn || ""));
    const row = t => `<li class="k-task${t.done ? " done" : ""}">${tick("task", t.id, t.done, t.text)}<div class="main"><span class="name">${esc(t.text)}</span>${t.due || t.doneOn ? `<div class="dim small">${t.done ? `Done ${nice(t.doneOn || key)}` : `${nice(t.due)}${t.time ? ", " + clock(t.time) : ""}, ${when(daysTo(t.due, now)).toLowerCase()}`}</div>` : ""}</div>${edit("task", t.id, t.text)}</li>`;
    const group = (name, list) => list.length ? `<h2 class="minor">${name}</h2><ul class="rows">${list.map(row).join("")}</ul>` : "";
    return head("Tasks") + `<section class="panel">${addForm("task", "Submit DBMS assignment fri 5pm, or: revise every mon wed 7pm", "New task", "Add task")}
        ${group("Late", openT.filter(t => t.due && t.due < key))}${group("Today", openT.filter(t => t.due === key))}${group("Coming up", openT.filter(t => t.due > key))}${group("Any time", openT.filter(t => !t.due))}
        ${openT.length ? "" : `<p class="dim">${all.length ? "Nothing left to do." : "Type a task above. Add a day and time, and it lands on that date with a reminder."}</p>`}</section>
      <section class="panel">${sub("Every day or every week", link("Add one", "task"))}${rep.length ? `<ul class="rows">${rep.map(t => { const on = t.repeat.includes(now.getDay()), run = Array.from({ length: 7 }, (_, i) => addDays(now, i - 6)); return `<li class="k-task">${on ? tick("task", t.id, (t.log || []).includes(key), t.text) : `<span class="tick off" aria-hidden="true"></span>`}<div class="main"><span class="name">${esc(t.text)}</span><div class="dim small">${t.repeat.length === 7 ? "Every day" : WEEK.filter(d => t.repeat.includes(d)).map(d => DAYS[d]).join(", ")}${t.time ? " at " + clock(t.time) : ""}</div></div><div class="run" role="img" aria-label="Done on ${run.filter(d => (t.log || []).includes(ymd(d))).length} of the last 7 days">${run.map(d => `<i class="${(t.log || []).includes(ymd(d)) ? "on" : t.repeat.includes(d.getDay()) ? "" : "no"}"></i>`).join("")}</div>${edit("task", t.id, t.text)}</li>`; }).join("")}</ul>` : `<p class="dim">Things you repeat, like revising or watering plants. Type "every day" or "every mon wed" in a task.</p>`}</section>
      ${done.length ? `<section class="panel">${sub("Done", link(A.showDone ? "Hide" : `Show ${done.length}`, "done-list"))}${A.showDone ? `<ul class="rows">${done.slice(0, 60).map(row).join("")}</ul>` : ""}</section>` : ""}`;
  },

  college(now) {
    const S = A.S, seven = S.classes.some(c => c.day === 0), tests = mine("test"), t = now.getDay();
    return head("College", `<button class="btn" data-do="class">Add a class</button><button class="btn main" data-do="paste">Paste timetable</button>`)
      + attendPanel(now) + `<section class="panel">${sub("Timetable", S.classes.length ? link("Export to Calendar", "ics-week") : "")}
      ${S.classes.length ? `<div class="week${seven ? " seven" : ""}">${WEEK.filter(d => d || seven).map(d => `<div class="day${d === t ? " is-today" : ""}"><h3>${LONG[d]}</h3>${S.classes.filter(c => c.day === d).sort((a, b) => a.start.localeCompare(b.start)).map(c => `<div class="slot"><button data-do="class" data-id="${esc(c.id)}"><b>${esc(c.name)}</b><span>${clock(c.start)} to ${clock(c.end)}${c.room ? `<br>${esc(c.room)}` : ""}</span></button>${go(c.link, "Join class", "link")}</div>`).join("") || `<p class="dim small">Free</p>`}</div>`).join("")}</div>` : empty(`Paste your timetable, one class per line. Every class then shows on Today with its link and a reminder ${S.settings.remind} minutes before.`, "Paste timetable", "paste")}</section>
      <div class="split even"><section class="panel">${sub("Tests and exams", link("Add a test", "own", undefined, 'data-type="test"'))}${tests.length ? `<ul class="rows">${tests.map(x => ownRow(x, now)).join("")}</ul>` : `<p class="dim">Say "I have a class test tomorrow", or add one here.</p>`}</section>
      <section class="panel">${sub("Online courses", link("Add a course", "course"))}
      ${S.courses.length ? `<ul class="rows">${S.courses.map(c => `<li class="k-course"><div class="main"><span class="name">${esc(c.name)}</span><div class="dim small">${esc([c.platform, (c.days || []).length ? WEEK.filter(d => c.days.includes(d)).map(d => DAYS[d]).join(", ") + (c.time ? " at " + clock(c.time) : "") : "", c.next && "Next: " + c.next].filter(Boolean).join(". "))}</div>${c.total ? `${meter(c.at || 0, c.total)}<div class="small">${c.at || 0} of ${c.total} lessons</div>` : ""}
        <div class="acts">${go(c.link, "Open course", "btn small main")}${!c.total || (c.at || 0) < c.total ? `<button class="btn small" data-do="lesson" data-id="${esc(c.id)}">Finished a lesson</button>` : ""}</div></div>${edit("course", c.id, c.name)}</li>`).join("")}</ul>` : empty("Add a course with its link and the days you study. It shows on Today with a button that opens it.", "Add a course", "course")}</section></div>`;
  },

  fitness: fitnessView,

  sports(now) {
    const S = A.S, own = mine("match"), list = [...matchList(S, A.feed, now).map(m => ({ at: m.start, h: matchRow(m, now) })), ...own.map(x => ({ at: x.start, h: ownRow(x, now) }))].sort((a, b) => a.at.localeCompare(b.at));
    return head("Sports", `${age()}<button class="btn" data-do="own" data-type="match">Add a match</button>`) + `<div class="filters">${[["cricket", "Cricket"], ["f1", "Formula 1"], ["football", "Premier League"]].map(([k, v]) => `<button class="chip" data-do="sport" data-id="${k}" aria-pressed="${S.settings.sports.includes(k)}">${v}</button>`).join("")}${S.settings.sports.includes("cricket") ? `<button class="chip" data-do="india" aria-pressed="${S.settings.indiaOnly}">India matches only</button>` : ""}</div>
      <section class="panel">${list.length ? `<ul class="rows">${list.map(x => x.h).join("")}</ul>` : `<p class="dim">No matches to show. Choose a sport above.</p>`}</section><p class="dim small">Times are in IST. Cricket covers the next 75 days, football this month and next.</p>`;
  },

  hackathons: now => hacksView(now, age()),

  travel: travelView,
  cricket: cricketView,
  habits: habitsView,

  activity(now) {
    const all = activityLog(A.S), f = A.filter.log, list = all.filter(x => f === "all" || x.group === f), by = {}, from = addDays(now, -((now.getDay() + 6) % 7) - 25 * 7), cells = [];
    for (const w of A.S.workouts) by[w.date] = (by[w.date] || 0) + (w.mins || 20);
    for (let i = 0; i < 26 * 7; i++) { const d = addDays(from, i), k = ymd(d), v = by[k] || 0; cells.push(k > ymd(now) ? `<i class="later"></i>` : `<i class="l${v === 0 ? 0 : v < 30 ? 1 : v < 60 ? 2 : v < 90 ? 3 : 4}" data-tip="${nice(k)}: ${v ? gap(v) : "rest day"}"></i>`); }
    let day = "";
    const moved = Object.keys(by).filter(k => k >= ymd(from)).length;
    return head("Activity") + `<section class="panel k-workout">${sub("Days you moved", `<span class="dim small">${count(moved, "day")} in 26 weeks</span>`)}<div class="heat" role="img" aria-label="You worked out on ${count(moved, "day")} in the last 26 weeks">${cells.join("")}</div><p class="dim small">Each column is a week, Monday at the top. Brighter means a longer workout.</p></section>
      <div class="filters">${chips([["all", "Everything"], ["fitness", "Moves"], ["money", "Money"], ["study", "Study"], ["habits", "Habits"], ["tasks", "Tasks"], ["hacks", "Hackathons"], ["travel", "Travel"]], f, "lf")}</div>
      <section class="panel">${list.length ? `<ul class="rows">${list.slice(0, A.more).map(x => { const h = x.date !== day ? `<li class="daybreak">${nice(x.date)} ${x.date.slice(0, 4)}, ${when(daysTo(x.date, now)).toLowerCase()}</li>` : ""; day = x.date; return `${h}<li class="k-${{ fitness: "workout", money: "money", study: "course", tasks: "task", habits: "habit", travel: "trip", hacks: "event" }[x.group]}"><span class="badge">${icon(x.icon)}</span>${x.open ? `<button class="clickrow" data-do="${x.open}" data-id="${esc(x.id)}">` : `<div class="main">`}<span class="name">${esc(x.text)}</span>${x.meta ? `<span class="dim small under">${esc(x.meta)}</span>` : ""}${x.open ? "</button>" : "</div>"}</li>`; }).join("")}</ul>${list.length > A.more ? link("Show more", "more") : ""}` : `<p class="dim">Everything you do lands here: workouts, spending, finished tasks, lessons and trips.</p>`}</section>`;
  },

  me() {
    const S = A.S, a = S.avatar, o = a.opt, st = S.settings, t = A.avatarTab, all = [...WALLPAPERS.map(w => ({ id: w.id, src: w.src.replace("/1920px-", "/330px-"), title: w.title })), ...S.walls.filter(photo).map(p => ({ id: "p:" + p, src: photo(p), title: "Your photo" }))];
    const face = (k, v, name) => `<button class="face" data-do="av" data-k="${k}" data-id="${v}" aria-pressed="${o[k] === v}" aria-label="${name}"><img src="${avatarSrc({ ...o, [k]: v })}" alt=""></button>`;
    const sw = (k, v, name) => `<button class="swatch" data-do="av" data-k="${k}" data-id="${v}" aria-pressed="${o[k] === v}" aria-label="${name}" style="background:#${v}"></button>`;
    const parts = {
      hair: () => `<div class="faces">${[["shortWaved", "Wavy, short"], ["shortFlat", "Flat, short"], ["shortRound", "Round, short"], ["shortCurly", "Curly, short"], ["theCaesar", "Caesar cut"], ["theCaesarAndSidePart", "Side part"], ["sides", "Sides only"], ["shaggy", "Shaggy"], ["frizzle", "Frizzy"], ["curly", "Curly, long"], ["fro", "Afro"], ["bun", "Bun"], ["longButNotTooLong", "Medium"], ["straight01", "Straight, long"], ["bob", "Bob"], ["turban", "Turban"], ["hijab", "Hijab"], ["hat", "Hat"], ["winterHat04", "Winter hat"], ["", "No hair"]].map(x => face("top", ...x)).join("")}</div><div class="swatches">${[["2c1b18", "Black"], ["4a312c", "Dark brown"], ["724133", "Brown"], ["a55728", "Auburn"], ["b58143", "Light brown"], ["d6b370", "Blonde"], ["c93305", "Red"], ["ecdcbf", "Platinum"], ["e8e1e1", "Silver"]].map(x => sw("hair", ...x)).join("")}</div>`,
      beard: () => `<div class="faces">${[["", "No beard"], ["beardLight", "Light beard"], ["beardMedium", "Medium beard"], ["beardMajestic", "Full beard"], ["moustacheFancy", "Curled moustache"], ["moustacheMagnum", "Moustache"]].map(x => face("beard", ...x)).join("")}</div>`,
      glasses: () => `<div class="faces">${[["", "No glasses"], ["prescription01", "Rounded frames"], ["prescription02", "Square frames"], ["round", "Round"], ["wayfarers", "Wayfarers"], ["sunglasses", "Sunglasses"]].map(x => face("glasses", ...x)).join("")}</div>`,
      clothes: () => `<div class="faces">${[["hoodie", "Hoodie"], ["shirtCrewNeck", "T-shirt"], ["shirtVNeck", "V-neck"], ["collarAndSweater", "Sweater"], ["blazerAndShirt", "Blazer"], ["graphicShirt", "Printed T-shirt"]].map(x => face("shirt", ...x)).join("")}</div><div class="swatches">${[["1558a8", "India blue"], ["ff7a1a", "Saffron"], ["138a4a", "Green"], ["c22b4e", "Red"], ["6d4bd1", "Purple"], ["f2c53d", "Yellow"], ["262e33", "Charcoal"], ["e6e6e6", "White"]].map(x => sw("cloth", ...x)).join("")}</div>`,
      face: () => `<div class="faces">${[["default", "Eyes open"], ["happy", "Happy eyes"], ["wink", "Wink"], ["squint", "Squint"]].map(x => face("eyes", ...x)).join("")}${[["smile", "Smile"], ["default", "Small smile"], ["twinkle", "Grin"], ["serious", "Serious"], ["tongue", "Tongue out"]].map(x => face("mouth", ...x)).join("")}</div><div class="swatches">${[["ffdbb4", "Skin 1"], ["edb98a", "Skin 2"], ["d08b5b", "Skin 3"], ["ae5d29", "Skin 4"], ["614335", "Skin 5"]].map(x => sw("skin", ...x)).join("")}</div>`
    };
    const n = "Notification" in window ? Notification.permission : "none";
    return head("Me") + `<section class="panel maker"><div class="portrait"><img src="${myFace()}" alt="Your avatar"><div class="acts"><label class="btn small">${icon("camera")}Use a photo<input type="file" data-up="avatar" accept="image/*" class="sr"></label>${a.mode === "photo" ? link("Use the drawn one", "av-drawn") : ""}</div></div>
        <div class="main"><label class="field"><span>Your name</span><input type="text" data-set="name" value="${esc(S.name)}" maxlength="40"></label><div class="filters" role="group" aria-label="Avatar parts">${chips([["hair", "Hair"], ["face", "Face and skin"], ["beard", "Beard"], ["glasses", "Glasses"], ["clothes", "Clothes"]], t, "av-tab")}</div>${(parts[t] || parts.hair)()}</div></section>
      <section class="panel">${sub("Colours")}${lookCards()}<p class="dim small">Cricket stays green and Travel stays light in every one. The same colours are at the top right of Today, or say "change the colours to lagoon".</p></section>
      <section class="panel">${sub("Wallpaper", `<button class="btn small" data-do="wall">Change now</button>`)}<label class="field inline"><span>Each time you open the app</span><select data-set="wall">${[["mix", "A new one, cricket and travel"], ["cricket", "A new cricket one"], ["travel", "A new travel one"], ["mine", "One of my own photos"], ["fixed", "Always the one I pick below"]].map(([k, v]) => `<option value="${k}" ${st.wall === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
        <div class="thumbs">${all.map(w => `<button data-do="pickwall" data-id="${esc(w.id)}" aria-pressed="${st.wall === "fixed" && st.photo === w.id}" aria-label="${esc(w.title)}" data-tip="${esc(w.title)}"><img src="${esc(w.src)}" alt="" loading="lazy"></button>`).join("")}</div><div class="acts"><label class="btn small">${icon("image")}Add my photos<input type="file" data-up="walls" accept="image/*" multiple class="sr"></label>${st.wall === "fixed" && st.photo.startsWith("p:") ? link("Delete the selected photo", "del-wall") : ""}</div></section>
      <div class="split even"><section class="panel">${sub("Reminders and voice")}<label class="field inline"><span>Remind me before classes and timed things</span><select data-set="remind">${[5, 10, 15, 30, 60].map(x => `<option value="${x}" ${st.remind === x ? "selected" : ""}>${x} minutes before</option>`).join("")}</select></label>
        <p class="small dim">${n === "granted" ? "Notifications are on. They arrive while the app is open in your browser." : n === "denied" ? "Notifications are blocked. Allow them for this page in your browser's site settings." : "Notifications are off."} ${n === "default" ? link("Turn them on", "notify") : ""} To be reminded when it's closed, use Export to Calendar on College.</p>
        <label class="check"><input type="checkbox" class="tick" data-set="ask" ${st.ask ? "checked" : ""}>Ask for my tasks when I first open the app each day</label><label class="check"><input type="checkbox" class="tick" data-set="music" ${st.music ? "checked" : ""}>Play soft music in Travel</label><label class="check"><input type="checkbox" class="tick" data-set="pics" ${st.pics ? "checked" : ""}>Find a photo on the web for each bucket list item</label><label class="check"><input type="checkbox" class="tick" data-set="speak" ${st.speak ? "checked" : ""}>Reply out loud when I speak</label><p class="small dim">In Chrome, speech may be turned into text by Google unless on-device speech is available. What you type stays on this computer, apart from the words of a bucket list item, which are sent to Wikimedia to find its photo.</p>${Object.keys(S.hidden).length ? link("Show hidden listings again", "unhide") : ""}</section>
      <section class="panel">${sub("Your data")}<p class="small dim">Everything is saved on this computer, in the app's data folder, with a copy kept for each of the last 14 days you used it. If you connect a fitness band, this app reads its days from Google Health and keeps them here too. The sign-in keys stay in a private file and are left out of backups.</p><div class="acts"><a class="btn small" href="/api/backup" download>${icon("download")}Download a backup</a><label class="btn small">${icon("upload")}Restore a backup<input type="file" data-up="restore" accept=".zip,application/zip" class="sr"></label></div>
        <p class="small dim">Avatars: DiceBear, based on Avataaars by Pablo Stanley. Icons: Lucide. <a class="link" href="/vendor/LICENSE.txt" target="_blank">Licences</a>. Wallpapers: Wikimedia Commons, credited on the page.</p></section></div>`;
  }
};
