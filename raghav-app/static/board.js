/* Moving widgets around on Today: drag with a mouse, or by the handle on a touch screen. */
import { A, $, $$, icon, save } from "./ui.js";
const calm = matchMedia("(prefers-reduced-motion: reduce)"), EASE = "cubic-bezier(.2, .8, .2, 1)";
let drag = null;

/* Runs a change to the board, then slides every widget from where it was to where it is now. */
export function slide(change, skip) {
  const board = () => $(".board"), was = new Map([...board().children].map(x => [x.dataset.w, x.getBoundingClientRect()])); change(); if (calm.matches) return;
  for (const x of board().children) {
    const a = was.get(x.dataset.w), b = x.getBoundingClientRect(); if (x === skip) continue;
    if (!a) x.animate([{ opacity: 0, transform: "scale(.85)" }, { opacity: 1, transform: "none" }], { duration: 320, easing: EASE });
    else if (a.left !== b.left || a.top !== b.top || a.width !== b.width) x.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` }, { transform: "none" }], { duration: 340, easing: EASE });
  }
}
const place = () => { drag.ghost.style.transform = `translate(${drag.x - drag.dx}px, ${drag.y - drag.dy}px) scale(1.03)`; };
/* The widget whose own place is under the pointer. Offsets ignore the sliding, so a widget in motion can't confuse it. */
const under = () => { const b = $(".board"), r = b.getBoundingClientRect(), x = drag.x - r.left, y = drag.y - r.top; return [...b.children].find(w => x >= w.offsetLeft && x < w.offsetLeft + w.offsetWidth && y >= w.offsetTop && y < w.offsetTop + w.offsetHeight); };
function over(last) {
  /* After a move the pointer has to travel before the next one: the widgets have just changed places under it. */
  const y = drag.y + scrollY; if (Math.hypot(drag.x - drag.mx, y - drag.my) < 24) return;
  const at = under(); if (!at || at === drag.el || (!last && performance.now() - drag.at < 180)) return;
  drag.at = performance.now(); drag.mx = drag.x; drag.my = y; const all = [...at.parentElement.children], after = all.indexOf(drag.el) < all.indexOf(at); slide(() => at[after ? "after" : "before"](drag.el), drag.el);
}
function roll() { /* near the top or bottom edge, the page scrolls along */
  if (!drag) return; const v = drag.y < 90 ? drag.y - 90 : drag.y > innerHeight - 90 ? drag.y - innerHeight + 90 : 0; if (v) { scrollBy(0, v / 6); over(); } requestAnimationFrame(roll);
}
document.addEventListener("pointerdown", e => {
  const el = A.arrange && !drag && e.button === 0 && e.target.closest(".arranging .widget"); if (!el || e.target.closest("button") || (e.pointerType === "touch" && !e.target.closest("[data-grip]"))) return;
  e.preventDefault(); const r = el.getBoundingClientRect(), ghost = el.cloneNode(true); ghost.className += " ghost"; ghost.style.width = r.width + "px"; ghost.style.height = r.height + "px"; ghost.setAttribute("aria-hidden", "true");
  $("#view").append(ghost); el.classList.add("lifted"); drag = { el, ghost, id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top, x: e.clientX, y: e.clientY, at: 0 }; place(); requestAnimationFrame(roll);
});
document.addEventListener("pointermove", e => { if (drag?.id !== e.pointerId) return; drag.x = e.clientX; drag.y = e.clientY; place(); over(); });
function drop(e) {
  if (drag?.id !== e.pointerId) return; if (e.type === "pointerup") { drag.x = e.clientX; drag.y = e.clientY; over(true); } const { el, ghost } = drag, size = new Map(A.S.widgets.map(w => [w.k, w.z])); drag = null; ghost.remove(); el.classList.remove("lifted");
  const next = [...$(".board").children].map(x => ({ k: x.dataset.w, z: size.get(x.dataset.w) })); if (JSON.stringify(next) !== JSON.stringify(A.S.widgets)) { A.S.widgets = next; save(); }
}
document.addEventListener("pointerup", drop); document.addEventListener("pointercancel", drop);

/* A widget with more in it than fits gets a button that says how many are left. Pressing it lets that one widget scroll, until the pointer leaves it. */
let rolling = "";
export function fit() {
  for (const b of $$("#view .w-body")) {
    if (b.matches(".w-trip *")) continue; /* these are pictures, not lists */
    if (b.closest(".w-now")) { const l = $(".w-list", b); while (l?.children.length > 1 && b.scrollHeight > b.clientHeight) l.lastElementChild.remove(); } /* its day line stays in view, with as many rows as fit above it */
    const w = b.closest(".widget"), on = rolling === w.dataset.w, end = b.getBoundingClientRect().bottom - 20, l = b.querySelector(".w-list"), over = b.scrollHeight - b.clientHeight > 8, n = over && l && !on ? [...l.children].filter(x => x.getBoundingClientRect().bottom + b.scrollTop > end).length : 0;
    b.classList.toggle("rolls", over && (on || !n)); b.classList.toggle("cut", n > 0); w.querySelector(".w-more")?.remove();
    if (n && !A.arrange) w.insertAdjacentHTML("beforeend", `<button class="w-more" data-do="w-more" data-id="${w.dataset.w}">${icon("down")}${n} more<span class="sr"> in ${w.getAttribute("aria-label")}</span></button>`);
  }
}
export function unroll(k) {
  rolling = k; fit(); const w = $(`.widget[data-w="${k}"]`), b = w.querySelector(".w-body"); b.scrollTo({ top: b.clientHeight - 40, behavior: calm.matches ? "auto" : "smooth" });
  const end = b.getBoundingClientRect().bottom - 6, next = [...b.querySelectorAll("button, a, input")].find(x => x.getBoundingClientRect().bottom > end); next?.focus({ preventScroll: true });
}
addEventListener("pointerover", e => { if (!rolling || e.pointerType !== "mouse" || e.target.closest?.(`.widget[data-w="${rolling}"]`)) return; const b = $(`.widget[data-w="${rolling}"] .w-body`); rolling = ""; if (b) { b.scrollTop = 0; fit(); } });
