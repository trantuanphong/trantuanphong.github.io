// Sổ Họp — ghi chú cuộc họp, chạy 100% trong trình duyệt (PWA). Không server, không gửi âm thanh đi đâu.
{
const APP_VERSION = "4.1.0";
const MODEL_CACHE = "sohop-models-v1";      // Cache Storage: runtime WASM + mô hình (người dùng xoá được trong mục Dữ liệu)
const DB_NAME = "sohop";                     // IndexedDB: lịch sử phiên + bản ghi âm
const RUNTIME_URL = "lib/ort-wasm-simd-threaded.wasm";
const MODEL_LABEL = { vi: "tiếng Việt", en: "tiếng Anh" };
// Hiệu chuẩn ước tính tốc độ: máy đo chuẩn mất REF_MS ms tính fbank 10 s âm thanh và nhận dạng với RTF = REF_RTF
const REF_MS = 19, REF_RTF = 0.07;

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const fmt = (t) => window.MSNotes.fmt(t);
const MB = (b) => (b / 1e6).toFixed(b < 1e7 ? 1 : 0) + " MB";
const toast = (msg, ms = 3500) => { const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove("on"), ms); };
const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const canShare = !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) && !isMobile;
const lang = () => document.querySelector("input[name=lang]:checked").value;
const needLangs = (l = lang()) => (l === "vi" ? ["vi"] : l === "en" ? ["en"] : ["vi", "en"]);

// ======================================================================= tải & lưu đệm (Cache Storage)
const Store = {
  meta: {},
  async modelMeta(l) {
    if (!this.meta[l]) this.meta[l] = await (await this.fetchCached(`models/${l}/model.json`, null, true)).json();
    return this.meta[l];
  },
  async fetchCached(url, onBytes, asResponse) {
    const c = await caches.open(MODEL_CACHE);
    let res = await c.match(url);
    if (!res) {
      const net = await fetch(url, { cache: "no-cache" });
      if (!net.ok) throw new Error(`Không tải được ${url} (HTTP ${net.status})`);
      const reader = net.body.getReader(), parts = [];
      for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); onBytes && onBytes(value.length); }
      const blob = new Blob(parts);
      await c.put(url, new Response(blob, { headers: { "Content-Type": "application/octet-stream", "Content-Length": String(blob.size) } }));
      res = new Response(blob);
    } else if (onBytes) {
      const b = await res.clone().blob(); onBytes(b.size);
    }
    return asResponse ? res : res.arrayBuffer();
  },
  async has(url) { const c = await caches.open(MODEL_CACHE); return !!(await c.match(url)); },
  async modelCached(l) {
    try { const m = await this.modelMeta(l); for (const f of Object.values(m.files)) for (const p of f.parts) if (!(await this.has(`models/${l}/${p}`))) return false; return true; }
    catch { return false; }
  },
  async downloadSize(langs) {
    let n = (await this.has(RUNTIME_URL)) ? 0 : 11.9e6;
    for (const l of langs) if (!(await this.modelCached(l))) n += (await this.modelMeta(l)).size;
    return n;
  },
  async loadModel(l, onBytes) {
    const m = await this.modelMeta(l), out = {};
    for (const [k, f] of Object.entries(m.files)) {
      const bufs = [];
      for (const p of f.parts) bufs.push(new Uint8Array(await this.fetchCached(`models/${l}/${p}`, onBytes)));
      const all = new Uint8Array(f.size); let o = 0; for (const b of bufs) { all.set(b, o); o += b.length; }
      out[k] = k === "tokens" ? new TextDecoder().decode(all) : all;
    }
    return out;
  },
  async removeModel(l) {
    const c = await caches.open(MODEL_CACHE);
    for (const req of await c.keys()) if (new URL(req.url).pathname.includes(`/models/${l}/`)) await c.delete(req);
    delete this.meta[l];
  },
  async cacheSizes() {
    const out = { vi: 0, en: 0, runtime: 0, app: 0, llm: 0 };
    for (const name of await caches.keys()) {
      const c = await caches.open(name);
      for (const req of await c.keys()) {
        const size = (await (await c.match(req)).blob()).size, p = new URL(req.url).pathname;
        if (name === "transformers-cache") out.llm += size;
        else if (name !== MODEL_CACHE) out.app += size;
        else if (p.includes("/models/vi/")) out.vi += size; else if (p.includes("/models/en/")) out.en += size; else out.runtime += size;
      }
    }
    return out;
  },
};

// ======================================================================= engine nhận dạng (Web Worker + ONNX Runtime WASM)
const Engine = {
  worker: null, ready: null, loaded: {}, loading: {}, pending: new Map(), nid: 0, queue: 0, stat: { audio: 0, ms: 0 },
  call(msg, transfer) {
    const id = ++this.nid;
    return new Promise((ok, fail) => { this.pending.set(id, [ok, fail]); this.worker.postMessage({ ...msg, id }, transfer || []); });
  },
  init(onBytes) {
    if (!this.ready) this.ready = (async () => {
      this.worker = new Worker("lib/engine-worker.js");
      this.worker.onmessage = (e) => { const m = e.data, p = this.pending.get(m.id); if (!p) return; this.pending.delete(m.id); m.type === "error" ? p[1](new Error(m.message)) : p[0](m); };
      const wasm = await Store.fetchCached(RUNTIME_URL, onBytes);
      await this.call({ type: "init", wasm }, [wasm]);
    })().catch((e) => { this.ready = null; throw e; });
    return this.ready;
  },
  ensure(l, onBytes) {
    if (this.loaded[l]) return Promise.resolve();
    if (!this.loading[l]) this.loading[l] = (async () => {
      await this.init(onBytes);
      const files = await Store.loadModel(l, onBytes);
      await this.call({ type: "load", lang: l, files }, [files.encoder.buffer, files.decoder.buffer, files.joiner.buffer]);
      this.loaded[l] = true; updateStatus();
    })().catch((e) => { this.loading[l] = null; throw e; });
    return this.loading[l];
  },
  async unload(l) { delete this.loaded[l]; delete this.loading[l]; if (this.worker) { this.worker.terminate(); this.worker = null; this.ready = null; const keep = Object.keys(this.loaded); this.loaded = {}; for (const k of keep) await this.ensure(k); } },
  async asr(audio, l) {
    this.queue++; updateStatus();
    try {
      for (const x of needLangs(l)) await this.ensure(x);
      const r = await this.call({ type: "asr", audio, lang: l }, [audio.buffer]);
      this.stat.audio += r.dur; this.stat.ms += r.ms;
      return r;
    } finally { this.queue--; updateStatus(); }
  },
};

function updateStatus(msg) {
  const s = $("#status");
  if (msg) { s.innerHTML = esc(msg); return; }
  const m = Object.keys(Engine.loaded).map((l) => MODEL_LABEL[l]).join(" + ");
  const speed = Engine.stat.ms > 0 ? ` · nhanh ${Math.round(Engine.stat.audio / (Engine.stat.ms / 1000))}× thời gian thực` : "";
  const q = Engine.queue > 6 ? ` · <b style="color:var(--warn)">đang chờ xử lý ${Engine.queue} đoạn</b>` : Engine.queue ? ` · đang xử lý ${Engine.queue} đoạn` : "";
  s.innerHTML = m ? `<b>Sẵn sàng</b> · ${m}${speed}${q}<br>Chạy trên thiết bị, không gửi âm thanh đi đâu` : "Chưa có mô hình";
}

// ======================================================================= kiểm tra thiết bị (không tải gì nặng)
const SIMD_PROBE = new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11]);
async function checkDevice(langs) {
  const items = [], add = (lvl, label, detail = "") => items.push({ lvl, label, detail });
  const ua = navigator.userAgent, browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : /Firefox\//.test(ua) ? "Firefox" : "Trình duyệt khác";
  add(window.isSecureContext ? "ok" : "bad", "Kết nối an toàn (https)", window.isSecureContext ? "" : "Trang phải mở qua https:// (hoặc http://localhost) để dùng micro và chia sẻ màn hình.");
  const wasm = typeof WebAssembly === "object", simd = wasm && WebAssembly.validate(SIMD_PROBE);
  add(simd ? "ok" : "bad", "WebAssembly SIMD", simd ? "" : "Trình duyệt quá cũ để chạy mô hình AI. Hãy cập nhật Chrome/Edge/Safari (Safari ≥ 16.4).");
  const worklet = "AudioWorkletNode" in window;
  add(worklet ? "ok" : "bad", "Xử lý âm thanh (AudioWorklet)", worklet ? "" : "Trình duyệt không hỗ trợ.");
  const mic = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  add(mic ? "ok" : "bad", "Ghi âm trực tiếp (micro)", mic ? "" : "Trình duyệt không cho dùng micro.");
  add(canShare ? "ok" : "warn", "Chia sẻ trang họp (âm thanh tab/màn hình)", canShare ? `${browser}${browser === "Firefox" || browser === "Safari" ? ": có thể không chia sẻ được âm thanh tab — nên dùng Chrome/Edge" : ""}`
      : "Điện thoại/máy tính bảng không hỗ trợ. Vẫn dùng được Ghi âm trực tiếp và Nhập file.");
  const storeOk = "caches" in window && "indexedDB" in window;
  add(storeOk ? "ok" : "bad", "Bộ nhớ ứng dụng (Cache Storage, IndexedDB)", storeOk ? "" : "Chế độ ẩn danh hoặc trình duyệt chặn lưu trữ.");
  let need = 0, free = Infinity;
  try { need = await Store.downloadSize(langs); } catch { need = 50e6; }
  try { const e = await navigator.storage.estimate(); free = (e.quota || 0) - (e.usage || 0); } catch {}
  const spaceOk = free > need + 150e6;
  add(spaceOk ? "ok" : free > need + 20e6 ? "warn" : "bad", "Dung lượng trống cho trang",
      `Cần tải ${MB(need)}${isFinite(free) ? `, còn trống ${free > 5e9 ? ">5 GB" : MB(free)}` : ""}. Lịch sử họp chiếm rất ít; bản ghi âm khoảng 15 MB/giờ.`);
  const mem = navigator.deviceMemory, cores = navigator.hardwareConcurrency;
  if (mem) add(mem >= 4 ? "ok" : mem >= 2 ? "warn" : "bad", `Bộ nhớ RAM ~${mem} GB`, mem >= 4 ? "" : "Thấp: nên đóng bớt tab/ứng dụng khi ghi.");
  let est = null;
  try {
    const w = new Worker("lib/bench-worker.js");
    const r = await new Promise((ok, fail) => { w.onmessage = (e) => ok(e.data); w.onerror = fail; w.postMessage(1); setTimeout(() => fail(new Error("timeout")), 8000); });
    w.terminate();
    est = REF_RTF * r.msPer10s / REF_MS;
    const x = 1 / est;
    add(est < 0.35 ? "ok" : est < 0.8 ? "warn" : "bad", `Tốc độ xử lý ước tính: ${x >= 1 ? "nhanh " + x.toFixed(x < 3 ? 1 : 0) + "×" : "chậm " + (1 / x).toFixed(1) + "×"} thời gian thực`,
        (est < 0.35 ? "Đủ để ghi liên tục nhiều giờ." : est < 0.8 ? "Vẫn theo kịp nhưng hơi sát. Nên chọn một ngôn ngữ, đóng bớt ứng dụng." : "Máy không theo kịp tốc độ nói: transcript sẽ trễ dần.") + (cores ? ` (${cores} luồng CPU)` : ""));
  } catch { add("warn", "Không đo được tốc độ CPU", ""); }
  const bad = items.some((i) => i.lvl === "bad"), warn = items.some((i) => i.lvl === "warn");
  return { items, bad, warn, need, est };
}
function renderChecks(r) {
  const icon = { ok: "✓", warn: "!", bad: "✕" };
  $("#checks").innerHTML = r.items.map((i) => `<li><span class="i ${i.lvl}">${icon[i.lvl]}</span><span>${esc(i.label)}${i.detail ? `<small>${esc(i.detail)}</small>` : ""}</span></li>`).join("");
  const v = $("#verdict"); v.hidden = false;
  v.innerHTML = r.bad ? "<b>Thiết bị/trình duyệt này chưa chạy được Sổ Họp.</b> Xử lý các mục ✕ ở trên rồi tải lại trang. Sẽ không tải gì về máy."
    : r.warn ? "<b>Chạy được, với lưu ý</b> ở các mục ! ở trên." : "<b>Thiết bị đáp ứng đầy đủ.</b>";
}

// ======================================================================= chuẩn bị lần đầu / khi đổi ngôn ngữ
async function prepare() {
  const langs = needLangs();
  const missing = [];
  for (const l of langs) if (!Engine.loaded[l] && !(await Store.modelCached(l))) missing.push(l);
  const runtimeMissing = !(await Store.has(RUNTIME_URL));
  if (!missing.length && !runtimeMissing) { $("#prep").hidden = true; await loadModels(langs); return; }
  $("#prep").hidden = false; setRecButtons(false); updateStatus("Cần tải mô hình lần đầu");
  $("#dlBtn").hidden = true; $("#verdict").hidden = true; $("#dlWhere").hidden = true;
  $("#checks").innerHTML = '<li><span class="i">…</span><span>Đang kiểm tra thiết bị (chưa tải gì)…</span></li>';
  const r = await checkDevice(langs); renderChecks(r);
  const btn = $("#dlBtn");
  if (r.bad) { btn.hidden = true; return; }
  btn.hidden = false; btn.disabled = false;
  btn.innerHTML = `Tải mô hình ${missing.map((l) => MODEL_LABEL[l]).join(" + ") || "AI"} (${MB(r.need)})<small>Chỉ tải một lần, sau đó dùng được khi không có mạng</small>`;
  $("#dlWhere").hidden = false;
  $("#dlWhere").innerHTML = `Mô hình được lưu trong bộ nhớ riêng của trình duyệt dành cho trang này (Cache Storage “${MODEL_CACHE}”), <b>không</b> nằm trong thư mục Tải xuống. Xem và xoá trong mục <b>Dữ liệu</b> ở góc trên.`;
}
async function loadModels(langs) {
  const total = await Store.downloadSize(langs).catch(() => 0);
  let got = 0; const prog = $("#dlProg"), bar = prog.querySelector("i");
  const onBytes = total ? (n) => { got += n; prog.hidden = false; bar.style.width = Math.min(100, (got * 100) / total).toFixed(1) + "%"; updateStatus(`Đang tải mô hình: ${MB(Math.min(got, total))} / ${MB(total)}`); } : null;
  try {
    for (const l of langs) { if (!onBytes) updateStatus(`Đang nạp mô hình ${MODEL_LABEL[l]}…`); await Engine.ensure(l, onBytes); }
    try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch {}
    $("#prep").hidden = true; prog.hidden = true; setRecButtons(true); updateStatus();
  } catch (e) {
    $("#prep").hidden = false; $("#dlBtn").hidden = false; $("#dlBtn").disabled = false; prog.hidden = true;
    updateStatus("⚠ " + e.message); toast("Lỗi khi tải/nạp mô hình: " + e.message, 8000);
  }
}
$("#dlBtn").onclick = () => { $("#dlBtn").disabled = true; loadModels(needLangs()); };
function setRecButtons(on) {
  const ready = on && needLangs().every((l) => Engine.loaded[l]);
  $("#shareBtn").disabled = !ready || !canShare; $("#directBtn").disabled = !ready; $("#fileIn").disabled = !ready;
  $("#shareBtn").querySelector("small").textContent = canShare ? "Meet, Teams, Zoom… trên máy tính" : "Cần máy tính (Chrome/Edge)";
  $("#withMic").parentElement.hidden = !canShare;
}

// ======================================================================= lưu trữ phiên (IndexedDB)
const DB = {
  db: null,
  open() {
    return new Promise((ok) => {
      try {
        const r = indexedDB.open(DB_NAME, 1);
        r.onupgradeneeded = () => { const d = r.result; d.createObjectStore("sessions", { keyPath: "id" }); d.createObjectStore("audio"); };
        r.onsuccess = () => { this.db = r.result; ok(); }; r.onerror = () => ok();
      } catch { ok(); }
    });
  },
  tx(store, mode, fn) {
    if (!this.db) return Promise.resolve(null);
    return new Promise((ok) => { const t = this.db.transaction(store, mode), r = fn(t.objectStore(store)); t.oncomplete = () => ok(r && r.result); t.onerror = () => ok(null); t.onabort = () => ok(null); });
  },
  put(s) { const doc = s; return this.tx("sessions", "readwrite", (st) => st.put(JSON.parse(JSON.stringify(doc)))); },
  all() { return this.tx("sessions", "readonly", (st) => st.getAll()); },
  get(id) { return this.tx("sessions", "readonly", (st) => st.get(id)); },
  async del(id) { await this.tx("sessions", "readwrite", (st) => st.delete(id)); await this.delAudio(id); },
  putAudio(sid, idx, blob) { return this.tx("audio", "readwrite", (st) => st.put(blob, `${sid}:${String(idx).padStart(6, "0")}`)); },
  audioRange: (sid) => IDBKeyRange.bound(`${sid}:`, `${sid}:￿`),
  getAudio(sid) { return this.tx("audio", "readonly", (st) => st.getAll(this.audioRange(sid))); },
  delAudio(sid) { return this.tx("audio", "readwrite", (st) => st.delete(this.audioRange(sid))); },
  async audioBytes() { const all = (await this.tx("audio", "readonly", (st) => st.getAll())) || []; return all.reduce((a, b) => a + (b.size || 0), 0); },
  clearAll() { return Promise.all([this.tx("sessions", "readwrite", (st) => st.clear()), this.tx("audio", "readwrite", (st) => st.clear())]); },
};

// ======================================================================= phiên ghi
let S = null, rec = null, view = "tr", seq = 0;
const newId = () => new Date().toISOString().replace(/[-:T.Z]/g, "").slice(0, 14) + "-" + Math.random().toString(36).slice(2, 6);
function newSession(source, speakers) {
  const t = new Date();
  return { id: newId(), title: $("#title").value.trim() || `Cuộc họp ${t.toLocaleDateString("vi-VN")} ${t.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}`,
           lang: lang(), source, speakers, startedAt: t.toISOString(), segments: [], notes: "", status: "recording", duration: 0, audioMime: "" };
}
// Lưu tạm định kỳ (tối đa 3 giây/lần) trong lúc ghi — không dùng debounce vì khi người nói liên tục, debounce sẽ không bao giờ lưu
let saveTimer = null; const dirty = new Set();
const saveSoon = (sess) => { dirty.add(sess); if (!saveTimer) saveTimer = setTimeout(() => { saveTimer = null; for (const x of dirty) DB.put(x); dirty.clear(); }, 3000); };

function addResult(sess, channel, start, r) {
  if (!r.text) return;
  const seg = { k: ++seq, channel, speaker: sess.speakers[channel], start: +start.toFixed(2), end: +(start + r.dur).toFixed(2), lang: r.lang, text: r.text };
  let i = sess.segments.length; while (i > 0 && sess.segments[i - 1].start > seg.start) i--;
  sess.segments.splice(i, 0, seg);
  if (sess === S && view === "tr") insertLine(seg, i);
  saveSoon(sess);
}
// Đếm số đoạn đang chờ nhận dạng thay vì giữ mảng promise (phiên nhiều giờ có hàng nghìn đoạn)
const pendingOf = new WeakMap();
function transcribe(sess, channel, seg) {
  const st = pendingOf.get(sess) || { n: 0, done: null }; pendingOf.set(sess, st); st.n++;
  Engine.asr(seg.audio, sess.lang).then((r) => addResult(sess, channel, seg.start, r))
    .catch((e) => { console.error(e); toast("Lỗi nhận dạng: " + e.message); })
    .finally(() => { st.n--; if (!st.n && st.done) { const d = st.done; st.done = null; d(); } });
}
function idle(sess) { const st = pendingOf.get(sess); return !st || !st.n ? Promise.resolve() : new Promise((ok) => { st.done = ok; }); }

// ======================================================================= bắt âm thanh
let wakeLock = null;
async function keepAwake() { try { if (navigator.wakeLock && document.visibilityState === "visible") wakeLock = await navigator.wakeLock.request("screen"); } catch {} }
document.addEventListener("visibilitychange", () => { if (rec && document.visibilityState === "visible") keepAwake(); });

async function startRecording(mode) {
  if (rec) return;
  const ctx = new AudioContext(); // tạo ngay trong thao tác bấm (bắt buộc trên iOS)
  const streams = {};
  try {
    if (mode === "share") {
      const s = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 1, width: { max: 640 } },
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false },
        systemAudio: "include", selfBrowserSurface: "exclude", surfaceSwitching: "include", preferCurrentTab: false,
      });
      if (!s.getAudioTracks().length) {
        s.getTracks().forEach((t) => t.stop());
        throw new Error("Chưa có âm thanh: khi chọn tab hãy bật “Chia sẻ âm thanh thẻ” (chọn toàn màn hình thì bật “Chia sẻ âm thanh hệ thống”).");
      }
      streams.others = s;
      if ($("#withMic").checked) streams.me = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } else {
      streams.me = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    }
    await ctx.resume();
    await ctx.audioWorklet.addModule("lib/pcm-worklet.js");
  } catch (e) {
    Object.values(streams).forEach((s) => s.getTracks().forEach((t) => t.stop())); ctx.close();
    if (e.name === "NotAllowedError") return toast("Bạn đã huỷ hoặc chưa cho phép chia sẻ/micro.");
    return toast(e.message, 7000);
  }
  const speakers = mode === "share" ? { others: "Người khác", me: "Tôi" } : { me: "Phòng họp", others: "Người khác" };
  const surface = streams.others && streams.others.getVideoTracks()[0]?.getSettings?.().displaySurface;
  const what = { browser: "tab trình duyệt", window: "cửa sổ ứng dụng", monitor: "toàn màn hình" }[surface] || "trang họp";
  S = newSession(mode === "share" ? `Chia sẻ ${what}${streams.me ? " + micro" : ""}` : "Ghi âm trực tiếp", speakers);
  const sink = ctx.createGain(); sink.gain.value = 0; sink.connect(ctx.destination);
  const mix = ctx.createMediaStreamDestination();
  rec = { ctx, streams: {}, seg: {}, level: {}, t0: performance.now(), session: S, mr: null, idx: 0, audioWrites: [], sink, mix, mode, micOn: !!streams.me };
  for (const [ch, stream] of Object.entries(streams)) attachSource(ch, stream);
  if ($("#keepAudio").checked && window.MediaRecorder) {
    const mime = ["audio/webm;codecs=opus", "audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/webm"].find((m) => MediaRecorder.isTypeSupported(m));
    if (mime) {
      const mr = new MediaRecorder(mix.stream, { mimeType: mime, audioBitsPerSecond: 32000 });
      const r = rec, sid = S.id; S.audioMime = mime;
      mr.ondataavailable = (e) => { if (e.data && e.data.size) r.audioWrites.push(DB.putAudio(sid, r.idx++, e.data)); };
      mr.start(15000); rec.mr = mr;
    }
  }
  keepAwake();
  view = "tr"; setRecordingUI(true); renderAll(); DB.put(S).then(renderHistory);
}

// Gắn một nguồn âm thanh vào phiên đang ghi (dùng cả khi bật micro giữa chừng)
function attachSource(ch, stream) {
  const r = rec; r.streams[ch] = stream;
  r.seg[ch] = r.seg[ch] || new window.MSSegmenter(); r.level[ch] = 0;
  if (ch === "me" && r.mode === "share") {
    // micro bắt đầu muộn hơn: đồng bộ mốc thời gian của segmenter với đồng hồ phiên
    const lag = Math.round(((performance.now() - r.t0) / 1000) * 16000) - r.seg[ch].consumed;
    if (lag > 0) r.seg[ch].consumed += Math.floor(lag / 480) * 480;
  }
  const node = new AudioWorkletNode(r.ctx, "pcm-capture");
  node.port.onmessage = (e) => onChunk(ch, e.data);
  const src = r.ctx.createMediaStreamSource(stream); src.connect(node); src.connect(r.mix); node.connect(r.sink);
  stream.getTracks().forEach((t) => t.addEventListener("ended", () => { if (rec === r && ch === "others" && t.kind === "audio") stopRecording(); }));
}

// Tắt / bật micro của tôi trong lúc ghi (Ghi âm trực tiếp: tạm dừng / tiếp tục)
async function toggleMic() {
  if (!rec) return;
  const r = rec;
  if (!r.streams.me) { // chưa có micro (lúc bắt đầu không chọn "Kèm giọng tôi") → xin quyền và gắn vào
    try { attachSource("me", await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })); }
    catch (e) { return toast(e.name === "NotAllowedError" ? "Chưa được phép dùng micro." : e.message); }
    r.micOn = true;
  } else {
    r.micOn = !r.micOn;
    r.streams.me.getAudioTracks().forEach((t) => (t.enabled = r.micOn));
    if (!r.micOn) for (const seg of r.seg.me.flush()) transcribe(r.session, "me", seg); // xử lý nốt câu đang nói dở
  }
  (r.session.micLog = r.session.micLog || []).push({ t: +((performance.now() - r.t0) / 1000).toFixed(1), on: r.micOn });
  renderRecControls();
  toast(r.mode === "direct" ? (r.micOn ? "Tiếp tục ghi." : "Đã tạm dừng ghi.") : (r.micOn ? "Đã bật micro của bạn." : "Đã tắt micro của bạn — chỉ ghi âm thanh cuộc họp."));
}
function renderRecControls() {
  if (!rec) return;
  const b = $("#micBtn"), direct = rec.mode === "direct", has = !!rec.streams.me;
  b.textContent = direct ? (rec.micOn ? "Tạm dừng ghi" : "Tiếp tục ghi") : !has ? "Bật micro của tôi" : rec.micOn ? "Tắt micro của tôi" : "Bật micro của tôi";
  b.classList.toggle("muted", has && !rec.micOn);
  $("#meters").innerHTML = Object.keys(rec.streams).map((ch) => `<div class="meter"><span>${esc(S && rec.session === S ? S.speakers[ch] : ch)}${ch === "me" && !rec.micOn ? " · tắt" : ""}</span><div class="bar"><i id="lv-${ch}"></i></div></div>`).join("");
}

function onChunk(ch, f32) {
  if (!rec) return;
  let s = 0; for (let i = 0; i < f32.length; i += 4) s += f32[i] * f32[i];
  rec.level[ch] = Math.max(rec.level[ch], Math.min(1, Math.sqrt(s / (f32.length / 4)) * 4));
  for (const seg of rec.seg[ch].feed(f32)) transcribe(rec.session, ch, seg);
}

async function stopRecording() {
  if (!rec) return;
  const r = rec; rec = null; setRecordingUI(false);
  for (const ch in r.seg) for (const seg of r.seg[ch].flush()) transcribe(r.session, ch, seg);
  if (r.mr && r.mr.state !== "inactive") { await new Promise((ok) => { r.mr.onstop = ok; r.mr.stop(); }); }
  await Promise.all(r.audioWrites);
  Object.values(r.streams).forEach((s) => s.getTracks().forEach((t) => t.stop()));
  r.ctx.close();
  try { wakeLock && wakeLock.release(); } catch {} wakeLock = null;
  r.session.duration = (performance.now() - r.t0) / 1000;
  await finishSession(r.session);
}

async function finishSession(sess) {
  sess.status = "processing"; if (sess === S) renderAll();
  updateStatus("Đang xử lý phần còn lại…");
  await idle(sess);
  sess.notes = window.MSNotes.build(sess.title, sess.segments);
  sess.status = "done";
  await DB.put(sess);
  $("#title").value = "";
  if (sess === S) { view = "notes"; renderAll(); }
  renderHistory(); updateStatus(); toast("Đã xong! Biên bản đã được tạo.");
}

// ======================================================================= nhập file
async function importFile(file) {
  if (rec) return toast("Hãy dừng ghi trước khi nhập file.");
  if (file.size > 500e6) return toast("File quá lớn (> 500 MB). Hãy cắt ngắn hoặc chỉ xuất phần âm thanh.");
  updateStatus("Đang giải mã " + file.name + "…");
  let x;
  try {
    const ac = new AudioContext(); const dec = await ac.decodeAudioData(await file.arrayBuffer()); ac.close();
    const off = new OfflineAudioContext(1, Math.ceil(dec.duration * 16000), 16000);
    const src = off.createBufferSource(); src.buffer = dec; src.connect(off.destination); src.start();
    x = (await off.startRendering()).getChannelData(0);
  } catch (e) { updateStatus(); return toast("Không đọc được file này: " + e.message, 6000); }
  if (!$("#title").value.trim()) $("#title").value = file.name.replace(/\.[^.]+$/, "");
  S = newSession("File: " + file.name, { others: "Người nói", me: "Tôi" });
  S.duration = x.length / 16000; view = "tr"; renderAll(); DB.put(S).then(renderHistory);
  const seg = new window.MSSegmenter(), sess = S;
  for (let i = 0; i < x.length; i += 16000) {
    for (const sg of seg.feed(x.slice(i, i + 16000))) transcribe(sess, "others", sg);
    while (Engine.queue > 8) await new Promise((r) => setTimeout(r, 200)); // giữ bộ nhớ ổn định với file dài
  }
  for (const sg of seg.flush()) transcribe(sess, "others", sg);
  await finishSession(sess);
}

// ======================================================================= giao diện
function setRecordingUI(on) {
  $("#startBox").hidden = on; $("#recBox").hidden = !on; $("#fileLbl").hidden = on; $("#orTxt").hidden = on;
  for (const el of document.querySelectorAll("#recCard input")) el.disabled = on;
  if (on) {
    renderRecControls();
    $("#recHint").textContent = isMobile ? "Giữ màn hình mở và không chuyển sang ứng dụng khác: điện thoại sẽ dừng thu âm khi Sổ Họp chạy nền."
      : "Có thể thu nhỏ cửa sổ này, nhưng đừng đóng. Dùng tai nghe để micro không thu lại tiếng loa. Tắt micro ở đây không tắt micro trong Meet/Zoom.";
  } else setRecButtons(true);
}
setInterval(() => {
  if (!rec) return;
  for (const ch in rec.level) { const el = $("#lv-" + ch); if (el) el.style.width = (rec.level[ch] * 100).toFixed(0) + "%"; rec.level[ch] *= 0.5; }
  $("#clock").innerHTML = `<span class="rec-dot"></span>${fmtLong((performance.now() - rec.t0) / 1000)}`;
}, 250);
const fmtLong = (t) => { t = Math.floor(t); const h = Math.floor(t / 3600); return (h ? h + ":" : "") + fmt(t % 3600); };

function renderAll() {
  $("#sTitle").textContent = S ? S.title : "Sổ Họp";
  if (!rec) $("#clock").textContent = S ? `${new Date(S.startedAt).toLocaleString("vi-VN")} · ${S.source}` : "";
  for (const b of document.querySelectorAll(".tabs .t")) b.classList.toggle("on", b.dataset.v === view);
  const done = S && S.status === "done";
  $("#regen").hidden = !(done && view === "notes"); $("#aiBtn").hidden = !(done && view === "notes");
  for (const id of ["#copyBtn", "#dlMd", "#dlTxt"]) $(id).hidden = !done;
  $("#dlAudio").hidden = !(done && S.audioMime);
  view === "tr" ? renderTranscript() : renderNotes();
  renderHistory();
}
const lineHtml = (s) => `<div class="line ${s.channel}" data-k="${s.k}"><span class="t">${fmtLong(s.start)}</span>
  <div><span class="who">${esc(s.speaker)}</span><span class="tx" contenteditable="${S && S.status === "done"}" spellcheck="false">${esc(s.text)}</span>${S && S.lang === "auto" ? `<span class="lg">${s.lang}</span>` : ""}</div></div>`;
function renderTranscript() {
  const v = $("#view");
  if (!S) {
    v.innerHTML = `<div class="empty"><p><b>Cách dùng</b></p><ol>
      <li><b>Chia sẻ trang họp</b> (máy tính): mở cuộc họp Meet/Teams/Zoom ở tab khác → bấm nút → chọn tab đó và bật <b>Chia sẻ âm thanh thẻ</b>. Với ứng dụng Teams/Zoom cài trên máy: chọn <b>Toàn màn hình</b> và bật <b>Chia sẻ âm thanh hệ thống</b>.</li>
      <li><b>Ghi âm trực tiếp</b> (máy tính, điện thoại): thu bằng micro, dành cho họp tại phòng.</li>
      <li>Bấm <b>Dừng &amp; tạo biên bản</b> khi kết thúc. Sửa câu sai nếu cần rồi tải biên bản về.</li></ol>
      <p class="note">Mọi xử lý diễn ra trên thiết bị của bạn, kể cả mô hình AI. Hãy thông báo cho người tham dự rằng cuộc họp đang được ghi lại.</p></div>`;
    return;
  }
  if (!S.segments.length) { v.innerHTML = `<p class="empty">${S.status === "done" ? "Chưa có lời thoại." : "Đang nghe… lời thoại sẽ hiện ở đây vài giây sau khi có người nói."}</p>`; return; }
  v.innerHTML = S.segments.map(lineHtml).join("") + (S.status === "done" ? `<p class="empty" style="padding:12px 0">Bấm vào câu để sửa lỗi nhận dạng, rồi bấm “Tạo lại biên bản”.</p>` : "");
}
function insertLine(seg, i) {
  const v = $("#view");
  if (!v.querySelector(".line")) { renderTranscript(); return; }
  const nearBottom = window.innerHeight + window.scrollY > document.body.scrollHeight - 120;
  const tpl = document.createElement("template"); tpl.innerHTML = lineHtml(seg).trim();
  const lines = v.querySelectorAll(".line");
  i >= lines.length ? lines[lines.length - 1].after(tpl.content) : lines[i].before(tpl.content);
  if (nearBottom) window.scrollTo(0, document.body.scrollHeight);
}
$("#view").addEventListener("focusout", (e) => {
  const el = e.target.closest(".tx"); if (!el || !S) return;
  const k = +el.closest(".line").dataset.k, seg = S.segments.find((x) => x.k === k), t = el.textContent.trim();
  if (seg && seg.text !== t) { seg.text = t; DB.put(S); toast("Đã lưu chỉnh sửa."); }
});
function md(src) {
  const inline = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(^|\s)_(.+?)_(?=\s|$)/g, "$1<i>$2</i>").replace(/`(.+?)`/g, "<code>$1</code>");
  let h = "", list = false, table = false;
  for (const l of src.split("\n")) {
    if (/^\|/.test(l)) { if (/^\|[\s\-:|]+\|$/.test(l)) continue; if (!table) { h += '<div class="scroll"><table>'; table = true; } h += "<tr>" + l.split("|").slice(1, -1).map((c) => `<td>${inline(c.trim())}</td>`).join("") + "</tr>"; continue; }
    if (table) { h += "</table></div>"; table = false; }
    if (/^\s*[-*] /.test(l)) { if (!list) { h += "<ul>"; list = true; } h += `<li>${inline(l.replace(/^\s*[-*] /, ""))}</li>`; continue; }
    if (list) { h += "</ul>"; list = false; }
    const m = l.match(/^(#{1,4}) (.*)/);
    if (m) h += `<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`; else if (l.trim() === "---") h += "<hr>"; else if (l.trim()) h += `<p>${inline(l)}</p>`;
  }
  return h + (list ? "</ul>" : "") + (table ? "</table></div>" : "");
}
function renderNotes() {
  const v = $("#view");
  if (!S) return renderTranscript();
  if (S.status !== "done") { v.innerHTML = `<p class="empty">Biên bản sẽ được tạo khi bạn bấm Dừng.</p>`; return; }
  v.innerHTML = `<div class="md">${md(S.notes)}</div>` + (S.notesAi ? `<hr><div class="md">${md(S.notesAi)}</div>` : "");
}
async function renderHistory() {
  const items = ((await DB.all()) || []).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  $("#hist").innerHTML = items.length ? items.map((s) => `<div class="hi ${S && S.id === s.id ? "sel" : ""}" data-id="${s.id}">
      <div>${esc(s.title)}<small>${new Date(s.startedAt).toLocaleString("vi-VN")} · ${fmtLong(s.duration || 0)} · ${s.segments.length} câu${s.audioMime ? " · có ghi âm" : ""}</small></div>
      <button data-del="${s.id}" title="Xoá phiên này">Xoá</button></div>`).join("")
    : `<p class="opt" style="margin:0">Chưa có phiên nào.</p>`;
}
$("#hist").addEventListener("click", async (e) => {
  const del = e.target.closest("[data-del]");
  if (del) {
    if (rec && rec.session.id === del.dataset.del) return toast("Không thể xoá phiên đang ghi.");
    if (del.dataset.confirm !== "1") { del.dataset.confirm = "1"; del.textContent = "Chắc chưa?"; setTimeout(() => { del.dataset.confirm = ""; del.textContent = "Xoá"; }, 3000); return; }
    await DB.del(del.dataset.del); if (S && S.id === del.dataset.del) S = null; renderAll(); return;
  }
  const it = e.target.closest(".hi"); if (!it) return;
  if (rec && rec.session.id === it.dataset.id) { S = rec.session; view = "tr"; renderAll(); return; }
  const s = await DB.get(it.dataset.id);
  if (s) { if (s.status !== "done") { s.status = "done"; s.notes = s.notes || window.MSNotes.build(s.title, s.segments); DB.put(s); } S = s; view = "notes"; renderAll(); }
});

// ======================================================================= xuất file
const slug = () => (S.title || "cuoc-hop").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
const transcriptText = () => S.segments.map((s) => `[${fmtLong(s.start)}] ${s.speaker}: ${s.text}`).join("\n");
function download(name, blob) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); }
$("#dlMd").onclick = () => download(slug() + ".md", new Blob([S.notes + (S.notesAi ? "\n\n" + S.notesAi : "") + "\n\n## Transcript\n\n" + S.segments.map((s) => `- \`[${fmtLong(s.start)}]\` **${s.speaker}:** ${s.text}`).join("\n") + "\n"], { type: "text/markdown" }));
$("#dlTxt").onclick = () => download(slug() + ".txt", new Blob([transcriptText() + "\n"], { type: "text/plain" }));
$("#dlAudio").onclick = async () => {
  const parts = (await DB.getAudio(S.id)) || [];
  if (!parts.length) return toast("Không tìm thấy bản ghi âm của phiên này.");
  download(slug() + (S.audioMime.includes("mp4") ? ".m4a" : ".webm"), new Blob(parts, { type: S.audioMime.split(";")[0] }));
};
$("#copyBtn").onclick = async () => { try { await navigator.clipboard.writeText(view === "notes" ? S.notes : transcriptText()); toast("Đã sao chép."); } catch { toast("Trình duyệt không cho sao chép."); } };
$("#regen").onclick = () => { S.notes = window.MSNotes.build(S.title, S.segments); DB.put(S); renderAll(); toast("Đã tạo lại biên bản."); };

// ======================================================================= Viết lại biên bản bằng AI: trên máy / trực tuyến / mở ChatGPT
const AI_PROVIDERS = {
  openai:     { name: "OpenAI", base: "https://api.openai.com/v1", models: ["chat-latest", "gpt-6.2-sol", "gpt-6.1-terra", "gpt-6-luna"], key: "https://platform.openai.com/api-keys" },
  gemini:     { name: "Google Gemini", base: "https://generativelanguage.googleapis.com/v1beta/openai", models: ["gemini-3.8-flash", "gemini-3.6-flash"], key: "https://aistudio.google.com/apikey" },
  anthropic:  { name: "Anthropic Claude", base: "https://api.anthropic.com/v1", models: ["claude-haiku-5-5", "claude-sonnet-5-5"], key: "https://console.anthropic.com/settings/keys" },
  openrouter: { name: "OpenRouter", base: "https://openrouter.ai/api/v1", models: ["~openai/gpt-mini-latest", "openrouter/auto"], key: "https://openrouter.ai/keys" },
  custom:     { name: "Tương thích OpenAI", base: "", models: [], key: "" },
};
const LS = { get: (k, d = "") => { try { return localStorage.getItem("sohop." + k) ?? d; } catch { return d; } },
             set: (k, v) => { try { v === null ? localStorage.removeItem("sohop." + k) : localStorage.setItem("sohop." + k, v); } catch {} } };

function aiPrompt(maxChars) {
  const d = new Date(S.startedAt);
  let tr = S.segments.map((x) => `[${fmtLong(x.start)}] ${x.speaker}: ${x.text}`).join("\n");
  let cut = "";
  if (maxChars && tr.length > maxChars) { tr = tr.slice(0, maxChars / 2) + "\n[…lược bớt phần giữa…]\n" + tr.slice(-maxChars / 2); cut = " (đã lược bớt phần giữa)"; }
  const speakers = [...new Set(S.segments.map((x) => x.speaker))].join(", ");
  return {
    system: "Bạn là thư ký cuộc họp chuyên nghiệp, viết biên bản bằng tiếng Việt, rõ ràng, súc tích, chỉ dựa trên nội dung được cung cấp và không bịa thêm.",
    user: `Hãy viết BIÊN BẢN CUỘC HỌP từ transcript dưới đây.

Thông tin:
- Tiêu đề: ${S.title}
- Thời gian: ${d.toLocaleString("vi-VN")}, thời lượng khoảng ${Math.max(1, Math.round((S.duration || S.segments.at(-1)?.end || 0) / 60))} phút
- Nguồn: ${S.source}. Nhãn người nói: ${speakers} ("Tôi" là người ghi biên bản, "Người khác" là âm thanh từ phía các thành viên khác; có thể gồm nhiều người)

Lưu ý: transcript do máy nhận dạng giọng nói tự động tạo ra nên có thể sai chính tả, thiếu dấu câu, viết thường tên riêng, phiên âm sai thuật ngữ tiếng Anh. Hãy hiểu theo ngữ cảnh và sửa các lỗi hiển nhiên; chỗ nào không chắc thì ghi "(chưa rõ)".

Yêu cầu định dạng Markdown:
# Biên bản: <tiêu đề>
## Tóm tắt (3–5 câu)
## Nội dung chính (nhóm theo chủ đề, gạch đầu dòng)
## Quyết định
## Việc cần làm (bảng: | Việc | Người phụ trách | Hạn |; thiếu thông tin ghi "Chưa rõ")
## Câu hỏi / vấn đề còn mở
Mục nào không có thông tin thì ghi "Không có".

Transcript${cut}:
${tr}`,
  };
}
const stripThink = (t) => t.replace(/<think>[\s\S]*?(<\/think>|$)/g, "").trim();
async function saveAi(text, how) {
  S.notesAi = `${stripThink(text)}\n\n---\n_Viết lại bằng AI: ${how} · ${new Date().toLocaleString("vi-VN")}. Nên rà soát lại._\n`;
  await DB.put(S); view = "notes"; renderAll(); $("#dlgAi").close(); toast("Đã lưu biên bản AI vào phiên này.");
}
const streamView = (t) => { $("#view").innerHTML = `<div class="md">${md(stripThink(t))}</div>`; };

// --- 1) Trên máy: Qwen3-0.6B qua Transformers.js (WebGPU; không có thì chạy WASM, chậm hơn)
async function aiLocal() {
  const btn = $("#aiLocalGo"); btn.disabled = true;
  try {
    const T = await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3");
    const device = navigator.gpu ? "webgpu" : "wasm", files = {};
    $("#dlgAi").close(); view = "notes"; renderAll();
    const gen = await T.pipeline("text-generation", "onnx-community/Qwen3-0.6B-ONNX", { dtype: device === "webgpu" ? "q4f16" : "q4", device,
      progress_callback: (p) => { if (p.status === "progress" && p.total) { files[p.file] = [p.loaded, p.total]; const [l, t] = Object.values(files).reduce((a, [x, y]) => [a[0] + x, a[1] + y], [0, 0]); updateStatus(`Đang tải Qwen3-0.6B (một lần): ${MB(l)} / ${MB(t)}`); } } });
    const pr = aiPrompt(6000); let out = "";
    updateStatus(`Đang viết biên bản bằng AI trên máy (${device === "webgpu" ? "GPU" : "CPU, có thể mất vài phút"})…`);
    const streamer = new T.TextStreamer(gen.tokenizer, { skip_prompt: true, skip_special_tokens: true, callback_function: (t) => { out += t; streamView(out); } });
    await gen([{ role: "system", content: pr.system }, { role: "user", content: pr.user + "\n/no_think" }], { max_new_tokens: 900, do_sample: false, streamer });
    await saveAi(out, `Qwen3-0.6B trên thiết bị (${device})`);
  } catch (e) { toast("Không chạy được AI trên máy: " + e.message, 8000); renderAll(); }
  finally { btn.disabled = false; updateStatus(); }
}

// --- 2) Trực tuyến: gọi thẳng API của nhà cung cấp từ trình duyệt bằng khoá của người dùng (có stream)
async function readSSE(res, onData) {
  const reader = res.body.getReader(), dec = new TextDecoder(); let buf = "";
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    buf += dec.decode(value, { stream: true });
    let i; while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (line.startsWith("data:")) { const d = line.slice(5).trim(); if (d && d !== "[DONE]") { try { onData(JSON.parse(d)); } catch {} } }
    }
  }
}
async function aiOnline() {
  const prov = $("#aiProv").value, P = AI_PROVIDERS[prov];
  const base = (prov === "custom" ? $("#aiBase").value.trim() : P.base).replace(/\/+$/, "");
  const model = $("#aiModel").value.trim(), key = $("#aiKey").value.trim();
  if (!base) return toast("Hãy nhập địa chỉ API.");
  if (!model) return toast("Hãy nhập tên mô hình.");
  if (!key && prov !== "custom") return toast("Hãy dán khoá API.");
  LS.set("aiProv", prov); LS.set("aiModel." + prov, model); if (prov === "custom") LS.set("aiBase", base);
  LS.set("aiKey." + prov, $("#aiRemember").checked ? key : null);
  const btn = $("#aiOnlineGo"); btn.disabled = true;
  const pr = aiPrompt(400000); let out = "";
  try {
    updateStatus(`Đang gửi transcript tới ${P.name} (${model})…`);
    let res;
    if (prov === "anthropic") {
      res = await fetch(`${base}/messages`, { method: "POST", headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
        body: JSON.stringify({ model, max_tokens: 4096, stream: true, system: pr.system, messages: [{ role: "user", content: pr.user }] }) });
    } else {
      const headers = { "content-type": "application/json" }; if (key) headers.authorization = "Bearer " + key;
      if (prov === "openrouter") { headers["HTTP-Referer"] = location.origin; headers["X-Title"] = "So Hop"; }
      res = await fetch(`${base}/chat/completions`, { method: "POST", headers,
        body: JSON.stringify({ model, stream: true, messages: [{ role: "system", content: pr.system }, { role: "user", content: pr.user }] }) });
    }
    if (!res.ok) { let m = ""; try { const j = await res.json(); m = j.error?.message || j.error?.type || JSON.stringify(j).slice(0, 200); } catch {} throw new Error(`HTTP ${res.status}${m ? ": " + m : ""}`); }
    $("#dlgAi").close(); view = "notes"; renderAll();
    await readSSE(res, (j) => {
      const t = prov === "anthropic" ? (j.type === "content_block_delta" ? j.delta?.text || "" : "") : j.choices?.[0]?.delta?.content || "";
      if (t) { out += t; streamView(out); }
    });
    if (!out.trim()) throw new Error("Nhà cung cấp không trả về nội dung.");
    await saveAi(out, `${P.name} · ${model}`);
  } catch (e) {
    const cors = e instanceof TypeError ? " (không kết nối được — kiểm tra mạng, địa chỉ API; dịch vụ tự chạy như Ollama cần bật CORS)" : "";
    toast("Lỗi AI trực tuyến: " + e.message + cors, 9000); renderAll();
  } finally { btn.disabled = false; updateStatus(); }
}

// --- 3) Mở ChatGPT / Claude / Gemini với prompt soạn sẵn
const CHAT_URL = { chatgpt: "https://chatgpt.com/", claude: "https://claude.ai/new", gemini: "https://gemini.google.com/app" };
async function openChat(kind) {
  const pr = aiPrompt(0), text = `${pr.system}\n\n${pr.user}`;
  let copied = false; try { await navigator.clipboard.writeText(text); copied = true; } catch {}
  const enc = encodeURIComponent(text);
  let url = CHAT_URL[kind], prefilled = false;
  if (kind !== "gemini" && enc.length < 7000) { url += `?q=${enc}`; prefilled = true; }
  if (kind === "chatgpt" && $("#chatTemp").checked) url += (url.includes("?") ? "&" : "?") + "temporary-chat=true";
  window.open(url, "_blank", "noopener");
  $("#chatInfo").innerHTML = prefilled ? "Đã mở và điền sẵn prompt. Kiểm tra rồi bấm Gửi." + (copied ? " (Prompt cũng đã được sao chép.)" : "")
    : copied ? `<b>${kind === "gemini" ? "Gemini không hỗ trợ điền sẵn qua đường link" : `Prompt dài (${Math.ceil(text.length / 1000)} nghìn ký tự), quá giới hạn đường link`}: prompt đã được sao chép.</b> Trong trang vừa mở, bấm vào ô chat → <b>Ctrl+V</b> (điện thoại: giữ → Dán) → Gửi.`
    : "Trình duyệt không cho sao chép tự động. Bấm “Chỉ sao chép prompt” rồi dán vào trang chat.";
}

function aiSyncUI() {
  const mode = document.querySelector("input[name=aiMode]:checked").value;
  for (const sec of document.querySelectorAll("#dlgAi [data-ai]")) sec.hidden = sec.dataset.ai !== mode;
  const prov = $("#aiProv").value, P = AI_PROVIDERS[prov];
  $("#aiBaseRow").hidden = prov !== "custom";
  $("#aiModels").innerHTML = P.models.map((m) => `<option value="${m}">`).join("");
  $("#aiModel").value = LS.get("aiModel." + prov, P.models[0] || "");
  const k = LS.get("aiKey." + prov); $("#aiKey").value = k; $("#aiRemember").checked = !!k;
  $("#aiKeyHelp").innerHTML = (P.key ? `Lấy khoá tại <a href="${P.key}" target="_blank" rel="noopener">${new URL(P.key).host}</a>. ` : "") +
    "Khoá chỉ được gửi tới nhà cung cấp bạn chọn, không đi qua máy chủ Sổ Họp. Tên mô hình có thể thay đổi theo thời gian; gõ tên khác nếu báo lỗi.";
  if (prov === "custom") $("#aiBase").value = LS.get("aiBase");
  $("#aiLocalInfo").textContent = navigator.gpu ? "Thiết bị có WebGPU: chạy nhanh." : "Thiết bị không có WebGPU: sẽ chạy bằng CPU, chậm (có thể vài phút).";
}
$("#aiBtn").onclick = () => { if (!S || !S.segments.length) return toast("Phiên này chưa có lời thoại."); $("#aiProv").value = LS.get("aiProv", "openai"); aiSyncUI(); $("#chatInfo").textContent = ""; $("#aiPaste").value = ""; $("#dlgAi").showModal(); };
for (const r of document.querySelectorAll("input[name=aiMode]")) r.onchange = aiSyncUI;
$("#aiProv").onchange = aiSyncUI;
$("#aiLocalGo").onclick = aiLocal;
$("#aiOnlineGo").onclick = aiOnline;
for (const b of document.querySelectorAll("[data-chat]")) b.onclick = () => openChat(b.dataset.chat);
$("#copyPrompt").onclick = async () => { const pr = aiPrompt(0); try { await navigator.clipboard.writeText(`${pr.system}\n\n${pr.user}`); toast("Đã sao chép prompt."); } catch { toast("Trình duyệt không cho sao chép."); } };
$("#aiPasteSave").onclick = () => { const t = $("#aiPaste").value.trim(); if (!t) return toast("Chưa có nội dung để lưu."); saveAi(t, "dán từ trang chat AI"); };

// ======================================================================= mục Dữ liệu (xem nơi lưu, dung lượng, xoá)
async function renderData() {
  const body = $("#dataBody"); body.textContent = "Đang tính…";
  const c = await Store.cacheSizes().catch(() => ({ vi: 0, en: 0, runtime: 0, app: 0, llm: 0 }));
  const keys = Object.keys(AI_PROVIDERS).filter((p) => LS.get("aiKey." + p));
  const sessions = (await DB.all()) || [], audio = await DB.audioBytes();
  const histBytes = new Blob([JSON.stringify(sessions)]).size;
  let est = {}; try { est = await navigator.storage.estimate(); } catch {}
  let persisted = false; try { persisted = await navigator.storage.persisted(); } catch {}
  const row = (name, size, act) => `<tr><td>${name}</td><td class="n">${MB(size)}</td><td style="text-align:right">${act || ""}</td></tr>`;
  const origin = location.origin;
  body.innerHTML = `<table class="data">
    ${row("Mô hình tiếng Việt", c.vi, c.vi ? '<button class="btn danger" data-act="del-vi">Xoá</button>' : "chưa tải")}
    ${row("Mô hình tiếng Anh", c.en, c.en ? '<button class="btn danger" data-act="del-en">Xoá</button>' : "chưa tải")}
    ${row("Bộ chạy AI (ONNX Runtime WASM)", c.runtime, c.runtime ? '<button class="btn danger" data-act="del-rt">Xoá</button>' : "")}
    ${row("AI viết biên bản trên máy (Qwen3-0.6B)", c.llm, c.llm ? '<button class="btn danger" data-act="del-llm">Xoá</button>' : "chưa tải")}
    ${row("Ứng dụng (để chạy khi không có mạng)", c.app, "")}
    ${keys.length ? `<tr><td>Khoá API đã lưu: ${keys.map((p) => AI_PROVIDERS[p].name).join(", ")}</td><td class="n">—</td><td style="text-align:right"><button class="btn danger" data-act="del-keys">Xoá</button></td></tr>` : ""}
    ${row(`Lịch sử: ${sessions.length} phiên`, histBytes, sessions.length ? '<button class="btn danger" data-act="del-hist">Xoá tất cả</button>' : "")}
    ${row("Bản ghi âm", audio, audio ? '<button class="btn danger" data-act="del-audio">Xoá</button>' : "")}
    </table>
    <p class="opt" style="display:block">Trình duyệt báo trang này đang dùng ${MB(est.usage || 0)}${est.quota ? ` / cho phép ${est.quota > 5e9 ? ">5 GB" : MB(est.quota)}` : ""}.
    ${persisted ? "Đã bật lưu trữ bền vững (trình duyệt không tự xoá khi thiếu chỗ)." : "Trình duyệt có thể tự dọn dữ liệu khi máy thiếu chỗ. Hãy cài Sổ Họp vào màn hình chính để giữ dữ liệu bền hơn."}</p>
    <p><button class="btn danger" data-act="del-all">Xoá toàn bộ dữ liệu của Sổ Họp trên thiết bị này</button></p>
    <details><summary><b>Dữ liệu nằm ở đâu?</b></summary>
      <p>Không có file nào được tải vào thư mục Tải xuống. Mọi thứ nằm trong vùng lưu trữ riêng mà trình duyệt cấp cho <code class="path">${esc(origin)}</code>:</p>
      <ul>
        <li><b>Mô hình, bộ chạy AI</b>: Cache Storage, tên <code class="path">${MODEL_CACHE}</code>. Ứng dụng offline: <code class="path">sohop-app-…</code>.</li>
        <li><b>Lịch sử, bản ghi âm</b>: IndexedDB, tên <code class="path">${DB_NAME}</code>.</li>
        <li><b>AI viết biên bản trên máy</b> (nếu đã dùng): Cache Storage <code class="path">transformers-cache</code>.</li>
        <li><b>Khoá API</b> (chỉ khi bạn chọn "Nhớ khoá"): Local Storage của trang, mục <code class="path">sohop.aiKey.*</code>.</li>
      </ul>
      <p>Thư mục vật lý (chỉ để tham khảo, nên xoá bằng nút ở trên hoặc trong cài đặt trình duyệt):</p>
      <ul>
        <li>Chrome trên Windows: <code class="path">%LOCALAPPDATA%\\Google\\Chrome\\User Data\\Default\\Service Worker\\CacheStorage</code> và <code class="path">…\\Default\\IndexedDB</code> (Edge: <code class="path">%LOCALAPPDATA%\\Microsoft\\Edge\\User Data\\Default\\…</code>).</li>
        <li>Chrome trên macOS: <code class="path">~/Library/Application Support/Google/Chrome/Default/Service Worker/CacheStorage</code>.</li>
        <li>Android: Cài đặt Chrome → Cài đặt trang web → Tất cả trang web → ${esc(location.host || "trang này")} → Xoá. Nếu đã cài ứng dụng: gỡ ứng dụng.</li>
        <li>iPhone/iPad: xoá biểu tượng Sổ Họp trên màn hình chính sẽ xoá luôn dữ liệu của nó. Nếu dùng trong Safari: Cài đặt → Ứng dụng → Safari → Nâng cao → Dữ liệu trang web.</li>
        <li>Mọi trình duyệt máy tính: biểu tượng ổ khoá trên thanh địa chỉ → Cài đặt trang web → Xoá dữ liệu.</li>
      </ul></details>`;
}
$("#dataBody").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-act]"); if (!b) return;
  if (rec) return toast("Hãy dừng ghi trước.");
  if (b.dataset.confirm !== "1") { b.dataset.confirm = "1"; const t = b.textContent; b.textContent = "Bấm lần nữa để xác nhận"; setTimeout(() => { b.dataset.confirm = ""; b.textContent = t; }, 3500); return; }
  const a = b.dataset.act;
  if (a === "del-vi" || a === "del-en") { const l = a.slice(4); await Store.removeModel(l); await Engine.unload(l); }
  if (a === "del-llm") { await caches.delete("transformers-cache"); }
  if (a === "del-keys") { for (const p of Object.keys(AI_PROVIDERS)) LS.set("aiKey." + p, null); }
  if (a === "del-rt") { const c = await caches.open(MODEL_CACHE); await c.delete(RUNTIME_URL); }
  if (a === "del-hist") { await DB.clearAll(); S = null; }
  if (a === "del-audio") { await DB.tx("audio", "readwrite", (st) => st.clear()); }
  if (a === "del-all") {
    for (const k of await caches.keys()) await caches.delete(k);
    try { DB.db && DB.db.close(); } catch {} await new Promise((ok) => { const r = indexedDB.deleteDatabase(DB_NAME); r.onsuccess = r.onerror = r.onblocked = ok; });
    try { localStorage.clear(); } catch {}
    for (const r of (await navigator.serviceWorker?.getRegistrations?.()) || []) await r.unregister();
    toast("Đã xoá toàn bộ dữ liệu. Trang sẽ tải lại."); setTimeout(() => location.reload(), 1200); return;
  }
  toast("Đã xoá."); renderAll(); renderData(); prepare();
});
$("#dataBtn").onclick = () => { $("#dlgData").showModal(); renderData(); };

// ======================================================================= PWA: cài đặt & chạy offline
let installEvt = null;
const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; $("#installNow").hidden = false; });
window.addEventListener("appinstalled", () => { $("#installBtn").hidden = true; toast("Đã cài Sổ Họp."); });
$("#installBtn").onclick = () => { $("#dlgInstall").showModal(); };
$("#installPrompt").onclick = async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; $("#installNow").hidden = true; $("#dlgInstall").close(); };
for (const b of document.querySelectorAll("[data-close]")) b.onclick = () => b.closest("dialog").close();
if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});

// ======================================================================= khởi động
$("#shareBtn").onclick = () => startRecording("share");
$("#directBtn").onclick = () => startRecording("direct");
$("#stopBtn").onclick = () => stopRecording();
$("#micBtn").onclick = () => toggleMic();
$("#fileIn").onchange = (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) importFile(f); };
for (const b of document.querySelectorAll(".tabs .t")) b.onclick = () => { view = b.dataset.v; renderAll(); };
for (const r of document.querySelectorAll("input[name=lang]")) r.onchange = () => { try { localStorage.setItem("sohop.lang", lang()); } catch {} prepare(); };
for (const id of ["withMic", "keepAudio"]) $("#" + id).onchange = () => { try { localStorage.setItem("sohop." + id, $("#" + id).checked ? "1" : "0"); } catch {} };
window.addEventListener("beforeunload", (e) => { if (rec) { e.preventDefault(); e.returnValue = ""; } });

(async () => {
  if (standalone()) $("#installBtn").hidden = true;
  try {
    const l = localStorage.getItem("sohop.lang"); if (l) document.querySelector(`input[name=lang][value=${l}]`).checked = true;
    for (const id of ["withMic", "keepAudio"]) { const v = localStorage.getItem("sohop." + id); if (v) $("#" + id).checked = v === "1"; }
  } catch {}
  await DB.open(); renderAll(); setRecButtons(false);
  if (location.protocol === "file:") { updateStatus("⚠ Hãy mở Sổ Họp qua địa chỉ web (https://…), không mở trực tiếp file."); return; }
  updateStatus("Đang khởi động…");
  try { await prepare(); } catch (e) { updateStatus("⚠ " + e.message); console.error(e); }
})();
window.SoHop = { toggleMic, Engine, Store, DB, checkDevice, get S() { return S; }, get rec() { return rec; }, startRecording, stopRecording, importFile, transcribe, finishSession, newSession, idle, setS: (s) => { S = s; }, version: APP_VERSION };
}
