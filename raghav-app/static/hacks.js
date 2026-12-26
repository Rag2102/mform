/* Hackathons: what's open to join, and a pass for every one you took part in, finals included. */
import { ymd, esc, safeUrl, clock, gap, daysTo, when, nice, span, RESULTS, hackCount, hackSort } from "./lib.js";
import { A, icon, dateBox, head, link, title, chips, hit, search, ext } from "./ui.js";

const WORD = { going: "Signed up", part: "Took part", final: "Finalist", won: "Winner" };
const last = x => (x.end || x.start || "").slice(0, 10);
const lines = l => l.filter(([, v]) => v).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("");

function pass(x, now) {
  const over = last(x) && last(x) < ymd(now), ask = x.result === "going" && (over || !x.start), f = x.finals && daysTo(x.finals, now), left = x.start ? daysTo(x.start, now) : null;
  return `<li class="pass p-${x.result}"><span class="strap" aria-hidden="true"></span><button class="pass-main" data-do="hack" data-id="${esc(x.id)}"><b>${esc(x.name)}</b><small>${esc([x.start && span(x.start.slice(0, 10), x.end || x.start.slice(0, 10)), x.place].filter(Boolean).join(", ") || "Add the date and place")}</small></button>
    <dl>${lines([["Team", x.team], ["Built", x.project], ["Final", x.finals && [nice(x.finals) + (x.finals.length > 10 ? `, ${clock(x.finals.slice(11, 16))}` : ""), x.finalsAt].filter(Boolean).join(", ")], ["Note", x.note]])}</dl>
    ${ask ? `<div class="how"><span>How did it go?</span>${RESULTS.slice(1).map(([k]) => `<button data-do="hack-set" data-id="${esc(x.id)}" data-k="${k}">${WORD[k]}</button>`).join("")}</div>` : ""}
    <p class="result">${icon(x.result === "won" ? "trophy" : x.result === "final" ? "medal" : x.result === "part" ? "check" : "calendar")}<span>${esc(x.result === "won" && x.prize ? x.prize : WORD[x.result] || WORD.part)}${x.result !== "won" && x.finals && f >= 0 ? `<small>Final ${when(f).toLowerCase()}</small>` : x.result === "going" && left !== null && !over ? `<small>${left > 0 ? `Starts ${when(left).toLowerCase()}` : "On now"}</small>` : x.result === "final" && x.prize ? `<small>${esc(x.prize)}</small>` : ""}</span>${x.link && safeUrl(x.link) ? `<a href="${safeUrl(x.link)}" ${ext} aria-label="Open the page for ${esc(x.name)}">${icon("link")}</a>` : ""}</p></li>`;
}

function record(now) {
  const S = A.S, c = hackCount(S), all = hackSort(S), key = ymd(now), next = all.filter(x => x.finals && x.finals.slice(0, 10) >= key && x.result !== "won").sort((a, b) => a.finals.localeCompare(b.finals))[0];
  if (!all.length) return `<section class="blank-pass"><span class="pass p-going" aria-hidden="true"><span class="strap"></span><i></i><i></i><i></i></span><div><h2>Your first pass goes here</h2><p>Add a hackathon you've already done, or press "I'm in" on one from the list. Each gets its own pass with your team, what you built, the date of the final and how it ended.</p><div class="acts"><button class="btn main" data-do="hack">Add a hackathon</button>${link("Find one", "hack-view", "")}</div><p class="dim small">You can also say "I took part in Smart India Hackathon", then "I reached the final" or "we won it".</p></div></section>`;
  const ahead = x => x.result === "going" && !(last(x) && last(x) < key), order = [...all.filter(ahead).reverse(), ...all.filter(x => !ahead(x)).sort((a, b) => (last(b) || "0").localeCompare(last(a) || "0"))];
  const n = next && daysTo(next.finals, now);
  return `<p class="tally">${c.did ? `Took part in <b>${c.did}</b>, reached <b>${c.finals}</b> ${c.finals === 1 ? "final" : "finals"}, won <b>${c.won}</b>.` : `Signed up for <b>${c.going}</b>.`}</p>
    ${next ? `<section class="panel final-next k-event">${dateBox(next.finals, n < 4)}<div class="main"><h2>The final of ${esc(next.name)}</h2><p class="dim">${esc([when(n), next.finals.length > 10 && `at ${clock(next.finals.slice(11, 16))}`, next.finalsAt].filter(Boolean).join(", "))}</p></div><p class="figure">${n > 0 ? n : "Today"}${n > 0 ? `<small>${n === 1 ? "day" : "days"} to go</small>` : ""}</p></section>` : ""}
    <ul class="passes">${order.map(x => pass(x, now)).join("")}</ul>`;
}

function find(now, age) {
  const key = ymd(now), f = A.filter, keep = { ncr: x => x.ncr, online: x => x.online, all: () => true, saved: x => A.S.saved[x.id] }, S = A.S;
  const list = A.feed.hackathons.filter(x => !S.hidden[x.id] && keep[f.hack](x) && hit(x) && (!x.deadline || x.deadline.slice(0, 10) >= key || S.saved[x.id])).sort((a, b) => String(a[f.hackSort] || a.deadline || a.end || "9").localeCompare(String(b[f.hackSort] || b.deadline || b.end || "9")));
  return `<div class="filters">${chips([["ncr", "Delhi NCR"], ["online", "Online"], ["all", "All India"], ["saved", "Starred"]], f.hack, "hf")}<select data-in="hsort" aria-label="Sort by"><option value="deadline" ${f.hackSort === "deadline" ? "selected" : ""}>Closing first</option><option value="start" ${f.hackSort === "start" ? "selected" : ""}>Event date first</option></select>${search("hackathons")}</div>
    <section class="panel">${list.length ? `<ul class="rows">${list.map(x => { const n = x.deadline ? daysTo(x.deadline, now) : 99, on = S.hacks.some(h => h.from === x.id); return `<li class="k-event">${dateBox(x.deadline || x.start || x.end || key, n < 4)}<div class="main">${title(x.title, x.url)}<div class="dim small">${esc([x.online ? "Online" : x.place || "Venue on the event page", x.note].filter(Boolean).join(". "))}</div><div class="small">${x.deadline ? `Register by ${nice(x.deadline)}, ${when(n).toLowerCase()}` : "Registration open"}${x.start ? `. Runs ${span(x.start, x.end)}` : ""}. <span class="dim">${esc(x.source)}</span></div></div><button class="btn small im-in" data-do="hack-join" data-id="${esc(x.id)}" aria-pressed="${on}" aria-label="${on ? "On my record" : "I'm in"}: ${esc(x.title)}">${on ? `${icon("check")}On my record` : "I'm in"}</button><button class="icon star" data-do="star" data-id="${esc(x.id)}" aria-pressed="${!!S.saved[x.id]}" aria-label="Add to my dates: ${esc(x.title)}" data-tip="Add to my dates">${icon("star")}</button><button class="icon" data-do="hide" data-id="${esc(x.id)}" aria-label="Hide ${esc(x.title)}" data-tip="Hide">${icon("hide")}</button></li>`; }).join("")}</ul>` : `<p class="dim">Nothing open here right now. Try ${f.hack === "ncr" ? "Online or All India" : "another filter"}.</p>`}</section>`;
}

export function hacksView(now, age) {
  const mine = A.item === "record", n = A.S.hacks.length;
  return head("Hackathons", `${mine ? "" : age}<button class="btn" data-do="hack">${icon("plus")}Add one I did</button>`) + `<div class="filters switch" role="group" aria-label="What to show">${chips([["", "Find one"], ["record", `My record${n ? ` (${n})` : ""}`]], mine ? "record" : "", "hack-view")}</div>` + (mine ? record(now) : find(now));
}
