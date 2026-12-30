/* Runs before the screens, in the iPhone app and the Mac app. It gives them the device's own microphone, voice, reminders and sharing under the names browsers use. */
(() => {
  const send = (what, more = {}) => webkit.messageHandlers.phone.postMessage({ do: what, ...more });
  const said = new Map(); let ear = null, turn = 0;

  /* Speech in. Each finished sentence is one result, the way browsers report them. */
  class Listening {
    lang = "en-IN"; continuous = true; interimResults = true; maxAlternatives = 1; done = [];
    start() { if (ear && ear !== this) ear = null; ear = this; this.done = []; send("listen", { names: this.names || [] }).catch(() => this.onerror?.({ error: "audio-capture" })); }
    stop() { if (ear === this) send("unlisten"); }
    abort() { if (ear === this) { ear = null; send("hush"); } }
    hear(kind, text) {
      if (kind === "start") return this.onstart?.({ mic: text });
      if (kind === "level") return this.onlevel?.(+text);
      if (kind === "error") { ear = null; this.onerror?.({ error: text }); return this.onend?.(); }
      if (kind === "end") { ear = null; return this.onend?.(); }
      const one = Object.assign([{ transcript: text, confidence: 1 }], { isFinal: kind === "final" }), at = this.done.length;
      if (one.isFinal) this.done.push(one);
      this.onresult?.({ resultIndex: at, results: one.isFinal ? [...this.done] : [...this.done, one] });
    }
  }
  /* Speech out. */
  class Saying { constructor(text) { this.text = text; } }
  const voice = {
    getVoices: () => [], speaking: false,
    speak(u) { const id = ++turn; said.set(id, u); this.speaking = true; send("speak", { id, text: String(u.text) }); },
    cancel() { if (said.size) send("quiet"); }
  };
  /* Reminders are planned ahead by phone.js and kept by the phone, so a web notification has nothing left to do. */
  class Reminder { static permission = window.phoneNotify || "default"; static async requestPermission() { return Reminder.permission = await send("ask-notify"); } close() {} }

  const put = (name, value) => Object.defineProperty(window, name, { value, configurable: true, writable: true });
  put("SpeechRecognition", Listening); put("webkitSpeechRecognition", Listening); put("speechSynthesis", voice); put("SpeechSynthesisUtterance", Saying); put("Notification", Reminder);
  Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request: async () => { await send("awake", { on: true }); return { release: () => send("awake", { on: false }) }; } } });

  /* Photos and backups go to the app in pieces, because they can be larger than one message allows. */
  const real = window.fetch.bind(window), PIECE = 4e6;
  put("fetch", async (path, opt = {}) => {
    if (!(opt.body instanceof Blob)) return real(path, opt);
    const id = [...crypto.getRandomValues(new Uint8Array(12))].map(n => n.toString(16).padStart(2, "0")).join(""), b = opt.body, headers = { ...(opt.headers || {}) };
    for (let i = 0; i < b.size; i += PIECE) { const r = await real("/api/part/" + id, { method: "POST", headers, body: await b.slice(i, i + PIECE).arrayBuffer() }); if (!r.ok) return r; }
    return real(path, { ...opt, body: "", headers: { ...headers, "X-Parts": id } });
  });

  window.phone = {
    send, on: {},
    share: (text, name) => send("share", { text, name }),
    hear: (kind, text) => ear?.hear(kind, text),
    spoken(id) { const u = said.get(id); said.delete(id); voice.speaking = said.size > 0; u?.onend?.(); },
    notify(state) { if (Reminder.permission === state) return; Reminder.permission = state; this.on.notify?.(); },
    fresh() { this.on.fresh?.(); },
    ims(rows) { this.on.ims?.(rows); },
    visit(tab) { this.on.visit?.(tab); },
    /* Mac only: which match is playing beside the page, where, and in what size. */
    watching(event, app, place) { this.on.watching?.(event, app, place); },
    /* Room for the window buttons on a Mac, and saving before it quits. */
    frame(up) { document.documentElement.style.setProperty("--up", up + "px"); },
    back() { this.on.back?.(); },
    leave() { return this.on.leave?.(); }
  };
})();
