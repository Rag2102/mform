/* The bucket list: every item gets a photo from the web, credited, and develops like an instant picture. */
import { esc, nice, photoWords, safeUrl } from "./lib.js";
import { A, $, api, save, icon, ext, head, sub, addForm, photo, toast, ask, bin } from "./ui.js";

export const IDEAS = ["Watch India play a Test at a stadium", "Win a hackathon", "See Pangong Lake", "Trek in Himachal", "Go scuba diving in the Andamans", "See the northern lights", "Run a marathon", "Learn the guitar", "Watch a match in Dharamshala", "Go skydiving"];
/* Photos drift slowly. The clock sets where each one is in its path, so redrawing the page never makes it jump. */
export const pan = id => `class="pan p${[...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0) % 4}" style="animation-delay:-${(Date.now() / 1000 % 48).toFixed(2)}s"`;

let hunting = "", tries = new Map();
export const finding = id => hunting === id;
const wants = b => !photo(b.pic?.f) && !b.nopic;
async function fetchPic(b) { return api("/api/find-photo", { method: "POST", body: JSON.stringify({ q: photoWords(b.text), seen: b.seen || [] }) }); }
const toss = f => photo(f) && api("/api/photos/" + f, { method: "DELETE" }).catch(() => {});
function give(id, text, r) { /* the item may have been edited or deleted while the search ran */
  const b = A.S.bucket.find(b => b.id === id); if (!b || b.text !== text) { toss(r.f); return null; }
  b.seen = [...(b.seen || []), r.key].slice(-60); b.pic = { f: r.f, by: r.by, licence: r.licence, page: r.page, title: r.title }; delete b.nopic; A.fresh[id] = Date.now(); return b;
}
/* Finds photos for items that have none, one at a time. If the library is busy it tries again later by itself. */
export async function hunt() {
  if (hunting || A.blocked || !A.S?.settings.pics) return;
  const next = () => A.S.bucket.find(b => wants(b) && (tries.get(b.id)?.at || 0) < Date.now()); if (!next()) return;
  const work = async lock => {
    if (!lock) return; let b;
    while (!hunting && A.S.settings.pics && (b = next())) {
      const { id, text } = b; hunting = id; redraw();
      try { const r = await fetchPic(b); hunting = ""; tries.delete(id); give(id, text, r); save(true); }
      catch (e) {
        hunting = ""; const x = A.S.bucket.find(b => b.id === id);
        if (e.status === 404 || e.status === 400) { if (x && x.text === text) { x.nopic = true; save(true); } }
        else { const n = (tries.get(id)?.n || 0) + 1; tries.set(id, { n, at: Date.now() + [20e3, 60e3, 3e5][Math.min(n - 1, 2)] }); redraw(); }
      }
    }
  };
  navigator.locks ? await navigator.locks.request("raghav-photos", { ifAvailable: true }, work) : await work(true);
}
const redraw = () => { if (["bucket", "today"].includes(A.tab) && !$("dialog[open]") && !A.arrange) A.render(); };
/* A photo file that has gone missing is looked for again. */
document.addEventListener("error", async e => {
  const f = e.target.matches?.(".develop img, .wish-open > img") && e.target.getAttribute("src").split("/").pop(), b = f && A.S.bucket.find(b => b.pic?.f === f); if (!b) return;
  const have = await api("/api/photos").catch(() => null); if (have && !have.includes(f) && b.pic?.f === f) { delete b.pic; save(true); }
}, true);
export const retryPics = () => { tries.clear(); hunt(); };
export async function another(id) {
  const b = A.S.bucket.find(b => b.id === id); if (!b || hunting) return;
  if (b.pic?.own && !await ask("Swap your own photo for one from the web?", "Swap photo", "Your original photo stays where it was.")) return;
  const old = b.pic?.f, text = b.text; hunting = id; A.render();
  try { const r = await fetchPic(b); hunting = ""; if (give(id, text, r)) { save(); bin(old); } else A.render(); }
  catch (e) { hunting = ""; A.render(); toast(e.status === 404 ? "No more photos found for this. Open it to use your own." : "The photo library is busy. Try again in a minute."); }
}

/* Few items get large photos; a long list repeats one large and four small. */
const SHAPE = { 1: ["all"], 2: ["big", "big"], 3: ["big", "wide", "wide"], 4: ["big", "wide", "", ""] };
function card(b, size) {
  const src = photo(b.pic?.f), busy = finding(b.id), waiting = !src && !busy && tries.has(b.id), age = Date.now() - (A.fresh[b.id] || 0), page = safeUrl(b.pic?.page), done = Date.now() - (A.stamped[b.id] || 0) < 900;
  return `<article class="wish${size ? " " + size : ""}${b.done ? " did" : ""}${busy ? " finding" : ""}" data-wish="${esc(b.id)}">
    <button class="wish-open" data-do="wish" data-id="${esc(b.id)}"><span class="sr">Open: </span>${src ? `<span class="develop${age < 2600 ? " fresh" : ""}"${age < 2600 ? ` style="animation-delay:-${age}ms"` : ""}><img src="${src}" alt="" ${pan(b.id)}></span>` : `<span class="blankpic">${icon(busy ? "image" : "bucket")}<small>${busy ? "Finding a photo" : waiting ? "The photo library is busy. Trying again soon." : b.nopic ? "No photo found. Open it to add yours." : A.S.settings.pics ? "Photo coming up" : ""}</small></span>`}<span class="wish-name">${esc(b.text)}${b.by && !b.done ? `<small>By ${nice(b.by)} ${b.by.slice(0, 4)}</small>` : ""}</span></button>
    ${b.done ? `<span class="did-stamp${done ? " thump" : ""}" aria-hidden="true">Done<small>${nice(b.done).slice(4)} ${b.done.slice(0, 4)}</small></span>` : ""}
    <div class="wish-tools"><button class="btn small" data-do="did" data-id="${esc(b.id)}" aria-pressed="${!!b.done}">${icon("check")}${b.done ? "Done" : "Mark done"}</button>${A.S.settings.pics ? `<button class="round" data-do="pic-next" data-id="${esc(b.id)}" aria-label="Find a different photo for ${esc(b.text)}" data-tip="Different photo" ${busy ? "disabled" : ""}>${icon("shuffle")}</button>` : ""}</div>
    ${page ? `<a class="wish-credit" href="${page}" ${ext}>${esc(b.pic.by)}, ${esc(b.pic.licence)}</a>` : ""}</article>`;
}

export function bucketView(now) {
  const S = A.S, left = S.bucket.filter(b => !b.done).reverse(), done = S.bucket.filter(b => b.done).sort((a, b) => b.done.localeCompare(a.done)), year = now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear(), ideas = IDEAS.filter(i => !S.bucket.some(b => b.text === i)).slice(0, 7), n = S.bucket.length;
  return head(`Bucket list ${year}`, n ? `<span class="dim">${done.length} of ${n} done</span>` : "") + `<div class="wish-add">${addForm("bucket", "Something you want to do, like: see the northern lights", "New bucket list item", "Add it")}</div>
    ${left.length ? `<div class="wishes">${left.map((b, i) => card(b, (SHAPE[left.length] || [])[i] ?? (i % 5 ? "" : "big"))).join("")}</div>` : n ? "" : `<div class="wish-empty"><p>What do you want to do in ${year}? Add it above and the app finds a photo of it.</p></div>`}
    ${ideas.length ? `<section>${sub("Ideas to add")}<div class="filters">${ideas.map(i => `<button class="chip" data-do="idea" data-id="${esc(i)}">${icon("plus")}${esc(i)}</button>`).join("")}</div></section>` : ""}
    ${done.length ? `<section>${sub("Done")}<div class="wishes">${done.map(b => card(b)).join("")}</div></section>` : ""}
    <p class="dim small">${S.settings.pics ? "Photos come from Wikimedia Commons and Wikipedia, with the photographer credited on each one. Only the words of an item are sent, to search for its photo. You can turn this off in Me." : "Photo search is off. You can turn it on in Me, or open an item to add your own photo."}</p>`;
}
