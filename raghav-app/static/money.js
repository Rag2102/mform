/* Money: a till receipt each for food, household and luxury, and a page inside every one of them. */
import { KINDS, CATS, MONTHS_LONG, ymd, ym, dayOf, esc, nice, rupees, monthMoney, kindOf } from "./lib.js";
import { A, icon, head, sub, link, meter, count, edit, addForm, search, CATICON } from "./ui.js";

export const KICON = { food: "food", household: "household", luxury: "luxury", rest: "rest" };
const HINT = { food: "lunch 120", household: "detergent 250", luxury: "movie 340", rest: "metro 40" };
const EMPTY = { food: "Chai, lunch, groceries.", household: "Rent, recharge, laundry, repairs.", luxury: "Clothes, movies, gadgets.", rest: "Travel, college, health." };
const now0 = () => ym(new Date());

/* The four amounts as one bar, for the widget on Today. */
export function envelopes(m, names) {
  const total = Math.max(1, m.spent);
  return `<div class="slices" role="img" aria-label="${m.kinds.map(k => `${k.name} ${rupees(k.amt)}`).join(", ")}">${m.spent ? m.kinds.filter(k => k.amt).map(k => `<i class="r-${k.id}" style="flex:${Math.max(.04, k.amt / total)}"></i>`).join("") : `<i class="none"></i>`}</div>
    <ul class="slice-key">${m.kinds.slice(0, names ? 4 : 3).map(k => `<li><button class="r-${k.id}" data-do="kind" data-id="${k.id}">${icon(KICON[k.id])}<span>${k.name}</span><b>${rupees(k.amt)}</b></button></li>`).join("")}</ul>`;
}

function receipt(k, cur) {
  const last = [...k.list].sort((a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0)).slice(0, 3);
  return `<article class="receipt r-${k.id}"><div class="paper"><button class="r-top" data-do="kind" data-id="${k.id}"><span class="r-icon">${icon(KICON[k.id])}</span><span class="r-name">${k.name}</span><span class="r-amt">${rupees(k.amt)}</span>
      <span class="small dim">${k.cap ? (k.amt > k.cap ? `${rupees(k.amt - k.cap)} over your limit` : `${rupees(k.cap - k.amt)} left of ${rupees(k.cap)}`) : k.list.length ? `${count(k.list.length, "entry", "entries")} this month` : EMPTY[k.id]}</span></button>
      ${k.cap ? meter(k.amt, k.cap, k.amt > k.cap) : ""}
      ${last.length ? `<ul class="r-lines">${last.map(x => `<li><button data-do="spend" data-id="${esc(x.id)}"><span>${esc(x.note)}</span><i></i><b>${rupees(x.amt)}</b></button></li>`).join("")}</ul>` : ""}
      ${cur ? addForm("spend", HINT[k.id], `Add ${k.name.toLowerCase()} spending`, icon("plus") + '<span class="sr">Add</span>').replace("<form ", `<form data-cat="${k.id}" `) : ""}
      <button class="r-more" data-do="kind" data-id="${k.id}">See all of ${k.id === "rest" ? "it" : k.name.toLowerCase()}</button></div></article>`;
}

/* One column a day, split by kind. Press a day to see only that day below. */
function days(m, month, only) {
  const kinds = m.kinds.filter(k => !only || k.id === only), tot = d => kinds.reduce((a, k) => a + d.kinds[k.id], 0), top = Math.max(...m.days.map(tot)), p = 10 ** Math.floor(Math.log10(top / 100)), max = [1, 1.5, 2, 3, 4, 5, 8, 10].map(k => k * p * 100).find(k => k >= top), t = ymd(new Date());
  return `<div class="chart"><div class="plot"><div class="grid" aria-hidden="true"><span>${rupees(max)}</span><span>${rupees(max / 2)}</span></div><div class="bars">${m.days.map(d => { const v = tot(d), tip = `${nice(d.date)}: ${rupees(v)}`; return v ? `<button class="col${d.date === t ? " on" : ""}" data-do="money-day" data-id="${d.date}" aria-pressed="${A.moneyDay === d.date}" aria-label="${tip}" data-tip="${tip}">${[...kinds].reverse().map(k => d.kinds[k.id] ? `<i class="r-${k.id}" style="height:${100 * d.kinds[k.id] / max}%"></i>` : "").join("")}</button>` : `<span class="col"></span>`; }).join("")}</div></div>
    <div class="ticks" aria-hidden="true">${m.days.map((d, i) => `<span>${i % 5 === 0 ? i + 1 : ""}</span>`).join("")}</div>
    ${only ? "" : `<p class="keys small">${kinds.map(k => `<span class="r-${k.id}"><i></i>${k.name}</span>`).join("")}</p>`}
    <details class="table"><summary>Show as a table</summary><div class="scroll" tabindex="0" role="region" aria-label="Spending table"><table><caption class="sr">Spending by day, ${month}</caption><thead><tr><th scope="col">Date</th>${only ? "" : kinds.map(k => `<th scope="col">${k.name}</th>`).join("")}<th scope="col">${only ? "Spent" : "Total"}</th></tr></thead><tbody>${m.days.filter(tot).map(d => `<tr><td><button class="link" data-do="money-day" data-id="${d.date}" aria-pressed="${A.moneyDay === d.date}">${nice(d.date)}</button></td>${only ? "" : kinds.map(k => `<td>${d.kinds[k.id] ? rupees(d.kinds[k.id]) : ""}</td>`).join("")}<td><b>${rupees(tot(d))}</b></td></tr>`).join("")}</tbody></table></div></details></div>`;
}
function entries(list, none, q) {
  let day = "";
  return list.length ? `<ul class="rows">${list.slice(0, A.more).map(x => { const h = x.date !== day ? `<li class="daybreak">${nice(x.date)}${q ? " " + x.date.slice(0, 4) : ""}</li>` : ""; day = x.date; return `${h}<li class="${x.dir === "in" ? "r-in" : "r-" + kindOf(x.cat)}"><span class="badge">${icon(CATICON[x.cat] || "other")}</span><div class="main"><button class="name" data-do="spend" data-id="${esc(x.id)}">${esc(x.note)}</button><div class="dim small">${esc(x.cat)}</div></div><b class="${x.dir === "in" ? "in" : ""}">${x.dir === "in" ? "+" : ""}${rupees(x.amt)}</b>${edit("spend", x.id, x.note)}</li>`; }).join("")}</ul>${list.length > A.more ? link("Show more", "more") : ""}` : `<p class="dim">${none}</p>`;
}
const months = (month, cur) => { const d = dayOf(month + "-01"); return `<button class="round" data-do="money-month" data-id="-1" aria-label="Previous month">${icon("left")}</button><span class="month-name">${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}</span><button class="round" data-do="money-month" data-id="1" aria-label="Next month" ${cur ? "disabled" : ""}>${icon("right")}</button>`; };

export function moneyView(now) {
  const S = A.S, month = A.moneyMonth || ym(now), m = monthMoney(S, month, now), cur = month === ym(now), mName = `${MONTHS_LONG[+month.slice(5) - 1]} ${month.slice(0, 4)}`;
  if (KINDS.some(k => k[0] === A.item)) return inside(m.kinds.find(k => k.id === A.item), m, month, cur, mName);
  const q = A.filter.q.toLowerCase(), pick = A.moneyDay?.slice(0, 7) === month ? A.moneyDay : "", list = q ? [...S.spend].filter(x => (x.note + " " + x.cat).toLowerCase().includes(q)).sort((a, b) => b.date.localeCompare(a.date)) : pick ? m.list.filter(x => x.date === pick) : m.list, owed = S.owed.filter(o => !o.settled);
  return head("Money", months(month, cur)) + `<div class="purse"><div><p class="figure huge">${rupees(S.budget.total ? Math.abs(m.left) : m.spent)}<small>${S.budget.total ? (m.left >= 0 ? (cur ? "left this month" : "left over") : "over budget") : "spent"}</small></p>${S.budget.total ? meter(m.spent, S.budget.total, m.left < 0) : ""}</div>
      <dl>${S.budget.total ? `<div><dt>Spent</dt><dd>${rupees(m.spent)}</dd></div>` : ""}<div><dt>Money in</dt><dd>${rupees(m.came)}</dd></div>${m.perDay ? `<div><dt>You can spend</dt><dd>${rupees(m.perDay)} a day</dd></div>` : ""}</dl><button class="btn" data-do="budget">${S.budget.total ? "Change budget" : "Set a budget"}</button></div>
    ${cur ? `<div class="any-spend">${addForm("spend", "chai 20, rent 8000, or: +5000 pocket money", "Add spending or money in", "Add")}<p class="dim small">Type it any way you like. It goes to the right receipt by itself.</p></div>` : ""}
    <div class="receipts">${m.kinds.map(k => receipt(k, cur)).join("")}</div>
    <div class="split"><div class="stack">
      <section class="panel">${sub("Spending by day")}${m.spent ? days(m, mName) : `<p class="dim">Nothing spent ${cur ? "yet this month" : "in this month"}.</p>`}</section>
      <section class="panel">${sub(pick ? nice(pick) : "Everything in and out", pick ? link("Show the whole month", "money-day", "") : S.spend.length ? link("Download as a spreadsheet", "csv") : "")}${S.spend.length > 5 || q ? `<div class="filters">${search("all months")}</div>` : ""}${entries(list, q ? "Nothing matches that." : "Nothing here yet. Add what you spent above.", q)}</section>
    </div><div class="stack">
      <section class="panel k-savings">${sub("Saving for", link("Add a goal", "saving"))}${S.savings.length ? `<ul class="cats">${S.savings.map(g => `<li><div><span>${esc(g.name)}</span><b>${rupees(g.have)}<small> of ${rupees(g.goal)}</small></b></div>${meter(g.have, g.goal)}<div class="acts">${g.have >= g.goal ? `<span class="small">Saved. Well done.</span>` : link("Add money", "save-add", g.id)}${link("Edit", "saving", g.id)}</div></li>`).join("")}</ul>` : `<p class="dim">A cricket bat, a trip, a laptop.</p>`}</section>
      <section class="panel">${sub("Lent and borrowed", link("Add", "owe"))}${owed.length ? `<ul class="rows">${owed.map(o => `<li><div class="main"><button class="name" data-do="owe" data-id="${esc(o.id)}">${o.dir === "them" ? `${esc(o.who)} owes you` : `You owe ${esc(o.who)}`}</button><div class="dim small">${esc([o.note, nice(o.date)].filter(Boolean).join(", "))}</div></div><b>${rupees(o.amt)}</b>${link("Settled", "settle", o.id)}</li>`).join("")}</ul>` : `<p class="dim">Say "Aman owes me 300 for pizza".</p>`}</section>
    </div></div>`;
}

/* Inside one receipt: its month, what it goes on, and every entry. */
function inside(k, m, month, cur, mName) {
  const pick = A.moneyDay?.slice(0, 7) === month ? A.moneyDay : "", list = m.list.filter(x => x.dir === "out" && kindOf(x.cat) === k.id && (!pick || x.date === pick)), by = new Map(), prev = ym(new Date(+month.slice(0, 4), +month.slice(5) - 2, 1)), was = monthMoney(A.S, prev).kinds.find(x => x.id === k.id).amt;
  for (const x of k.list) { const key = x.note.toLowerCase(), o = by.get(key) || { name: x.note, n: 0, amt: 0 }; o.n++; o.amt += x.amt; by.set(key, o); }
  const top = [...by.values()].sort((a, b) => b.amt - a.amt).slice(0, 6), cats = k.cats.length > 1 ? k.cats.map(c => m.cats.find(x => x.cat === c)).filter(Boolean) : [];
  return head(k.name, `<button class="btn" data-do="kind-back">${icon("left")}All money</button>${months(month, cur)}`) + `<div class="kind-top r-${k.id}"><span class="r-icon">${icon(KICON[k.id])}</span><div><p class="figure huge">${rupees(k.amt)}<small>${k.cap ? `of ${rupees(k.cap)}` : "spent"}</small></p>${k.cap ? meter(k.amt, k.cap, k.amt > k.cap) : ""}<p class="small">${was ? `${rupees(was)} the month before` : "Nothing the month before"}${cur && k.list.length ? `, about ${rupees(Math.round(k.amt / new Date().getDate() / 100) * 100)} a day so far` : ""}</p></div><button class="btn" data-do="budget">${k.cap ? "Change limit" : "Set a limit"}</button></div>
    ${cur ? addForm("spend", HINT[k.id], `Add ${k.name.toLowerCase()} spending`, "Add").replace("<form ", `<form data-cat="${k.id}" `) : ""}
    <div class="split"><div class="stack"><section class="panel">${sub("Day by day")}${k.amt ? days(m, mName, k.id) : `<p class="dim">${EMPTY[k.id]} Nothing spent on it in ${mName}.</p>`}</section>
      <section class="panel">${sub(pick ? nice(pick) : "Every entry", pick ? link("Show the whole month", "money-day", "") : "")}${entries(list, "No entries yet.")}</section></div>
      <div class="stack">${cats.length ? `<section class="panel r-${k.id}">${sub("Split")}<ul class="cats">${cats.map(c => `<li><div><span>${icon(CATICON[c.cat])}${c.cat}</span><b>${rupees(c.amt)}${c.cap ? `<small> of ${rupees(c.cap)}</small>` : ""}</b></div>${meter(c.amt, c.cap || k.amt, c.cap && c.amt > c.cap)}</li>`).join("")}</ul></section>` : ""}
      <section class="panel r-${k.id}">${sub("Goes mostly on")}${top.length ? `<ul class="cats">${top.map(t => `<li><div><span>${esc(t.name)}<small class="dim">${count(t.n, "time")}</small></span><b>${rupees(t.amt)}</b></div>${meter(t.amt, top[0].amt)}</li>`).join("")}</ul>` : `<p class="dim">Your most common things show here.</p>`}</section></div></div>`;
}
