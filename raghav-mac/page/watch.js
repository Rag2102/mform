/* Runs beside the pages of FanCode, JioHotstar and Sony LIV, in a space of its own that those pages can't see into.
   It finds the match you picked in the page's own list of links, and lets the picture fill the space it has.
   It never looks at anything you type, and never presses a button for you. */
(() => {
  const flat = s => ` ${String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;

  /* ---------- finding the match ---------- */
  /* "3rd T20I" and "Match 17" both become a number and a kind, so two of them can be compared. */
  const turns = s => [...s.matchAll(/ (\d+)(?:st|nd|rd|th) (test|odi|t20i?|match) /g)].map(x => x[1] + x[2].slice(0, 3)).concat([...s.matchAll(/ match (\d+) /g)].map(x => x[1] + "mat"));
  const names = t => [String(t.name).replace(/ Women$/, ""), String(t.abbr || "").replace(/-W$/, "")].map(x => flat(x).trim()).filter(Boolean);
  /* The two teams side by side: "sa w vs ind w", "South Africa vs India" or, in FanCode's lists, "South Africa England" with only a score between. */
  const pair = (s, [a, b]) => { const one = l => `(?:${l.join("|")})`, x = one(names(a)), y = one(names(b)), mid = "(?: (?:w|women))?(?: (?:vs?|\\d+))* "; return new RegExp(` (?:${x}${mid}${y}|${y}${mid}${x}) `).test(s); };
  const women = s => / (women|womens|w) /.test(s), over = s => / (highlights?|replay|completed|full match|preview|press conference|key moments) /.test(s);
  /* links: [address, words]. Returns the address of the match, or "". */
  function pick(links, m) {
    const want = turns(flat(m.detail)); let best = "", top = 0;
    for (const [url, words] of links) {
      let path = ""; try { const u = new URL(url); if (u.protocol !== "https:" && u.hostname !== "localhost") continue; path = u.pathname; } catch { continue; }
      if (/\/browse\//.test(path)) continue; /* a collection of clips */
      const p = flat(path), w = flat(words), s = p + w; if ((m.teams || []).length !== 2 || !(pair(p, m.teams) || pair(w, m.teams)) || over(s)) continue;
      if (women(s) && !m.women) continue;
      const got = turns(s), live = / (live|watch live) /.test(s), clip = /^\s*(\d+h )?\d{1,2}[ms]\b/.test(words || ""); if (got.length && want.length && !got.some(x => want.includes(x))) continue;
      if (clip || (/hotstar/.test(url) && !live && /\/\d+\/watch$/.test(path))) continue; /* a short clip about the match, not the match */
      const score = 1 + (got.length && want.length ? 4 : 0) + (live ? 2 : 0) + (!m.women || women(s) ? 1 : 0) + (/ vs? /.test(p) ? 1 : 0);
      if (score > top) { top = score; best = url; }
    }
    return best;
  }
  /* The page of the whole series, for a match that isn't listed as live yet. */
  function series(links, m) {
    const name = flat(String(m.series || "").replace(/\b\d{4}(?:[/-]\d+)?\b/g, "")); const known = name.trim().length > 3; let other = "";
    for (const [url] of links) {
      let p = ""; try { p = flat(new URL(url).pathname); } catch { continue; } if (/ (watch|highlights?|browse) /.test(p)) continue;
      if (known && p.includes(name) && / (tour|tournaments?|sports) /.test(p) && !/ vs? /.test(p) && women(p) === women(name)) return url;
      if (!other && / tournaments? /.test(p) && (m.teams || []).length === 2 && pair(p, m.teams) && women(p) === !!m.women) other = url; /* JioHotstar calls a home series "india-vs-sri-lanka" */
    }
    return other;
  }
  const links = () => [...document.querySelectorAll("a[href]")].map(a => [a.href, a.innerText || a.getAttribute("aria-label") || a.querySelector("img")?.alt || ""]);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  /* These pages fill in slowly, so it keeps looking for a while. */
  async function find(m) {
    for (let i = 0; i < 18; i++) { if (touched) return { busy: true }; const l = links(), hit = pick(l, m); if (hit) return { match: hit }; if (i > 5) { const s = series(l, m); if (s && s !== location.href) return { series: s }; } await wait(500); }
    return {};
  }

  /* ---------- letting the picture fill its space ---------- */
  let touched = false; globalThis.document && addEventListener("pointerdown", e => { if (e.isTrusted) touched = true; }, true); globalThis.document && addEventListener("keydown", e => { if (e.isTrusted) touched = true; }, true);
  let want = true, box = null, told = "", quiet = [];
  const CSS = `
    [data-tv-fill] { position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important; max-width: none !important; max-height: none !important; min-width: 0 !important; margin: 0 !important; padding: 0 !important; border-radius: 0 !important; transform: none !important; z-index: 2147483000 !important; background: #000 !important; }
    [data-tv-in] { width: 100% !important; height: 100% !important; max-width: none !important; max-height: none !important; }
    video[data-tv-in] { object-fit: contain !important; }
    [data-tv-way] { transform: none !important; translate: none !important; scale: none !important; filter: none !important; backdrop-filter: none !important; perspective: none !important; contain: none !important; container-type: normal !important; will-change: auto !important; isolation: auto !important; clip-path: none !important; mask: none !important; opacity: 1 !important; overflow: visible !important; z-index: auto !important; }
    [data-tv-way="held"] { position: relative !important; }
    html[data-tv-on] { overflow: hidden !important; }`;
  const area = r => r.width * r.height, shown = e => { const c = getComputedStyle(e); return c.visibility !== "hidden" && c.display !== "none" && +c.opacity > .05; };
  const main = () => [...document.querySelectorAll("video")].map(v => [v, v.getBoundingClientRect()]).filter(([v, r]) => v.readyState > 1 && r.width > 180 && r.height > 100 && shown(v)).sort((a, b) => area(b[1]) - area(a[1]))[0]?.[0];
  /* The silent promos on the sites' front pages stay where they are. Something with sound, or on a page made for watching, may fill the space. */
  const chosen = new WeakSet(), real = v => (!v.muted && v.volume > 0) || chosen.has(v) || /\/watch$/.test(location.pathname) || /[?&]watch=true/.test(location.search);
  /* The largest piece of the page that is only the player: the picture with the site's own controls over it. */
  function player(v) {
    const r = v.getBoundingClientRect(); let e = v, out = v;
    while ((e = e.parentElement) && e !== document.body) { const b = e.getBoundingClientRect(); if (area(b) < 1) continue; if (b.width > r.width * 1.12 || b.height > r.height * 1.3) break; out = e; }
    return out;
  }
  /* A sign-in form, a message or a payment page that has opened over everything. It must never be covered. */
  function asks() {
    const big = innerWidth * innerHeight * .15;
    const up = e => { if (box && (e.contains(box) || box.contains(e))) return false; const r = e.getBoundingClientRect(); return area(r) > big && shown(e) && getComputedStyle(e).pointerEvents !== "none"; };
    if ([...document.querySelectorAll("dialog[open], [role=dialog], [aria-modal=true]")].some(up)) return true;
    const held = (e, n) => up(e) && getComputedStyle(e).position === "fixed" || (n > 0 && !(box && e.contains(box)) && [...e.children].some(c => held(c, n - 1)));
    return [...document.body.children].some(e => held(e, 3));
  }
  function off() { if (!box) return; box = null; for (const k of ["fill", "in", "way", "on"]) document.querySelectorAll(`[data-tv-${k}]`).forEach(e => e.removeAttribute(`data-tv-${k}`)); dispatchEvent(new Event("resize")); }
  function on(v) {
    chosen.add(v);
    const b = player(v), r = b.getBoundingClientRect(); if (r.width >= innerWidth * .97 && r.height >= innerHeight * .97) return; /* it fills the space already */
    if (!document.tvSheet) { const s = new CSSStyleSheet(); s.replaceSync(CSS); document.adoptedStyleSheets = [...document.adoptedStyleSheets, s]; document.tvSheet = s; }
    for (let e = v; e && e !== b; e = e.parentElement) if (area(e.getBoundingClientRect()) > 1) e.setAttribute("data-tv-in", "");
    for (let e = b.parentElement; e && e !== document.documentElement; e = e.parentElement) e.setAttribute("data-tv-way", /fixed|sticky/.test(getComputedStyle(e).position) ? "held" : "");
    b.setAttribute("data-tv-fill", ""); document.documentElement.setAttribute("data-tv-on", ""); box = b; dispatchEvent(new Event("resize"));
  }
  function look() {
    const v = main(); if (v && !v.paused) running.add(v); if (box && (!box.isConnected || !v || !box.contains(v) || !want || asks())) off();
    if (!box && want && v && !v.paused && real(v) && !document.fullscreenElement && !asks()) on(v);
    const now = JSON.stringify({ video: !!v, playing: !!v && !v.paused, filled: !!box, silent: !!v && (v.muted || !v.volume), behind: v ? late(v) : 0 }); if (now !== told) { told = now; globalThis.webkit?.messageHandlers?.watch?.postMessage(JSON.parse(now)); }
  }
  /* How far a live picture is behind, in steps of ten seconds so it isn't reported all the time. 0 for anything that isn't live. */
  const edge = v => v.seekable.length ? v.seekable.end(v.seekable.length - 1) : 0;
  const late = v => { if (Number.isFinite(v.duration) && v.duration < 36000) return 0; const n = edge(v) - v.currentTime; return n > 20 && n < 86400 ? Math.floor(n / 10) * 10 : 0; };
  /* The app's own large buttons. They work the site's player, so pausing here is the same as pausing there. */
  const press = {
    async play() { const v = main() || document.querySelector("video"); if (!v) return false; if (v.paused) { try { await v.play(); } catch { return false; } } else v.pause(); return true; },
    async sound() { const v = main(); if (!v) return false; const on = v.muted || !v.volume; if (running.has(v) && box) chosen.add(v); v.muted = !on; if (on && !v.volume) v.volume = 1; quiet = quiet.filter(x => x !== v); return true; },
    async live() { const v = main(); if (!v || !late(v)) return false; v.currentTime = edge(v) - 4; if (v.paused) try { await v.play(); } catch { return false; } return true; }
  };
  /* The commentary goes quiet while the app is listening to you or answering. */
  function hush(yes) {
    if (yes) { for (const v of document.querySelectorAll("video, audio")) if (!v.muted) { v.muted = true; quiet.push(v); } } else { quiet.forEach(v => v.muted = false); quiet = []; }
  }
  globalThis.tv = { pick, series, find, look, hush, say() { told = ""; look(); }, async press(what) { const r = await press[what]?.(); look(); return !!r; }, fill(yes) { want = yes; look(); return !!box; } };
  /* Switching to another app or into full screen shouldn't stop the match. If that alone paused it, it plays again when you're back. */
  const running = new WeakSet(); let was = null, left = 0, stopped = 0;
  function gone() { if (document.hidden) { const v = main(); was = v && running.has(v) ? v : null; left = Date.now(); } else { if (was?.isConnected && was.paused && stopped - left < 600) was.play().catch(() => 0); was = null; } }
  if (globalThis.document) { document.addEventListener("visibilitychange", gone, true); addEventListener("playing", e => running.add(e.target), true); addEventListener("pause", e => { running.delete(e.target); stopped = Date.now(); }, true); setInterval(look, 700); for (const k of ["play", "pause", "volumechange", "seeked"]) addEventListener(k, () => setTimeout(look, 40), true); }
})();
