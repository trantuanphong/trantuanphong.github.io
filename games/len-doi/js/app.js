(() => {
  "use strict";
  const CFG = self.LD_CONFIG || {};
  const app = document.getElementById("app");
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const fontsReady = document.fonts ? document.fonts.ready.catch(() => {}) : Promise.resolve();
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));
  const DEBUG_DATE = !self.LD_CONFIG?.GRADER_URL && /[?&]ngay=(\d{4}-\d{2}-\d{2})/.exec(location.search)?.[1]; // chỉ để thử sự kiện ở chế độ thử
  const now = () => (DEBUG_DATE ? new Date(DEBUG_DATE + "T12:00:00+07:00") : new Date());
  const today = (d = now()) => d.toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
  function currentEvent() { const [y, m, d] = today().split("-").map(Number); return LDLunar.eventOn(y, m, d); }
  const weekKey = (d = new Date()) => { const t = new Date(d); t.setHours(0, 0, 0, 0); t.setDate(t.getDate() + 3 - ((t.getDay() + 6) % 7)); const w1 = new Date(t.getFullYear(), 0, 4); return t.getFullYear() + "-W" + (1 + Math.round(((t - w1) / 864e5 - 3 + ((w1.getDay() + 6) % 7)) / 7)); };
  const DEMO = !CFG.GRADER_URL;

  // ------------------------------------------------------------ hằng số trò chơi
  const DOI = [
    { name: "Nhà mình", desc: "Bố mẹ, anh chị em, ông bà" },
    { name: "Bên nội", desc: "Bác, chú, cô, cháu" },
    { name: "Bên ngoại", desc: "Cậu, dì, bác bên ngoại" },
    { name: "Dâu rể", desc: "Thím, mợ, chú/dượng, dâu, rể" },
    { name: "Vai vế", desc: "Anh chị em họ, bẫy tuổi" },
    { name: "Bốn đời", desc: "Cụ, kỵ, chắt, chút, chít" },
    { name: "Ông chú, bà cô", desc: "Họ hàng bậc ông bà" },
    { name: "Bên chồng, bên vợ", desc: "Bố chồng, em vợ, thông gia" },
    { name: "Gia phả Hán-Việt", desc: "Bá phụ, đường huynh, tằng tôn" },
  ];
  const OWN_GOLD = new Set([1, 2, 3, 4, 5, 8]); // các Đời có câu kiểm chứng riêng → cần ≥ 70% đúng
  const TITLES = [[30, "Bậc cao niên"], [25, "Thủ từ"], [20, "Tộc trưởng"], [15, "Trưởng họ"], [10, "Trưởng chi"], [7, "Con trưởng"], [4, "Con thứ"], [1, "Cháu chắt"]];
  const UNLOCK = { daily: 4, speed: 7, friends: 15, giapha: 20 };
  const SRS_DAYS = [0, 1, 2, 4, 8, 16];
  const REVIEW_MIN_CARDS = 10;
  const xpFor = (L) => (L <= 1 ? 0 : Math.round(80 * Math.pow(L - 1, 1.6)));
  const levelOf = (xp) => { let L = 1; while (xp >= xpFor(L + 1)) L++; return L; };
  const titleOf = (L) => TITLES.find(([n]) => L >= n)[1];
  // 34 tỉnh, thành phố từ 01/7/2025 (Nghị quyết 202/2025/QH15), xếp từ Bắc vào Nam; ghi chú = các tỉnh cũ đã nhập vào
  const PROVINCES_34 = [["Hà Nội"], ["Tuyên Quang", "Hà Giang"], ["Lào Cai", "Yên Bái"], ["Thái Nguyên", "Bắc Kạn"], ["Phú Thọ", "Vĩnh Phúc, Hòa Bình"],
    ["Bắc Ninh", "Bắc Giang"], ["Hưng Yên", "Thái Bình"], ["Hải Phòng", "Hải Dương"], ["Ninh Bình", "Hà Nam, Nam Định"], ["Quảng Ninh"], ["Cao Bằng"], ["Lạng Sơn"],
    ["Điện Biên"], ["Lai Châu"], ["Sơn La"], ["Thanh Hóa"], ["Nghệ An"], ["Hà Tĩnh"], ["Quảng Trị", "Quảng Bình"], ["Huế"], ["Đà Nẵng", "Quảng Nam"],
    ["Quảng Ngãi", "Kon Tum"], ["Gia Lai", "Bình Định"], ["Đắk Lắk", "Phú Yên"], ["Khánh Hòa", "Ninh Thuận"], ["Lâm Đồng", "Đắk Nông, Bình Thuận"],
    ["TP. Hồ Chí Minh", "Bình Dương, Bà Rịa – Vũng Tàu"], ["Đồng Nai", "Bình Phước"], ["Tây Ninh", "Long An"], ["Cần Thơ", "Sóc Trăng, Hậu Giang"],
    ["Vĩnh Long", "Bến Tre, Trà Vinh"], ["Đồng Tháp", "Tiền Giang"], ["Cà Mau", "Bạc Liêu"], ["An Giang", "Kiên Giang"]];
  const PROVINCES = [...PROVINCES_34.map(([n]) => n), "Nước ngoài"];
  const provLabel = (n) => { const x = PROVINCES_34.find(([a]) => a === n); return x && x[1] ? `${n} (gồm ${x[1]} cũ)` : n; };
  const AGES = ["Dưới 18", "18–24", "25–34", "35–49", "50–64", "65+"];

  // ------------------------------------------------------------ trạng thái (localStorage)
  const KEY = "ld_state_v1";
  const fresh = () => ({
    player: null, settings: { big: false, contrast: false, sound: false, reduce: false, theme: "auto" },
    xp: 0, progress: {}, exposure: {}, seen: {}, cards: {}, info: {}, rt: [], answered: 0,
    daily: { last: null, streak: 0, freezeWeek: null, doneToday: null }, speedBest: [], history: [], queue: [], tooFastRun: 0,
    theta: 1.1, server: null, srs: {}, challenges: [], pendingChallenge: null, events: {}, badges: {}, hall: false, feedback: {},
    reminder: { time: "20:00" },
  });
  let S;
  try { S = Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY) || "null") || {}); } catch (e) { S = fresh(); }
  (function migrateProfile() { // hồ sơ khai theo tên tỉnh cũ → tên sau sáp nhập
    const pr = S.player?.profile; if (!pr) return;
    for (const k of ["grew_up_province", "father_province", "mother_province", "current_province"]) if (pr[k]) pr[k] = LDSelect.newProvince(pr[k]);
    if (pr.years_in_north) delete pr.years_in_north;
  })();
  let saveT = 0;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }, 50); };
  const saveNow = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
  const prog = (L) => (S.progress[L] ||= { stages: {}, goldSeen: 0, goldCorrect: 0, done: false });

  function applySettings() {
    const r = document.documentElement, s = S.settings;
    r.classList.toggle("big", !!s.big); r.classList.toggle("contrast", !!s.contrast); r.classList.toggle("reduce-motion", !!s.reduce);
    r.classList.toggle("dark", s.theme === "dark"); r.classList.toggle("light", s.theme === "light");
    self.LD_SOUND = !!s.sound;
    const dark = s.theme === "dark" || (s.theme === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
    $('meta[name="theme-color"]').setAttribute("content", dark ? "#0e1416" : "#6e1d14");
  }
  const device = () => { const w = Math.min(screen.width, screen.height), coarse = matchMedia("(pointer:coarse)").matches; return !coarse ? "desktop" : w >= 600 ? "tablet" : "phone"; };

  // ------------------------------------------------------------ ngân hàng câu
  let BANK = null; const BY_C = {}; const ITEM = {};
  async function loadBank() {
    const r = await fetch("data/bank.json");
    BANK = await r.json();
    for (const it of BANK.items) { (BY_C[it.c] ||= []).push(it); ITEM[it.id] = it; }
  }
  const conceptsWhere = (fn) => Object.entries(BANK.concepts).filter(([c, m]) => fn(m, c)).map(([c]) => c);

  // ------------------------------------------------------------ chọn câu (mục 6.2) — js/select.js
  const shuffle = LDSelect.shuffle;
  function selCtx(extra = {}) {
    const srv = S.server || {};
    return Object.assign({ bank: BANK, byC: BY_C, exposure: S.exposure, seen: S.seen, theta: S.theta ?? 1.1,
      server: { closed: Object.fromEntries((srv.closed || []).map((id) => [id, 1])), n: srv.n || {}, p: srv.p || {}, cells: srv.cells || {} },
      rnd: Math.random, maxL: Math.max(...[1, 2, 3, 4, 5, 6, 7, 8, 9].filter(doiUnlocked)), cell: LDSelect.cellOf(S.player?.profile) }, extra);
  }
  function selectRound(mode, level, stage, extra = {}) {
    const ctx = selCtx(extra);
    if (mode === "daily") ctx.rnd = LDSelect.mulberry(today() + (S.player?.id || ""));
    return LDSelect.selectRound(ctx, mode, level, stage);
  }
  function setServerState(st) { if (st && st.closed) { S.server = { closed: st.closed, n: st.n || {}, p: st.p || {}, cells: st.cells || {}, at: Date.now() }; save(); } }

  // ------------------------------------------------------------ gọi máy chấm (hoặc máy chấm thử)
  async function api(action, body = {}) {
    if (DEMO) { await loadDemo(); return self.LDLocalGrader.call(action, body); }
    const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 30000);
    try {
      const r = await fetch(CFG.GRADER_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action, ...body }), redirect: "follow", signal: ctl.signal });
      return await r.json();
    } finally { clearTimeout(to); }
  }
  async function refreshServerState(force) {
    if (!force && S.server?.at && Date.now() - S.server.at < 10 * 60e3) return;
    try { const j = await api("state"); if (j.ok) setServerState(j.state); } catch (e) {}
  }

  // ------------------------------------------------------------ mở khóa
  function doiDone(L) { return !!S.progress[L]?.done; }
  function doiUnlocked(L) { if (L === 1) return true; if (L <= 5) return doiDone(L - 1); return doiDone(5); }
  function stageUnlocked(L, s) { return doiUnlocked(L) && (s === 1 || !!prog(L).stages[s - 1]?.passed); }
  function doiAcc(L) { const p = prog(L); return p.goldSeen ? p.goldCorrect / p.goldSeen : null; }
  const builtParts = () => Object.values(S.progress).filter((p) => p.done).length;
  const level = () => levelOf(S.xp);

  // ------------------------------------------------------------ điều hướng
  let current = null;
  function go(name, params = {}, { replace = false } = {}) {
    current = { name, params };
    const st = { name: ["play", "grading"].includes(name) ? "home" : name, params: name === "result" ? {} : params };
    try { replace ? history.replaceState(st, "") : history.pushState(st, ""); } catch (e) {}
    render();
  }
  addEventListener("popstate", (e) => {
    if (R && current?.name === "play") { history.pushState({ name: "play" }, ""); confirmExit(); return; }
    const st = e.state || { name: "home" };
    current = { name: st.name === "result" ? "home" : st.name, params: st.params || {} };
    render();
  });
  function render() {
    closeSheet();
    const n = current?.name || "home";
    const fn = SCREENS[n] || SCREENS.home;
    fn(current?.params || {});
    window.scrollTo(0, 0);
  }

  function toast(msg, ms = 3200) {
    const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; t.style.animationDuration = ms + "ms";
    document.body.appendChild(t); setTimeout(() => t.remove(), ms);
  }
  function sheet(html, { onClose } = {}) {
    closeSheet();
    const bg = document.createElement("div"); bg.className = "sheet-bg"; bg.id = "sheetbg";
    const sh = document.createElement("div"); sh.className = "sheet"; sh.id = "sheet"; sh.setAttribute("role", "dialog"); sh.setAttribute("aria-modal", "true");
    sh.innerHTML = `<div class="grab"></div>${html}`;
    bg.onclick = () => { closeSheet(); onClose && onClose(); };
    document.body.append(bg, sh);
    setTimeout(() => { const f = sh.querySelector("input,button:not(.ghost)"); f && f.focus({ preventScroll: true }); }, 60);
    return sh;
  }
  function closeSheet() { $("#sheet")?.remove(); $("#sheetbg")?.remove(); }

  // ------------------------------------------------------------ biểu tượng nhỏ
  const incenseIcon = (lit = true) => `<svg width="22" height="30" viewBox="0 0 22 30" aria-hidden="true"><rect x="9.5" y="8" width="3" height="20" rx="1" fill="${lit ? "#8a5a2b" : "#6b5a4a"}"/>${lit ? '<circle cx="11" cy="7" r="2.6" fill="#ff8a3d"/><circle cx="11" cy="7" r="5" fill="#ffb45a" opacity=".35"/><path d="M11 4c-3-2 3-3 0-6" stroke="#cfc6b8" fill="none" stroke-width="1.2"/>' : ""}</svg>`;
  const starSvg = `<svg viewBox="0 0 24 24"><path class="s" d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/></svg>`;
  const starsTxt = (n) => "★".repeat(n) + "☆".repeat(3 - n);

  // ============================================================ SCREENS
  const SCREENS = {};

  // ---------- lần đầu: chào mừng
  SCREENS.welcome = () => {
    app.innerHTML = `<div class="screen" style="gap:14px">
      <div class="logo" style="justify-content:center;margin-top:8px"><div class="seal-mark">LÊN<br>ĐỜI</div><div><h1>Lên Đời</h1><div class="muted small">Bạn có gọi đúng họ hàng không?</div></div></div>
      <div class="hero">${LDFX.temple(9, -1)}</div>
      <p style="text-align:center;margin:0">Nhìn sơ đồ gia đình, chọn cách gọi người được đánh dấu.<br><b>10 câu · 2 phút</b> mỗi chặng, 9 Đời để dựng xong nhà thờ họ.</p>
      <div class="notice">Thông tin hồ sơ bạn cung cấp và dữ liệu khi chơi được thu thập để vận hành trò chơi, và có thể phục vụ các nghiên cứu khoa học nhằm nâng cao trải nghiệm. Không thu tên, số điện thoại, email; bạn có thể xóa dữ liệu bất cứ lúc nào trong Cài đặt.</div>
      <div class="card" style="padding:4px 16px">
        <label class="toggle"><span><b>Chữ lớn</b><br><span class="small muted">Dễ đọc hơn cho ông bà, bố mẹ</span></span><input type="checkbox" data-set="big" ${S.settings.big ? "checked" : ""}></label>
        <label class="toggle" style="border:0"><span><b>Tương phản cao</b></span><input type="checkbox" data-set="contrast" ${S.settings.contrast ? "checked" : ""}></label>
      </div>
      <div class="spacer"></div>
      <button class="btn seal block" id="go">Đồng ý & bắt đầu</button>
      <button class="btn ghost block small" id="noStore" style="min-height:40px">Chơi mà không lưu dữ liệu</button>
    </div>`;
    bindSettingToggles();
    $("#go").onclick = () => { S._consent = "research"; go("profile"); };
    $("#noStore").onclick = () => { S._consent = "play_only"; go("profile"); };
  };
  function bindSettingToggles() {
    $$("[data-set]").forEach((el) => el.addEventListener("change", () => { S.settings[el.dataset.set] = el.checked; applySettings(); save(); }));
  }

  SCREENS.consent = () => go("welcome", {}, { replace: true }); // màn cũ — đã gộp vào màn chào

  SCREENS.profile = ({ edit } = {}) => {
    const pr = S.player?.profile || {};
    const seg = (name, vals, cur) => `<div class="seg" data-seg="${name}">${vals.map((v) => `<button type="button" aria-pressed="${cur === v}" data-v="${esc(v)}">${esc(v)}</button>`).join("")}</div>`;
    const sel = (name, cur) => `<select data-sel="${name}"><option value="">— Không khai —</option>${PROVINCES.map((p) => `<option value="${esc(p)}" ${cur === p ? "selected" : ""}>${esc(provLabel(p))}</option>`).join("")}</select>`;
    app.innerHTML = `<div class="screen" style="gap:6px">
      <div class="topbar"><button class="icon-btn" onclick="history.back()" aria-label="Quay lại">←</button><h2>${edit ? "Hồ sơ của bạn" : "Một chút về bạn"}</h2></div>
      <div class="field"><label>Bạn thuộc nhóm tuổi nào? <span class="muted small">(bắt buộc)</span></label>${seg("age_group", AGES, pr.age_group)}</div>
      <details class="more-profile" ${edit ? "open" : ""}><summary>Thêm thông tin (tùy chọn) ›</summary>
        <div class="field"><label>Giới</label>${seg("gender", ["Nam", "Nữ", "Khác"], pr.gender)}</div>
        <div class="field"><label>Tỉnh/thành nơi bạn lớn lên</label>${sel("grew_up_province", pr.grew_up_province)}<span class="small muted">Theo 34 tỉnh, thành từ 01/7/2025 — ví dụ Nam Định cũ nay thuộc Ninh Bình.</span></div>
        <div class="field"><label>Tỉnh/thành bạn đang sống</label>${sel("current_province", pr.current_province)}</div>
        <div class="field"><label>Quê cha</label>${sel("father_province", pr.father_province)}</div>
        <div class="field"><label>Quê mẹ</label>${sel("mother_province", pr.mother_province)}</div>
        <div class="field"><label>Bạn đã sống ở nơi hiện tại bao lâu?</label>${seg("years_current", ["Dưới 5 năm", "5–14 năm", "15 năm trở lên", "Từ nhỏ đến giờ"], pr.years_current)}</div>
        <div class="field"><label>Nhà bạn có gia phả không?</label>${seg("has_giapha", ["Có", "Không", "Không rõ"], pr.has_giapha)}</div>
      </details>
      <p class="small muted" id="minor" style="display:none"></p>
      <div class="spacer"></div>
      <button class="btn seal block" id="go" ${pr.age_group ? "" : "disabled"}>${edit ? "Lưu" : "Vào nhà thờ họ"}</button>
    </div>`;
    const prof = { ...pr };
    $$("[data-seg]").forEach((g) => g.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      const name = g.dataset.seg; prof[name] = prof[name] === b.dataset.v && name !== "age_group" ? "" : b.dataset.v;
      $$("button", g).forEach((x) => x.setAttribute("aria-pressed", x.dataset.v === prof[name]));
      $("#go").disabled = !prof.age_group;
      $("#minor").style.display = prof.age_group === "Dưới 18" ? "block" : "none";
    }));
    $$("[data-sel]").forEach((s) => s.addEventListener("change", () => { prof[s.dataset.sel] = s.value; }));
    $("#go").onclick = () => {
      if (!S.player) S.player = { id: uuid(), created: new Date().toISOString(), consent: S._consent || "research", consent_version: CFG.CONSENT_VERSION };
      S.player.profile = prof;
      S.player.research_eligible = prof.age_group !== "Dưới 18";
      delete S._consent; saveNow();
      if (edit) { toast("Đã lưu hồ sơ"); history.back(); } else { go("home", {}, { replace: true }); if (S.pendingChallenge) setTimeout(() => openChallenge(S.pendingChallenge), 400); }
    };
  };

  // ---------- màn chính
  SCREENS.home = () => {
    if (!S.player) return go("welcome", {}, { replace: true });
    const ev = currentEvent();
    const L = level(), xp = S.xp, a = xpFor(L), b = xpFor(L + 1), pct = Math.round((100 * (xp - a)) / (b - a));
    const built = builtParts(), C = 2 * Math.PI * 25;
    const dailyDone = S.daily.doneToday === today();
    const curDoi = DOI.findIndex((_, i) => doiUnlocked(i + 1) && !doiDone(i + 1)) + 1 || 9;
    const nCards = Object.keys(S.cards).length, nAll = Object.keys(BANK.concepts).length - 1;
    const mode = (id, ic, title, sub, lockLv) => {
      const locked = lockLv && L < lockLv;
      return `<button class="mode ${locked ? "locked" : ""}" data-mode="${id}" ${locked ? `data-lock="Cấp ${lockLv}"` : ""}><span class="ic">${ic}</span><b>${title}</b><span class="sub">${sub}</span></button>`;
    };
    app.innerHTML = `<div class="screen">
      <div class="row"><div class="logo"><div class="seal-mark" style="width:38px;height:38px;font-size:12px">LÊN<br>ĐỜI</div><h1 style="font-size:1.25em">Lên Đời</h1></div><div class="spacer"></div>
        ${S.settings.hideLb ? "" : `<button class="icon-btn" data-go="leaderboard" aria-label="Bảng xếp hạng">🏆</button>`}<button class="icon-btn" data-go="cards" aria-label="Bộ thẻ">🀄</button><button class="icon-btn" data-go="settings" aria-label="Cài đặt">⚙️</button></div>
      ${DEMO ? `<div class="demo-banner">⚠️ <b>Chế độ thử</b>: chưa nối máy chấm, điểm được chấm ngay trên máy và không gửi dữ liệu.</div>` : ""}
      <div class="hero ${L >= 25 ? "grand" : ""} ${ev ? "ev ev-" + ev.key : ""}">${LDFX.temple(built)}<span class="chip gold badge-doi">Nhà thờ họ ${built}/9</span>${ev || L >= 25 ? petals(ev ? ev.key : "grand") : ""}</div>
      <div class="player-strip">
        <div class="lvl-ring ${L >= 10 ? "frame" : ""}" title="${L >= 10 ? "Khung chi trưởng" : ""}"><svg viewBox="0 0 58 58"><circle class="bg" cx="29" cy="29" r="25"/><circle class="fg" cx="29" cy="29" r="25" stroke-dasharray="${C}" stroke-dashoffset="${C}" id="ringfg"/></svg><b>${L}</b></div>
        <div><div class="title-name">${titleOf(L)}${L >= 25 ? ` <span class="chip gold" title="Huy hiệu vàng">✦</span>` : ""}${S.badges.local_keeper ? ` <span class="chip" title="Người giữ tiếng địa phương">🗣️ ${S.badges.local_keeper}</span>` : ""}</div><div class="small muted">${xp.toLocaleString("vi")} / ${b.toLocaleString("vi")} XP</div><div class="xpbar"><i style="width:0" id="xpfill"></i></div></div>
        <div class="streak" title="Chuỗi ngày"><span class="ic">${incenseIcon(S.daily.streak > 0)}</span>${S.daily.streak}<div class="small muted" style="font-weight:500">ngày</div></div>
      </div>
      <div class="modes">
        ${ev ? eventTile(ev) : ""}
        <button class="mode big" data-mode="journey"><span class="ic">🏮</span><b>Hành trình 9 Đời</b><span class="sub">Đang ở Đời ${curDoi} · ${esc(DOI[curDoi - 1].name)}</span></button>
        ${mode("daily", dailyDone ? "✅" : "📜", "Câu đố hằng ngày", dailyDone ? "Hôm nay đã xong" : "5 câu · giữ chuỗi ngày", UNLOCK.daily)}
        ${mode("speed", "⏱️", "Tốc chiến 60 giây", S.speedBest[0] ? `Kỷ lục ${S.speedBest[0].score} điểm` : "Chỉ câu có đáp án", UNLOCK.speed)}
        ${mode("cards", "🀄", "Bộ thẻ danh xưng", `${nCards}/${nAll} thẻ`, 0)}
        ${mode("share", "📣", "Khoe thành tích", "Thẻ ảnh cho Zalo, Facebook", 0)}
        ${reviewTile()}
        ${mode("friends", "🤝", "Đố bạn bè", S.challenges.length ? `${S.challenges.length} bộ đã gửi` : "5 câu · gửi link thách", UNLOCK.friends)}
        ${mode("giapha", "📖", "Sổ gia phả nhà tôi", "Dựng cây, tra cách xưng hô", UNLOCK.giapha)}
      </div>
      ${S.queue.length ? `<div class="pending">⏳ <span>${S.queue.length} ván đang chờ gửi lên máy chấm — sẽ tự gửi khi có mạng.</span><div class="spacer"></div><button class="btn ghost" id="retry" style="min-height:36px">Gửi lại</button></div>` : ""}
      <p class="small muted" style="text-align:center;margin-top:18px">Mã người chơi ẩn danh: ${esc(S.player.id.slice(0, 8).toUpperCase())} · ${S.player.consent === "research" ? "đang lưu tiến trình" : "không lưu dữ liệu"}</p>
      ${installEvt ? `<button class="btn block" id="install">📲 Cài “Lên Đời” vào màn hình chính</button>` : ""}
    </div>`;
    requestAnimationFrame(() => { $("#ringfg").style.strokeDashoffset = C * (1 - pct / 100); $("#xpfill").style.width = pct + "%"; });
    app.onclick = (e) => {
      const g = e.target.closest("[data-go]"); if (g) return go(g.dataset.go);
      const m = e.target.closest("[data-mode]"); if (!m) return;
      if (m.classList.contains("locked")) return toast(m.dataset.lock.startsWith("Cấp") ? `Mở khóa ở ${m.dataset.lock.toLowerCase()}. Chơi Hành trình để lên cấp nhé!` : `Mở khóa khi có ${m.dataset.lock}.`);
      const id = m.dataset.mode;
      if (id === "journey") go("map");
      else if (id === "daily") { if (dailyDone) toast("Hôm nay bạn đã giữ nhang rồi. Hẹn mai nhé!"); else startRound("daily", 0, 0); }
      else if (id === "speed") startRound("speed", 0, 0);
      else if (id === "cards") go("cards");
      else if (id === "share") share();
      else if (id === "review") openReview();
      else if (id === "event") openEvent(ev);
      else if (id === "friends") openFriends();
      else if (id === "giapha") go("giapha");
    };
    $("#retry") && ($("#retry").onclick = (e) => { e.stopPropagation(); flushQueue(true); });
    $("#install") && ($("#install").onclick = async (e) => { e.stopPropagation(); installEvt.prompt(); await installEvt.userChoice; installEvt = null; render(); });
  };

  async function share() {
    const L = level();
    const accs = Object.values(S.progress).filter((p) => p.goldSeen).reduce((a, p) => [a[0] + p.goldCorrect, a[1] + p.goldSeen], [0, 0]);
    const doi = Math.max(1, ...DOI.map((_, i) => (doiDone(i + 1) ? i + 2 : 1)).filter((x) => x <= 9));
    const r = await LDFX.shareCard({ level: L, title: titleOf(L), doi, accuracy: accs[1] ? accs[0] / accs[1] : null, url: location.href.split("#")[0] });
    if (r === "downloaded") toast("Đã lưu ảnh — gửi lên Zalo hoặc Facebook nhé!");
  }

  // ---------- bản đồ hành trình
  SCREENS.map = () => {
    const cur = DOI.findIndex((_, i) => doiUnlocked(i + 1) && !doiDone(i + 1)) + 1;
    app.innerHTML = `<div class="screen">
      <div class="topbar"><button class="icon-btn" data-back aria-label="Về nhà">←</button><h2>Hành trình 9 Đời</h2><span class="chip gold">${builtParts()}/9 ✦</span></div>
      <div class="map" id="map">
        <svg class="map-path" id="mpath"></svg>
        ${DOI.map((d, i) => {
          const L = i + 1, p = prog(L), stars = Object.values(p.stages).reduce((s, x) => s + (x.stars || 0), 0);
          const cls = doiDone(L) ? "done" : !doiUnlocked(L) ? "locked" : L === cur ? "current" : "";
          return `<button class="doi ${cls}" data-doi="${L}" style="animation-delay:${i * 50}ms"><span class="medal">${doiDone(L) ? "✓" : L}</span>
            <span><b>Đời ${L} · ${esc(d.name)}</b><span class="small muted">${esc(d.desc)}</span><br><span class="stars">★</span> <span class="small muted">${stars}/18 sao</span></span></button>`;
        }).join("")}
      </div></div>`;
    $("[data-back]").onclick = () => go("home");
    $$(".doi").forEach((b) => b.onclick = () => {
      const L = +b.dataset.doi;
      if (!doiUnlocked(L)) return toast(L <= 5 || !doiDone(5) ? `Hoàn thành Đời ${L <= 5 ? L - 1 : 5} để mở Đời ${L}.` : "Chưa mở");
      openDoi(L);
    });
    requestAnimationFrame(() => { // đường mòn nối các Đời
      const m = $("#map"), svg = $("#mpath"); if (!m) return;
      const r0 = m.getBoundingClientRect();
      const pts = $$(".medal", m).map((el) => { const r = el.getBoundingClientRect(); return [r.left - r0.left + r.width / 2, r.top - r0.top + r.height / 2]; });
      let d = `M${pts[0][0]} ${pts[0][1]}`;
      for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; const my = (y0 + y1) / 2; d += ` C${x0} ${my} ${x1} ${my} ${x1} ${y1}`; }
      svg.setAttribute("viewBox", `0 0 ${r0.width} ${r0.height}`); svg.innerHTML = `<path d="${d}"/>`;
    });
  };
  function openDoi(L) {
    const p = prog(L), acc = doiAcc(L);
    const st = (s) => {
      const x = p.stages[s] || {}, un = stageUnlocked(L, s), next = un && !x.passed;
      if (s === 6) return `<button class="stage boss ${un ? "" : "locked"} ${next ? "next" : ""}" data-s="6"><span class="n">🏮 Giỗ tổ</span><span class="small">12 câu · 3 nén nhang ${x.passed ? "· đã qua ✓" : ""}</span><span class="st">${x.stars ? starsTxt(x.stars) : ""}</span></button>`;
      return `<button class="stage ${un ? "" : "locked"} ${next ? "next" : ""}" data-s="${s}"><span class="n">${un ? s : "🔒"}</span><span class="st">${x.stars ? starsTxt(x.stars) : ""}</span></button>`;
    };
    const sh = sheet(`<h2 style="margin:0">Đời ${L} · ${esc(DOI[L - 1].name)}</h2><p class="muted" style="margin:4px 0 0">${esc(DOI[L - 1].desc)}</p>
      <div class="stages">${[1, 2, 3, 4, 5].map(st).join("")}${st(6)}</div>
      <p class="small muted">${OWN_GOLD.has(L) ? `Mở Đời tiếp theo: qua Giỗ tổ và đúng ≥ 70% câu có đáp án trong Đời này${acc != null ? ` (hiện ${Math.round(acc * 100)}%)` : ""}.` : "Đời này chủ yếu là câu “nhà bạn gọi thế nào”: chỉ cần hoàn thành Giỗ tổ."}
      ${L === 6 ? " Từ Đời 6 trở đi, mỗi chặng còn có vài câu ôn tập các Đời trước." : ""}</p>`);
    $$(".stage", sh).forEach((b) => b.onclick = () => {
      const s = +b.dataset.s;
      if (!stageUnlocked(L, s)) return toast("Hoàn thành chặng trước để mở.");
      closeSheet();
      if (s === 6) bossIntro(L); else startRound("journey", L, s);
    });
  }
  function bossIntro(L) {
    const sh = sheet(`<div style="text-align:center"><h2 style="margin:4px 0">🏮 Giỗ tổ Đời ${L}</h2>
      <div class="incense-row">${[0, 1, 2].map(() => `<span class="incense"><i></i></span>`).join("")}</div>
      <p>12 câu, 3 nén nhang. Mỗi câu có đáp án mà trả lời sai sẽ tắt một nén. Nhang được tính khi Tộc phả chấm xong cả ván.<br><b>Câu “nhà bạn gọi thế nào” không bao giờ làm tắt nhang.</b></p>
      <button class="btn seal block" id="b">Thắp nhang & vào lễ</button></div>`);
    $("#b", sh).onclick = () => { closeSheet(); startRound("journey", L, 6); };
  }

  // ============================================================ VÁN CHƠI
  let R = null;
  function startRound(mode, L, s, opt = {}) {
    const items = opt.items || selectRound(mode, L, s, opt.ctx || {});
    if (!items.length) return toast("Đã hết câu mới cho chặng này — hãy thử chặng khác!");
    R = { mode, level: L, stage: s, items, i: 0, answers: [], session_id: uuid(), started_at: new Date().toISOString(), visLost: false, t0: 0, firstTouch: null, challenge: opt.challenge || null, event: opt.event || null };
    if (mode === "speed") { R.timeLimit = 60000; R.tStart = null; }
    go("play");
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden && R) R.visLost = true; });

  SCREENS.play = () => {
    if (!R) return go("home", {}, { replace: true });
    app.innerHTML = `<div class="screen play">
      <div class="topbar"><button class="icon-btn" id="quit" aria-label="Rời ván">✕</button>
        <div class="pips">${R.mode === "speed" ? "" : R.items.map((_, i) => `<i data-p="${i}"></i>`).join("")}</div>
        ${R.mode === "journey" && R.stage === 6 ? `<div class="lives" title="3 nén nhang">${incenseIcon()}${incenseIcon()}${incenseIcon()}</div>` : ""}
        ${R.mode === "speed" ? `<div class="spacer"></div><span class="chip" id="score">0 câu</span><div class="timer"><svg viewBox="0 0 46 46" width="46" height="46"><circle class="bg" cx="23" cy="23" r="19"/><circle class="fg" id="tfg" cx="23" cy="23" r="19" stroke-dasharray="119.4" stroke-dashoffset="0"/></svg><b id="tsec">60</b></div>` : ""}
      </div>
      <div class="speedline" aria-hidden="true"></div>
      <div id="q" class="qcard"></div>
    </div>`;
    $("#quit").onclick = confirmExit;
    app.onpointerdown = () => { if (R && R.firstTouch == null && R.t0) R.firstTouch = Math.round(performance.now() - R.t0); };
    showQuestion();
    if (R.mode === "speed") runTimer();
  };
  function runTimer() {
    const tick = () => {
      if (!R || R.mode !== "speed" || current?.name !== "play") return;
      if (R.tStart == null) return requestAnimationFrame(tick);
      const left = Math.max(0, R.timeLimit - (performance.now() - R.tStart));
      const fg = $("#tfg"), sec = $("#tsec");
      if (fg) fg.style.strokeDashoffset = 119.4 * (1 - left / R.timeLimit);
      if (sec) sec.textContent = Math.ceil(left / 1000);
      if (left <= 0) return finish(true);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  async function showQuestion() {
    const it = R.items[R.i], q = $("#q");
    if (!it) return finish(true);
    $$(".pips i").forEach((p, i) => { p.className = i < R.i ? "done" : i === R.i ? "now" : ""; });
    const order = shuffle(it.o);
    R.cur = { it, order, visLostAtStart: R.visLost };
    R.visLost = false; R.firstTouch = null; R.t0 = 0;
    const two = order.every((o) => o.length <= 11);
    const isHv = it.t === "hv";
    q.className = "qcard enter";
    q.innerHTML = `<div class="chart-wrap">${LDChart.render(it.ch)}</div>
      <div class="legend"><span class="l-ego">Bạn</span><span class="l-alt">Người được hỏi</span><span>═ vợ chồng</span></div>
      <div class="question">${isHv ? "<small>Gia phả Hán-Việt</small>" : ""}Người được đánh dấu là gì của bạn?</div>
      <div class="opts wait ${two ? "two" : ""}" role="group" aria-label="Phương án">${order.map((o, k) => `<button class="opt" data-k="${k}">${esc(o)}</button>`).join("")}</div>
      ${R.mode !== "speed" ? `<button class="other-btn" id="other">Nhà tôi gọi khác…</button>` : ""}`;
    const opts = $(".opts", q);
    opts.addEventListener("pointerdown", (e) => { const b = e.target.closest(".opt"); if (!b || opts.classList.contains("wait")) return; e.preventDefault(); b.style.setProperty("--rx", e.offsetX + "px"); b.style.setProperty("--ry", e.offsetY + "px"); choose(order[+b.dataset.k], null, b); });
    opts.addEventListener("click", (e) => { const b = e.target.closest(".opt"); if (!b || e.detail !== 0 || opts.classList.contains("wait")) return; choose(order[+b.dataset.k], null, b); });
    $("#other") && ($("#other").onclick = () => askOther());
    // t0 = sơ đồ đã vẽ xong (font sẵn sàng + 2 khung hình sau khi chèn SVG, sau hiệu ứng vào)
    await fontsReady;
    await sleep(LDFX.reduced() ? 0 : 280);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (!R || R.cur?.it !== it) return;
    R.t0 = performance.now();
    if (R.mode === "speed" && R.tStart == null) R.tStart = R.t0;
    opts.classList.remove("wait");
  }
  function askOther() {
    const sh = sheet(`<h3 style="margin:0 0 6px">Nhà bạn gọi người này là gì?</h3>
      <p class="small muted" style="margin:0 0 10px">Cách gọi riêng của gia đình, quê hương bạn đều đáng quý.</p>
      <input type="text" id="ot" maxlength="40" placeholder="Ví dụ: bá, o, dượng, cậu cả…" autocomplete="off">
      <div class="row" style="margin-top:12px"><button class="btn ghost" id="c">Hủy</button><div class="spacer"></div><button class="btn primary" id="ok">Ghi nhận</button></div>`);
    const inp = $("#ot", sh);
    const ok = () => { const v = inp.value.trim(); if (!v) return inp.focus(); closeSheet(); choose("__other__", v, null); };
    $("#ok", sh).onclick = ok; inp.onkeydown = (e) => { if (e.key === "Enter") ok(); };
    $("#c", sh).onclick = closeSheet;
  }
  function choose(text, freeText, btn) {
    if (!R || !R.t0 || R.cur.done) return;
    const t1 = performance.now(), it = R.cur.it;
    R.cur.done = true;
    const rt = Math.round(t1 - R.t0);
    const visLost = R.visLost || R.cur.visLostAtStart;
    const a = {
      item_id: it.id, position: R.i + 1, task: it.t === "hv" ? "hanviet" : "colloquial", option_order: R.cur.order, chosen: text, free_text: freeText,
      rt_ms: rt, first_touch_ms: R.firstTouch ?? rt, changed_answer: false, visibility_lost: visLost,
      too_fast: rt < LD_RULES.TOO_FAST_MS, rt_invalid: rt > LD_RULES.RT_MAX_MS || visLost,
      exposure_at_answer: S.exposure[it.c] || 0, explicit_confidence: null, client_ts: new Date().toISOString(),
      n_people: it.m.n, hops: it.m.hops,
    };
    R.answers.push(a);
    S.seen[it.id] = 1;
    LDFX.sfx("tap");
    if (navigator.vibrate && !LDFX.reduced()) navigator.vibrate(8);
    if (btn) btn.classList.add("picked");
    $(".opts")?.classList.add("wait");
    S.tooFastRun = a.too_fast ? (S.tooFastRun || 0) + 1 : 0;
    if (S.tooFastRun >= 3) { S.tooFastRun = 0; toast("Chậm lại một chút để nhìn kỹ sơ đồ nhé 🙂"); }
    if (R.mode === "speed") { $("#score").textContent = `${R.answers.length} câu`; return advance(140); }
    S.answered = (S.answered || 0) + 1; save();
    if (S.answered % 20 === 0) return askConfidence(a);
    const ack = document.createElement("div"); ack.className = "ack"; ack.textContent = "✓ Đã ghi";
    $(".chart-wrap")?.appendChild(ack);
    advance(480);
  }
  function askConfidence(a) {
    const box = document.createElement("div"); box.className = "conf-ask";
    box.innerHTML = `<span class="small" style="width:100%;text-align:center;font-weight:600">Câu vừa rồi bạn chắc chắn đến đâu?</span>
      <button data-c="1" aria-label="Không chắc">😐</button><button data-c="2" aria-label="Khá chắc">🙂</button><button data-c="3" aria-label="Rất chắc">😎</button><button class="btn ghost" data-c="0" style="min-height:44px">Bỏ qua</button>`;
    $(".opts").after(box);
    box.onclick = (e) => { const b = e.target.closest("[data-c]"); if (!b) return; const c = +b.dataset.c; if (c) a.explicit_confidence = c; box.remove(); advance(120); };
  }
  function advance(ms) {
    setTimeout(() => {
      if (!R) return;
      R.i++;
      const q = $("#q");
      if (R.i >= R.items.length) return finish(true);
      if (q && !LDFX.reduced()) { q.className = "qcard leave"; setTimeout(showQuestion, 200); } else showQuestion();
    }, ms);
  }
  function confirmExit() {
    if (!R) return go("home");
    const n = R.answers.length;
    const sh = sheet(`<h3 style="margin:0 0 6px">Rời ván này?</h3><p class="muted" style="margin:0 0 12px">${n ? `${n} câu đã trả lời vẫn được gửi đi và ghi nhận.` : "Bạn chưa trả lời câu nào."} Chặng sẽ không được tính là hoàn thành.</p>
      <div class="row"><button class="btn" id="stay">Chơi tiếp</button><div class="spacer"></div><button class="btn seal" id="leave">Rời ván</button></div>`);
    $("#stay", sh).onclick = closeSheet;
    $("#leave", sh).onclick = () => { closeSheet(); finish(false); };
  }

  // ------------------------------------------------------------ gửi & chấm
  function rtStats() {
    const xs = S.rt.slice(-120); if (xs.length < 8) return { n: xs.length };
    const s = xs.slice().sort((a, b) => a - b), med = s[s.length >> 1];
    const dev = xs.map((x) => Math.abs(x - med)).sort((a, b) => a - b);
    return { n: xs.length, median: med, mad: Math.max(0.05, dev[dev.length >> 1] * 1.4826) };
  }
  function buildPayload(completed) {
    const p = S.player;
    return {
      action: "submit",
      player: { id: p.id, consent: p.consent, consent_version: p.consent_version, research_eligible: p.research_eligible !== false, profile: p.profile || {},
        nickname: p.nickname || "", hide_leaderboard: !!S.settings.hideLb },
      session: { id: R.session_id, mode: R.mode, level: R.level, stage: R.stage, started_at: R.started_at, ended_at: new Date().toISOString(), completed,
        app_version: CFG.APP_VERSION, device: device(), daily_streak: R.mode === "daily" ? S.daily.streak : 0, bank_version: BANK.version,
        challenge_code: R.challenge?.code || null, event_id: R.event?.id || null, event_title: R.event?.title || null },
      rt_stats: rtStats(),
      answers: R.answers,
    };
  }
  let demoLoaded = null;
  function loadDemo() {
    return demoLoaded ||= Promise.all(["demo/key.js", "demo/local-grader.js"].map((src) => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); })));
  }
  async function submit(payload) {
    if (DEMO) { await loadDemo(); return self.LDLocalGrader.submit(payload); }
    const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 35000);
    try {
      const r = await fetch(CFG.GRADER_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload), redirect: "follow", signal: ctl.signal });
      const j = await r.json();
      if (!j.ok) { const e = new Error(j.error || "grader_error"); e.server = true; e.retry = j.error === "rate_limited"; throw e; }
      return j;
    } finally { clearTimeout(to); }
  }
  async function finish(completed) {
    if (!R || R.finishing) return;
    R.finishing = true;
    const round = R;
    if (!round.answers.length) { R = null; return go("home"); }
    const payload = buildPayload(completed);
    if (!completed) { // bỏ dở: vẫn gửi để ghi log, không hiện màn kết quả
      R = null; go("home");
      try { const res = await submit(payload); applyResult(res, payload); toast(`Đã ghi nhận ${payload.answers.length} câu · +${res.summary.xp.total} XP`); }
      catch (e) { enqueue(payload); toast("Mất mạng — câu trả lời đã được lưu, sẽ gửi khi có mạng."); }
      return;
    }
    go("grading", { payload });
    const t0 = performance.now();
    try {
      const res = await submit(payload);
      const wait = 1400 - (performance.now() - t0); if (wait > 0) await sleep(wait); // cho kịp xem hiệu ứng dâng sớ
      const fx = applyResult(res, payload);
      R = null;
      go("result", { res, payload, fx }, { replace: true });
    } catch (e) {
      R = null;
      if (e.server && !e.retry) { toast("Máy chấm báo lỗi: " + e.message); go("home", {}, { replace: true }); return; }
      enqueue(payload);
      go("offline", { n: payload.answers.length }, { replace: true });
    }
  }
  function enqueue(payload) { payload.replay = true; S.queue.push(payload); saveNow(); }
  let flushing = false;
  async function flushQueue(manual) {
    if (flushing || !S.queue.length || !navigator.onLine) { if (manual && !navigator.onLine) toast("Chưa có mạng."); return; }
    flushing = true;
    let ok = 0, xp = 0;
    try {
      while (S.queue.length) {
        const p = S.queue[0];
        try { const res = await submit(p); applyResult(res, p); xp += res.summary.xp.total; ok++; S.queue.shift(); saveNow(); }
        catch (e) { if (e.server && !e.retry) { S.queue.shift(); saveNow(); continue; } break; }
      }
    } finally { flushing = false; }
    if (ok) { toast(`Đã chấm ${ok} ván chờ gửi · +${xp} XP`); if (current?.name === "home") render(); }
  }
  addEventListener("online", () => flushQueue());

  /** Ghi kết quả máy chấm vào tiến trình người chơi. Trả về hiệu ứng cần trình diễn. */
  function applyResult(res, payload) {
    const s = res.summary, sess = payload.session;
    const fx = { levelFrom: level(), newCards: [], newPart: -1, doiDone: null };
    S.xp += s.xp.total;
    fx.levelTo = level();
    for (const r of res.results) {
      if (r.error) continue;
      const a = payload.answers.find((x) => x.item_id === r.item_id && x.position === r.position);
      if ((r.role === "gold" || r.role === "attention") && a && !a.rt_invalid && !a.too_fast && a.rt_ms > 0 && sess.mode !== "speed") S.rt.push(ldXAdj(a.rt_ms, a.n_people, a.hops));
      if (sess.completed) S.exposure[r.concept] = (S.exposure[r.concept] || 0) + 1; // đã thấy lời giải thích / phân bố
      if (r.concept !== "attention_check" && !S.cards[r.concept] && (sess.completed || r.role === "survey")) { S.cards[r.concept] = { at: Date.now() }; fx.newCards.push(r.concept); }
    }
    S.rt = S.rt.slice(-200);
    Object.assign(S.info, res.concepts || {});
    setServerState(res.state);
    if (sess.mode !== "speed" && sess.mode !== "friends") S.theta = LDSelect.updateTheta(selCtx(), res.results);
    if (sess.mode === "review") { // lặp lại ngắt quãng kiểu Leitner: đúng → lên hộp, sai → về hộp 1
      const per = {};
      for (const r of res.results) if (r.role === "gold") (per[r.concept] ||= []).push(!!r.correct);
      for (const [c, oks] of Object.entries(per)) {
        const box = S.srs[c]?.box || 1, ok = oks.every(Boolean), nb = ok ? Math.min(5, box + 1) : 1;
        S.srs[c] = { box: nb, due: today(new Date(Date.now() + SRS_DAYS[nb] * 864e5)) };
      }
    }
    if (sess.mode === "event" && sess.completed && sess.event_id) {
      const e = (S.events[sess.event_id] ||= { days: [] });
      if (!e.days.includes(today())) e.days.push(today());
      if (!e.card) { e.card = { at: Date.now(), title: sess.event_title }; fx.eventCard = sess.event_id; }
    }
    if (res.badges && res.badges.local_keeper > (S.badges.local_keeper || 0)) { fx.badge = res.badges.local_keeper; S.badges.local_keeper = res.badges.local_keeper; }
    if (sess.mode === "friends" && res.challenge?.created) { S.challenges.unshift({ code: res.challenge.code, score: res.challenge.score, n: res.challenge.n_items, at: Date.now() }); S.challenges = S.challenges.slice(0, 20); }
    if (sess.mode === "journey" && sess.level) {
      const p = prog(sess.level);
      p.goldSeen += s.gold_total; p.goldCorrect += s.gold_correct;
      if (sess.completed) {
        const st = (p.stages[sess.stage] ||= {});
        st.stars = Math.max(st.stars || 0, s.stars); if (s.passed) st.passed = true;
      }
      const acc = doiAcc(sess.level);
      if (!p.done && p.stages[6]?.passed && (!OWN_GOLD.has(sess.level) || acc == null || acc >= 0.7)) {
        p.done = true; fx.doiDone = sess.level; fx.newPart = builtParts() - 1;
      }
      fx.needAcc = !p.done && p.stages[6]?.passed && OWN_GOLD.has(sess.level) ? acc : null;
    }
    if (sess.mode === "daily" && sess.completed) {
      const d = S.daily, t = today(), y = today(new Date(Date.now() - 864e5)), y2 = today(new Date(Date.now() - 2 * 864e5));
      if (d.last !== t) {
        if (d.last === y) d.streak++;
        else if (d.last === y2 && d.freezeWeek !== weekKey()) { d.streak++; d.freezeWeek = weekKey(); fx.freeze = true; }
        else d.streak = 1;
        d.last = t;
      }
      d.doneToday = t;
    }
    if (sess.mode === "speed") {
      S.speedBest.push({ score: s.xp.answers, correct: s.gold_correct, at: Date.now() });
      S.speedBest.sort((a, b) => b.score - a.score); S.speedBest = S.speedBest.slice(0, 10);
    }
    S.history.unshift({ at: Date.now(), mode: sess.mode, level: sess.level, stage: sess.stage, xp: s.xp.total, stars: s.stars, acc: s.accuracy });
    S.history = S.history.slice(0, 40);
    saveNow();
    return fx;
  }

  // ---------- màn chờ chấm
  SCREENS.grading = () => {
    app.innerHTML = `<div class="screen grading">
      <div class="scroll-anim" aria-hidden="true"><svg viewBox="0 0 220 220">
        <path class="sm" d="M110 120 c-8 -14 8 -26 0 -40 c-8 -14 8 -26 0 -40"/><path class="sm b" d="M98 124 c-8 -14 8 -26 0 -40"/><path class="sm c" d="M122 124 c-8 -14 8 -26 0 -40"/>
        <g><rect class="paper" x="70" y="96" width="80" height="62" rx="3"/><g class="lines"><path d="M82 110h56M82 122h46M82 134h52M82 146h36"/></g>
        <rect class="rod" x="64" y="154" width="92" height="7" rx="3.5"/></g>
        <path class="pot" d="M70 196 q0 -30 40 -30 q40 0 40 30z"/><rect x="66" y="194" width="88" height="8" rx="3" fill="#8f6a1c"/>
      </svg></div>
      <h2 style="margin:0">Đang dâng sớ lên Tộc phả<span class="dots"></span></h2>
      <p class="muted" style="margin:0;max-width:300px">Câu trả lời của bạn đang được gửi tới máy chấm. Kết quả sẽ hiện ngay khi chấm xong.</p>
      <span class="dest">${DEMO ? "🧪 Máy chấm thử trên thiết bị" : "📝 Đang gửi tới máy chấm"}</span>
    </div>`;
  };
  SCREENS.offline = ({ n }) => {
    app.innerHTML = `<div class="screen grading">
      <div style="font-size:56px">📮</div><h2 style="margin:0">Đã cất ván vào hòm thư</h2>
      <p class="muted" style="max-width:320px">Không kết nối được máy chấm. ${n} câu trả lời đã được lưu an toàn trên máy và sẽ tự gửi khi có mạng — kết quả và XP sẽ được cộng lúc đó.</p>
      <button class="btn primary" id="h">Về nhà thờ họ</button></div>`;
    $("#h").onclick = () => go("home", {}, { replace: true });
  };

  // ---------- màn tổng kết
  SCREENS.result = ({ res, payload, fx }) => {
    if (!res) return go("home", {}, { replace: true });
    const s = res.summary, sess = payload.session;
    const isBoss = s.is_boss;
    const stampTxt = sess.mode === "event" ? "Đã dâng lễ" : sess.mode === "speed" ? "Hết giờ" : sess.mode === "daily" ? "Xong hôm nay" : sess.mode === "review" ? "Đã ôn" : sess.mode === "friends" ? `${s.gold_correct}/${s.gold_total} đúng` : isBoss ? (s.passed ? "Qua Giỗ tổ" : "Chưa qua") : "Hoàn thành";
    const good = sess.mode !== "journey" || s.passed;
    const answersBy = Object.fromEntries(payload.answers.map((a) => [a.item_id + "#" + a.position, a]));
    const rows = res.results.filter((r) => !r.error).map((r, idx) => {
      const it = ITEM[r.item_id], info = res.concepts[r.concept] || S.info[r.concept] || {}, a = answersBy[r.item_id + "#" + r.position] || {};
      const mine = r.chosen === "__other__" ? `“${esc(r.free_text)}” (nhà tôi gọi khác)` : esc(r.chosen);
      const cls = r.role === "survey" ? "sv" : r.correct ? "ok" : "no";
      const mk = r.role === "survey" ? "📊" : r.correct ? "✓" : "✗";
      const title = r.concept === "attention_check" ? "Câu kiểm tra chú ý" : info.title || BANK.concepts[r.concept]?.hint || r.concept;
      let sub, body = "";
      if (r.role === "survey") {
        const c = res.community?.[r.item_id];
        sub = `Bạn chọn: ${mine}${c && c.total ? ` · bạn thuộc nhóm ${c.mine_pct}%` : ""}`;
        body = c && c.total ? `<div class="small muted">${c.total} lượt trả lời${res.demo ? " (chỉ trên máy này — chế độ thử)" : " từ người chơi"}:</div><div class="dist">${c.dist.slice(0, 5).map((d) =>
          `<div class="bar ${d.option === c.mine ? "mine" : ""}"><i data-w="${d.pct}"></i><span>${d.option === "__other__" ? "Cách gọi khác" : esc(d.option)}${d.option === c.mine ? " ← bạn" : ""}</span><em>${d.pct}%</em></div>`).join("")}</div>`
          : `<p class="small muted">Chưa có đủ dữ liệu cộng đồng cho câu này.</p>`;
        if (c?.others?.length) body += `<p class="small" style="margin:6px 0 0">Cách gọi khác người chơi đã gõ: ${c.others.map((o) => `<b>${esc(o.text)}</b> (${o.n})`).join(", ")}</p>`;
        body += `<p class="small" style="margin:6px 0 0">${esc(info.story || "")}</p><p class="small muted" style="margin:4px 0 0">Câu này không có đúng/sai — mỗi nhà một cách gọi.</p>`;
      } else {
        const fbKey = r.item_id, sent = S.feedback[fbKey];
        sub = r.correct ? `Bạn chọn: ${mine}` : `Bạn chọn: ${mine} · Đáp án: <b>${esc(r.answer)}</b>${r.role === "gold" ? (sent ? " · đã phản hồi ✓" : " · chạm để phản hồi") : ""}`;
        body = `<p class="small" style="margin:6px 0 0">${r.correct ? "" : "Cách gọi có thể khác nhau giữa các vùng, các nhà. "}${esc(info.story || "")}</p>`;
        if (!r.correct && r.role === "gold" && r.chosen && r.chosen !== "__other__")
          body += sent ? `<p class="small fb-done">✓ Bạn đã gửi phản hồi cho câu này. Cảm ơn bạn!</p>`
            : `<button class="btn block fb-btn" data-fb="${esc(r.item_id)}" data-chosen="${esc(r.chosen)}" data-answer="${esc(r.answer)}" data-session="${esc(sess.id)}">🙋 Nơi tôi, gọi “${esc(r.chosen)}” mới là đúng</button>`;
        if (r.speed_bonus || r.combo_mult > 1) body += `<div class="row" style="margin-top:6px;flex-wrap:wrap">${r.speed_bonus ? `<span class="chip gold">⚡ +${r.speed_bonus} tốc độ</span>` : ""}${r.combo_mult > 1 ? `<span class="chip gold">Combo ×${r.combo_mult}</span>` : ""}</div>`;
      }
      return `<div class="res ${cls}" style="animation-delay:${200 + idx * 45}ms"><button aria-expanded="false"><span class="mk">${mk}</span><span class="t">${esc(title)}<small>${sub}</small></span><span class="xp">+${r.xp}</span></button>
        <div class="more"><div class="mini-chart" data-item="${esc(r.item_id)}"></div>${body}</div></div>`;
    });
    const xpChips = [
      `<span class="chip">+${s.xp.answers} câu trả lời</span>`,
      s.xp.completion ? `<span class="chip">+${s.xp.completion} hoàn thành</span>` : "",
      s.xp.boss ? `<span class="chip gold">+${s.xp.boss} Giỗ tổ</span>` : "",
      s.xp.daily ? `<span class="chip gold">+${s.xp.daily} hằng ngày</span>` : "",
      s.xp.event ? `<span class="chip gold">+${s.xp.event} chặng lễ</span>` : "",
      s.max_combo >= 3 ? `<span class="chip gold">🔥 Chuỗi ${s.max_combo}</span>` : "",
    ].join("");
    const surveyCount = res.results.filter((r) => r.role === "survey").length;
    const nextStage = sess.mode === "journey" && sess.stage < 6 && stageUnlocked(sess.level, sess.stage + 1) ? sess.stage + 1 : null;
    app.innerHTML = `<div class="screen">
      <div class="topbar"><button class="icon-btn" id="home" aria-label="Về nhà">✕</button><h2>${sess.mode === "journey" ? `Đời ${sess.level} · ${sess.stage === 6 ? "Giỗ tổ" : "Chặng " + sess.stage}` : sess.mode === "event" ? esc(sess.event_title || "Chặng lễ") : MODE_NAME[sess.mode] || ""}</h2></div>
      <div class="stamp ${good ? "good" : ""}">${stampTxt}</div>
      ${!["speed", "friends"].includes(sess.mode) ? `<div class="stars-big">${[1, 2, 3].map((k) => `<span class="${s.stars >= k ? "on" : ""}">${starSvg}</span>`).join("")}</div>` : ""}
      ${isBoss ? `<div class="incense-row">${[0, 1, 2].map((k) => `<span class="incense" data-k="${k}"><i></i></span>`).join("")}</div>` : ""}
      <div class="xp-total"><span id="xpn">0</span> XP</div>
      <div class="xp-break">${xpChips}</div>
      <p class="small muted" style="text-align:center;margin:0">${s.gold_total ? `Câu có đáp án: <b>${s.gold_correct}/${s.gold_total}</b> đúng` : ""}${surveyCount ? ` · ${surveyCount} câu “nhà bạn gọi thế nào”` : ""}<br>
        ${res.demo ? "🧪 Chấm thử trên máy" : res.stored ? "✓ Đã chấm và ghi kết quả" : "✓ Đã chấm (không lưu — chế độ chỉ chơi)"}</p>
      ${fx.needAcc != null ? `<div class="demo-banner" style="margin-top:10px">Bạn đã qua Giỗ tổ nhưng tỷ lệ câu có đáp án của Đời này mới ${Math.round(fx.needAcc * 100)}% (cần 70%). Chơi lại vài chặng để mở Đời tiếp theo.</div>` : ""}
      ${res.challenge ? challengeBox(res.challenge, sess) : ""}
      ${res.leaderboard?.length ? `<div class="section-title">🏆 Bảng tuần</div><div class="lb">${res.leaderboard.map((x, i) => `<div><b>${i + 1}</b><span>${esc(x.name)} <span class="muted small">${esc(x.province || "")}</span></span><b>${x.score}</b></div>`).join("")}</div>`
        : sess.mode === "speed" ? `<div class="section-title">🏆 Kỷ lục của bạn</div><div class="lb">${S.speedBest.slice(0, 5).map((x, i) => `<div><b>${i + 1}</b><span>${new Date(x.at).toLocaleDateString("vi")} · ${x.correct} câu đúng</span><b>${x.score}</b></div>`).join("")}</div>` : ""}
      ${fx.newCards.length ? `<div class="section-title">🀄 Thẻ mới mở</div><div class="newcards">${fx.newCards.map((c, i) => cardHtml(c, true, i)).join("")}</div>` : ""}
      ${surveyCount ? `<div class="section-title">📊 Mọi người gọi thế nào?</div>` : `<div class="section-title">Chi tiết</div>`}
      <div class="res-list">${rows.join("")}</div>
      <div class="spacer" style="min-height:16px"></div>
      <div style="display:grid;gap:10px;position:sticky;bottom:0;padding:10px 0 4px;background:linear-gradient(transparent,var(--bg) 30%)">
        ${nextStage ? `<button class="btn seal block" id="next">Chặng ${nextStage === 6 ? "Giỗ tổ" : nextStage} →</button>`
          : isBoss && !s.passed ? `<button class="btn seal block" id="retryboss">Thắp lại nhang · thử lại Giỗ tổ</button>`
          : sess.mode === "speed" ? `<button class="btn seal block" id="again">Chơi lại</button>`
          : sess.mode === "review" ? `<button class="btn seal block" id="again">Ôn thêm</button>` : ""}
        <div class="row"><button class="btn" id="tomap" style="flex:1">${sess.mode === "journey" ? "Về bản đồ" : "Về nhà"}</button><button class="btn" id="share" aria-label="Chia sẻ">📣 Khoe</button></div>
      </div>
    </div>`;
    // sắp xếp: câu khảo sát lên đầu khi có (phần thưởng tò mò)
    const list = $(".res-list");
    if (surveyCount) $$(".res.sv", list).reverse().forEach((el) => list.prepend(el));
    list.onclick = (e) => {
      const fb = e.target.closest(".fb-btn"); if (fb) return openFeedback(fb);
      const b = e.target.closest(".res > button"); if (!b) return;
      const box = b.parentElement, open = box.classList.toggle("open");
      b.setAttribute("aria-expanded", open);
      const mc = $(".mini-chart", box);
      if (open && mc && !mc.innerHTML) mc.innerHTML = LDChart.render(ITEM[mc.dataset.item].ch);
      if (open) requestAnimationFrame(() => $$(".dist i", box).forEach((i) => (i.style.width = i.dataset.w + "%")));
    };
    const firstSv = $(".res.sv > button", list); if (firstSv) firstSv.click();
    $("#home").onclick = () => go("home");
    $("#tomap").onclick = () => go(sess.mode === "journey" ? "map" : "home");
    $("#share").onclick = share;
    $("#next") && ($("#next").onclick = () => (nextStage === 6 ? bossIntro(sess.level) : startRound("journey", sess.level, nextStage)));
    $("#retryboss") && ($("#retryboss").onclick = () => bossIntro(sess.level));
    $("#again") && ($("#again").onclick = () => (sess.mode === "review" ? openReview() : startRound("speed", 0, 0)));
    bindChallengeBox();
    // hoạt cảnh
    const total = s.xp.total, el = $("#xpn"), dur = LDFX.reduced() ? 0 : 1100, t0 = performance.now();
    const step = (t) => { const k = dur ? Math.min(1, (t - t0) / dur) : 1; el.textContent = Math.round(total * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
    if (isBoss) { const lost = 3 - (s.lives_left ?? 3); $$(".incense").forEach((x, k) => k >= 3 - lost && setTimeout(() => x.classList.add("out"), 700 + (k - (3 - lost)) * 450)); }
    LDFX.sfx(good ? "bell" : "bad");
    if (s.stars >= 2 || (isBoss && s.passed)) setTimeout(() => LDFX.burst({ y: 160, n: 60 }), 500);
    const queue = [];
    if (fx.doiDone) queue.push(() => overlayDoi(fx.doiDone, fx.newPart));
    if (fx.levelTo > fx.levelFrom) queue.push(() => overlayLevel(fx.levelFrom, fx.levelTo));
    if (fx.eventCard) queue.push(() => overlayEventCard(fx.eventCard));
    if (fx.badge) queue.push(() => overlayGeneric(`<div style="font-size:64px">🗣️</div><div class="big" style="font-size:1.9em;white-space:normal">Người giữ tiếng địa phương</div>
      <p>Cách gọi riêng nhà bạn gõ ở “Nhà tôi gọi khác…” đã được ít nhất 2 người chơi khác xác nhận${fx.badge > 1 ? ` (${fx.badge} cách gọi)` : ""}. Cảm ơn bạn đã giữ tiếng quê!</p>`, "bell"));
    if (fx.freeze) toast("Dùng 1 ngày nghỉ phép tuần này — chuỗi ngày vẫn giữ 🪔");
    (async () => { await sleep(1300); for (const f of queue) await f(); })();
  };
  function cardHtml(c, isNew, i = 0) {
    const info = S.info[c], meta = BANK.concepts[c];
    const rar = { "thường": "", "bạc": "r-bac", "vàng": "r-vang" }[meta.rarity] || "";
    if (!S.cards[c] || !info) return `<button class="kcard locked ${rar}" data-card="${c}"><span class="han">？</span><b>${esc(meta.hint)}</b><span class="rar">${esc(meta.rarity)}</span></button>`;
    return `<button class="kcard ${rar} ${isNew ? "newc" : ""}" data-card="${c}" style="animation-delay:${i * 120}ms"><span class="han">${esc((info.han || "").split(" ")[0] || "◆")}</span><b>${esc(info.title)}</b><span class="rar">${esc(meta.rarity)} · Đời ${meta.level}</span></button>`;
  }
  function overlayGeneric(html, sfx = "levelup") {
    return new Promise((done) => {
      const o = document.createElement("div"); o.className = "overlay"; o.setAttribute("role", "dialog");
      o.innerHTML = `<div class="rays"></div><div class="inner">${html}<button class="btn seal" style="margin-top:8px">Tiếp tục</button></div>`;
      document.body.appendChild(o);
      LDFX.sfx(sfx); setTimeout(() => LDFX.burst({ n: 120 }), 200);
      const close = () => { o.remove(); done(); };
      $("button", o).onclick = close;
      setTimeout(() => $("button", o)?.focus(), 50);
    });
  }
  function overlayLevel(from, to) {
    const t = titleOf(to), changed = titleOf(from) !== t;
    return overlayGeneric(`<div class="small" style="letter-spacing:3px;opacity:.8">CẤP ${from} → ${to}</div><div class="big">LÊN ĐỜI!</div>
      <div class="newtitle">${changed ? "Danh hiệu mới: " : ""}${esc(t)}</div>
      ${to >= UNLOCK.daily && from < UNLOCK.daily ? `<p>🔓 Mở khóa: Câu đố hằng ngày</p>` : ""}${to >= UNLOCK.speed && from < UNLOCK.speed ? `<p>🔓 Mở khóa: Tốc chiến 60 giây</p>` : ""}${to >= 10 && from < 10 ? `<p>🔓 Khung chi trưởng cho hồ sơ</p>` : ""}${to >= UNLOCK.friends && from < UNLOCK.friends ? `<p>🔓 Mở khóa: Đố bạn bè</p>` : ""}${to >= UNLOCK.giapha && from < UNLOCK.giapha ? `<p>🔓 Mở khóa: Sổ gia phả nhà tôi</p>` : ""}${to >= 25 && from < 25 ? `<p>🔓 Huy hiệu vàng · nhà thờ họ rực rỡ</p>` : ""}${to >= 30 && from < 30 ? `<p>✦ Bạn có thể ghi tên lên Bảng vàng (Bảng xếp hạng → Bảng vàng)</p>` : ""}`);
  }
  function overlayDoi(L, part) {
    return overlayGeneric(`<div class="small" style="letter-spacing:3px;opacity:.8">HOÀN THÀNH ĐỜI ${L}</div><div class="big" style="font-size:2.4em">${esc(DOI[L - 1].name)}</div>
      ${LDFX.temple(part + 1, part)}<div class="newtitle">Nhà thờ họ có thêm: ${esc(LDFX.PARTS[part] || "")}</div>${L < 9 ? `<p>Đời ${L === 5 ? "6–9" : L + 1} đã mở.</p>` : "<p>Nhà thờ họ đã hoàn chỉnh. Con cháu tự hào!</p>"}`);
  }

  // ============================================================ PHẢN HỒI ĐÁP ÁN
  function openFeedback(btn) {
    const { fb: itemId, chosen, answer, session } = btn.dataset, pr = S.player.profile || {};
    const def = pr.current_province || pr.grew_up_province || "";
    const sh = sheet(`<h3 style="margin:0 0 6px">Nơi bạn gọi người này là “${esc(chosen)}”?</h3>
      <p class="muted" style="margin:0 0 8px">Đáp án hiện tại của trò chơi là “${esc(answer)}”. Nếu ở nhà, ở quê bạn “${esc(chosen)}” mới là cách gọi đúng, hãy cho chúng tôi biết — mọi phản hồi đều được xem xét để bổ sung đáp án.</p>
      <div class="field"><label for="fbp">Nơi gọi như vậy</label><select id="fbp"><option value="">— Không nói rõ —</option>${PROVINCES.map((p) => `<option value="${esc(p)}" ${p === def ? "selected" : ""}>${esc(provLabel(p))}</option>`).join("")}</select></div>
      <div class="field"><label for="fbn">Ghi chú thêm (tùy chọn)</label><input type="text" id="fbn" maxlength="200" placeholder="Ví dụ: ở quê tôi chị của mẹ vẫn gọi là dì"></div>
      ${S.player.consent !== "research" ? `<p class="small muted">Bạn đang chọn không lưu dữ liệu chơi; riêng phản hồi này sẽ được lưu để xem xét đáp án.</p>` : ""}
      <div class="row"><button class="btn" id="fbc">Thôi</button><div class="spacer"></div><button class="btn primary" id="fbs">Gửi phản hồi</button></div>`);
    $("#fbc", sh).onclick = closeSheet;
    $("#fbs", sh).onclick = async () => {
      const b = $("#fbs", sh); b.disabled = true; b.textContent = "Đang gửi…";
      try {
        const j = await api("feedback", { player: { id: S.player.id, consent: S.player.consent, profile: pr }, session_id: session, item_id: itemId, chosen,
          province: $("#fbp", sh).value, note: $("#fbn", sh).value.trim() });
        if (!j.ok) throw new Error(j.error);
        S.feedback[itemId] = { chosen, at: Date.now() }; saveNow();
        closeSheet();
        toast(j.same > 1 ? `Cảm ơn bạn! Đã có ${j.same} người chơi cùng ý kiến này.` : "Cảm ơn bạn! Phản hồi đã được ghi nhận.");
        btn.outerHTML = `<p class="small fb-done">✓ Bạn đã gửi phản hồi cho câu này. Cảm ơn bạn!</p>`;
      } catch (e) { b.disabled = false; b.textContent = "Gửi phản hồi"; toast("Chưa gửi được — kiểm tra kết nối rồi thử lại."); }
    };
  }

  // ============================================================ SỰ KIỆN THEO MÙA (âm lịch) · BẢNG VÀNG · LỜI NHẮC
  const L30 = () => level() >= 30;
  function petals(kind) {
    if (LDFX.reduced()) return "";
    const n = 14, ch = { tet: "🌸", thanh_minh: "🍃", gio_to: "✨", vu_lan: "🪷", grand: "✨" }[kind] || "✨";
    return `<div class="petals" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i style="left:${(i * 73) % 100}%;animation-delay:${(-i * 1.37).toFixed(2)}s;animation-duration:${6 + (i % 5)}s;font-size:${10 + (i % 4) * 3}px">${ch}</i>`).join("")}</div>`;
  }
  function eventTile(ev) {
    const done = (S.events[ev.id]?.days || []).includes(today());
    return `<button class="mode big ev-tile" data-mode="event" style="--evc:${ev.color}"><span class="ic">${ev.icon}</span><b>${esc(ev.title)}</b>
      <span class="sub">${done ? "Hôm nay đã dâng lễ ✓ — mai quay lại nhé" : `${esc(ev.desc)} · 10 câu · +50 XP${S.events[ev.id]?.card ? "" : " · thẻ giới hạn"}`}</span></button>`;
  }
  function openEvent(ev) {
    if (!ev) return toast("Hiện không có sự kiện nào.");
    if ((S.events[ev.id]?.days || []).includes(today())) return toast("Hôm nay bạn đã dâng lễ rồi. Mai quay lại nhé!");
    const L = LDLunar.toLunar(...today().split("-").reverse().map(Number));
    const sh = sheet(`<div style="text-align:center"><div style="font-size:54px">${ev.icon}</div><h2 style="margin:4px 0">${esc(ev.title)}</h2>
      <p class="muted" style="margin:0">Hôm nay ${L.day}/${L.month}${L.leap ? " (nhuận)" : ""} âm lịch, năm ${esc(LDLunar.canChi(L.year))}</p>
      <p>${esc(ev.desc)} Chặng lễ 10 câu theo chủ đề, +50 XP${S.events[ev.id]?.card ? "" : `, và <b>thẻ giới hạn “${esc(ev.title)}”</b> chỉ có trong dịp này`}.</p>
      <button class="btn seal block" id="go">Dâng lễ</button></div>`);
    $("#go", sh).onclick = () => { closeSheet(); startRound("event", 0, 0, { ctx: { theme: ev }, event: { id: ev.id, title: ev.title } }); };
  }
  function eventCardHtml(id, e) {
    const key = id.replace(/-\d+$/, ""), ev = LDLunar.EVENTS[key] || {};
    return `<div class="kcard r-vang ev-card" style="--evc:${ev.color || "#a8741a"}"><span class="han" style="font-size:1.8em">${ev.icon || "🎴"}</span><b>${esc(e.card.title)}</b><span class="rar">giới hạn · ${new Date(e.card.at).toLocaleDateString("vi")}</span></div>`;
  }
  function overlayEventCard(id) {
    const e = S.events[id];
    return overlayGeneric(`<div class="small" style="letter-spacing:3px;opacity:.8">THẺ GIỚI HẠN</div><div class="newcards" style="justify-content:center">${eventCardHtml(id, e)}</div>
      <div class="newtitle">${esc(e.card.title)}</div><p>Thẻ này chỉ trao trong dịp lễ năm nay.</p>`, "bell");
  }
  function hallIntro() {
    if (!L30()) return `<div class="demo-banner" style="margin-bottom:10px">Đạt cấp 30 (Bậc cao niên) để được ghi tên lên Bảng vàng.</div>`;
    return `<div class="card" style="margin-bottom:10px;text-align:center"><p style="margin-top:0">${S.hall ? "Tên bạn đang ở trên Bảng vàng." : "Bạn đã đạt Bậc cao niên. Ghi biệt danh của bạn lên Bảng vàng?"}</p>
      <button class="btn ${S.hall ? "" : "seal"}" id="hallbtn">${S.hall ? "Rút tên khỏi Bảng vàng" : "✦ Ghi tên tôi lên Bảng vàng"}</button>
      <p class="small muted" style="margin-bottom:0">Hiện biệt danh “${esc(S.player.nickname || "Người chơi " + S.player.id.slice(0, 4).toUpperCase())}” và tỉnh lớn lên (nếu có khai).</p></div>`;
  }
  function bindHall() {
    const b = $("#hallbtn"); if (!b) return;
    b.onclick = async () => {
      b.disabled = true;
      const p = S.player;
      try {
        const j = await api("hall_join", { player: { id: p.id, nickname: p.nickname || "", profile: p.profile || {} }, level: level(), leave: S.hall });
        if (!j.ok) throw new Error(j.error);
        S.hall = !S.hall; saveNow(); toast(S.hall ? "Đã ghi tên lên Bảng vàng ✦" : "Đã rút tên khỏi Bảng vàng");
      } catch (e) { toast("Không kết nối được máy chấm."); }
      go("leaderboard", { tab: "hall" }, { replace: true });
    };
  }
  function downloadReminder(time) {
    const [h, m] = time.split(":").map(Number), d = today().replace(/-/g, "");
    const pad = (x) => String(x).padStart(2, "0"), url = location.origin + location.pathname;
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//vikinship//Len Doi//VI", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
      `UID:len-doi-nhac-${S.player.id}@vikinship`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
      `DTSTART;TZID=Asia/Ho_Chi_Minh:${d}T${pad(h)}${pad(m)}00`, "DURATION:PT5M", "RRULE:FREQ=DAILY",
      "SUMMARY:🪔 Lên Đời — giữ nén nhang chuỗi ngày", `DESCRIPTION:5 câu đố hằng ngày (2 phút). ${url}`, `URL:${url}`,
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Lên Đời", "TRIGGER:PT0M", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" })); a.download = "len-doi-loi-nhac.ics"; a.click();
    toast("Mở tệp vừa tải để thêm lời nhắc vào lịch.");
  }

  // ============================================================ CHẾ ĐỘ PHỤ
  const MODE_NAME = { event: "Chặng lễ", daily: "Câu đố hằng ngày", speed: "Tốc chiến 60 giây", review: "Ôn tập thẻ", friends: "Đố bạn bè" };

  // ---------- ôn tập thẻ (lặp lại ngắt quãng, chỉ câu kiểm chứng, không thu dữ liệu khảo sát)
  const goldCards = () => Object.keys(S.cards).filter((c) => BANK.concepts[c]?.role === "gold");
  const dueConcepts = () => goldCards().filter((c) => !S.srs[c] || S.srs[c].due <= today()).sort((a, b) => (S.srs[a]?.box || 0) - (S.srs[b]?.box || 0));
  function reviewTile() {
    const n = Object.keys(S.cards).length;
    if (n < REVIEW_MIN_CARDS) return `<button class="mode locked" data-mode="review" data-lock="${REVIEW_MIN_CARDS} thẻ"><span class="ic">🔁</span><b>Ôn tập thẻ</b><span class="sub">Đã có ${n}/${REVIEW_MIN_CARDS} thẻ</span></button>`;
    const d = dueConcepts().length;
    return `<button class="mode" data-mode="review"><span class="ic">🔁</span><b>Ôn tập thẻ</b><span class="sub">${d ? `${d} thẻ đến hạn ôn` : "Hôm nay đã ôn xong"}</span></button>`;
  }
  function openReview() {
    const due = dueConcepts();
    const start = (cs) => { closeSheet(); startRound("review", 0, 0, { ctx: { reviewConcepts: cs.slice(0, 8) } }); };
    if (due.length) return start(due);
    const all = goldCards().sort((a, b) => (S.srs[a]?.box || 0) - (S.srs[b]?.box || 0));
    if (!all.length) return toast("Chưa có thẻ nào để ôn.");
    const sh = sheet(`<h3 style="margin:0 0 6px">Hôm nay không còn thẻ đến hạn</h3>
      <p class="muted">Thẻ trả lời đúng sẽ được hẹn ôn lại sau 1 → 2 → 4 → 8 → 16 ngày; trả lời sai thì ôn lại từ ngày mai. Bạn vẫn có thể ôn thêm các thẻ còn yếu.</p>
      <div class="row"><button class="btn" id="n">Để mai</button><div class="spacer"></div><button class="btn primary" id="y">Ôn thêm 8 câu</button></div>`);
    $("#n", sh).onclick = closeSheet; $("#y", sh).onclick = () => start(all);
  }

  // ---------- đố bạn bè
  const challengeUrl = (code) => location.origin + location.pathname + "#thach-" + code;
  async function shareChallenge(code, score, n) {
    const url = challengeUrl(code), nick = S.player.nickname || "Mình";
    const text = `${nick} đố bạn gọi đúng họ hàng: mình được ${score}/${n} câu. Bạn có hơn không?`;
    try { if (navigator.share) { await navigator.share({ title: "Đố bạn — Lên Đời", text, url }); return; } } catch (e) { if (e.name === "AbortError") return; }
    try { await navigator.clipboard.writeText(`${text} ${url}`); toast("Đã chép lời thách và đường link — dán vào Zalo, Messenger nhé!"); }
    catch (e) { toast("Hãy chép đường link trong ô bên trên."); }
  }
  function openFriends() {
    const p = S.player;
    const sh = sheet(`<h2 style="margin:0">🤝 Đố bạn bè</h2>
      <p class="muted" style="margin:4px 0 10px">Bạn chơi trước 5 câu có đáp án, rồi gửi link để bạn bè trả lời đúng bộ câu đó và so điểm.</p>
      <div class="field"><label for="nick">Biệt danh hiện cho bạn bè</label><input type="text" id="nick" maxlength="24" value="${esc(p.nickname || "")}" placeholder="Ví dụ: Cháu đích tôn, Gà mờ xưng hô…"><span class="small muted">Đừng dùng họ tên đầy đủ.</span></div>
      <button class="btn seal block" id="mk">Tạo bộ 5 câu & chơi trước</button>
      ${S.challenges.length ? `<div class="section-title">Bộ thách đã tạo</div><div class="lb">${S.challenges.map((c) => `<div style="grid-template-columns:auto 1fr auto auto;align-items:center"><b>${esc(c.code)}</b><span>${c.score}/${c.n} · ${new Date(c.at).toLocaleDateString("vi")}</span>
        <button class="btn ghost" data-view="${esc(c.code)}" style="min-height:40px;padding:4px 8px">Kết quả</button><button class="btn ghost" data-share="${esc(c.code)}" data-s="${c.score}" data-n="${c.n}" style="min-height:40px;padding:4px 8px">Gửi</button></div>`).join("")}</div>` : ""}`);
    $("#mk", sh).onclick = () => { p.nickname = $("#nick", sh).value.trim().slice(0, 24); saveNow(); closeSheet(); startRound("friends", 0, 0); };
    sh.addEventListener("click", (e) => {
      const v = e.target.closest("[data-view]"); if (v) return viewChallenge(v.dataset.view);
      const g = e.target.closest("[data-share]"); if (g) shareChallenge(g.dataset.share, g.dataset.s, g.dataset.n);
    });
  }
  async function viewChallenge(code) {
    let j; try { j = await api("challenge_get", { code }); } catch (e) { return toast("Không kết nối được máy chấm."); }
    if (!j.ok) return toast("Không tìm thấy thách đấu " + code);
    sheet(`<h3 style="margin:0">Thách đấu ${esc(code)}</h3><p class="muted" style="margin:4px 0 10px">${esc(j.nickname)} · ${j.creator_score}/${j.n_items} câu đúng · ${j.players} người đã nhận lời</p>
      ${j.results.length ? `<div class="lb">${j.results.map((r, i) => `<div><b>${i + 1}</b><span>${esc(r.name)}</span><b>${r.score}/${j.n_items}</b></div>`).join("")}</div>` : `<p class="muted">Chưa ai nhận lời. Gửi link cho bạn bè nhé!</p>`}
      <input type="text" readonly value="${esc(challengeUrl(code))}" style="margin-top:12px" onclick="this.select()">`);
  }
  function challengeBox(ch, sess) {
    if (ch.error) return `<div class="demo-banner" style="margin-top:10px">Không ghi được kết quả thách đấu (${esc(ch.error)}).</div>`;
    if (ch.created) return `<div class="card" style="margin-top:12px;text-align:center"><div class="small muted">Bộ thách của bạn</div><div class="serif" style="font-size:2em;letter-spacing:4px;color:var(--seal)">${esc(ch.code)}</div>
      <input type="text" readonly value="${esc(challengeUrl(ch.code))}" onclick="this.select()" style="text-align:center;font-size:.85em">
      <button class="btn primary block" id="chShare" data-code="${esc(ch.code)}" data-s="${ch.score}" data-n="${ch.n_items}" style="margin-top:8px">📤 Gửi lời thách cho bạn bè</button></div>`;
    const me = ch.your_score, them = ch.creator_score, n = ch.n_items;
    const verdict = me > them ? "Bạn đã vượt mặt người ra đề! 🎉" : me === them ? "Hòa — đúng là người một nhà!" : "Người ra đề vẫn hơn một chút. Thử thách lại người khác nhé!";
    return `<div class="card" style="margin-top:12px;text-align:center"><div class="row" style="justify-content:space-around"><div><div class="small muted">Bạn</div><div class="serif" style="font-size:2em">${me}/${n}</div></div>
      <div class="serif muted">vs</div><div><div class="small muted">${esc(ch.nickname)}</div><div class="serif" style="font-size:2em">${them}/${n}</div></div></div><b>${verdict}</b>
      ${ch.results?.length ? `<div class="lb" style="margin-top:10px;text-align:left">${ch.results.slice(0, 10).map((r, i) => `<div><b>${i + 1}</b><span>${esc(r.name)}</span><b>${r.score}/${n}</b></div>`).join("")}</div>` : ""}</div>`;
  }
  function bindChallengeBox() {
    const b = $("#chShare"); if (b) b.onclick = () => shareChallenge(b.dataset.code, b.dataset.s, b.dataset.n);
  }
  async function openChallenge(code) {
    if (!S.player) { S.pendingChallenge = code; saveNow(); return; }
    S.pendingChallenge = null; saveNow();
    if (S.challenges.some((c) => c.code === code)) return viewChallenge(code);
    let j; try { j = await api("challenge_get", { code }); } catch (e) { return toast("Không kết nối được máy chấm để mở thách đấu."); }
    if (!j.ok) return toast("Không tìm thấy thách đấu " + code);
    const items = j.items.map((id) => ITEM[id]).filter(Boolean);
    if (!items.length) return toast("Bộ câu này thuộc phiên bản cũ, không mở được.");
    const sh = sheet(`<div style="text-align:center"><div style="font-size:42px">🤝</div><h2 style="margin:4px 0">${esc(j.nickname)} thách bạn!</h2>
      <p>${esc(j.nickname)} đã trả lời đúng <b>${j.creator_score}/${j.n_items}</b> câu. Bạn có gọi đúng họ hàng hơn không?</p>
      <p class="small muted">${j.players} người đã nhận lời. Cả 5 câu đều có đáp án.</p>
      <button class="btn seal block" id="ok">Nhận lời thách</button></div>`);
    $("#ok", sh).onclick = () => { closeSheet(); startRound("friends", 0, 0, { items, challenge: { code: j.code, nickname: j.nickname } }); };
  }
  function readChallengeHash() {
    const m = /^#thach-([A-Za-z0-9]{6})$/.exec(location.hash) || /[?&]thach=([A-Za-z0-9]{6})/.exec(location.search);
    if (!m) return null;
    try { history.replaceState(history.state, "", location.pathname); } catch (e) {}
    return m[1].toUpperCase();
  }
  addEventListener("hashchange", () => { const c = readChallengeHash(); if (c && BANK) openChallenge(c); });

  // ---------- sổ gia phả nhà tôi (nhúng web/dist/giapha.html — phần thưởng, không thu dữ liệu)
  SCREENS.giapha = () => {
    if (level() < UNLOCK.giapha) return go("home", {}, { replace: true });
    app.innerHTML = `<div class="screen" style="padding-bottom:0">
      <div class="topbar"><button class="icon-btn" data-back aria-label="Quay lại">←</button><h2>Sổ gia phả nhà tôi</h2></div>
      <p class="small muted" style="margin:0 0 8px">Dựng cây nhà bạn và tra cách xưng hô giữa hai người bất kỳ. Dữ liệu chỉ nằm trên máy này, không gửi đi đâu.</p>
      <iframe src="giapha/index.html" title="Sổ gia phả" style="flex:1;min-height:70dvh;width:100%;border:1px solid var(--line);border-radius:16px;background:var(--surface)"></iframe></div>`;
    $("[data-back]").onclick = () => history.back();
  };

  // ---------- bảng xếp hạng tuần
  SCREENS.leaderboard = ({ tab = "all" } = {}) => {
    const prov = S.player.profile?.grew_up_province;
    const tabs = [["all", "Toàn quốc"], ...(prov ? [["prov", prov]] : []), ["speed", "Tốc chiến"], ["hall", "Bảng vàng"]];
    app.innerHTML = `<div class="screen">
      <div class="topbar"><button class="icon-btn" data-back aria-label="Quay lại">←</button><h2>Bảng xếp hạng tuần</h2></div>
      <div class="seg" id="tabs" style="margin-bottom:12px">${tabs.map(([k, t]) => `<button aria-pressed="${k === tab}" data-v="${k}">${esc(t)}</button>`).join("")}</div>
      ${tab === "hall" ? hallIntro() : ""}
      <p class="small muted" style="margin:0 0 10px">${tab === "hall" ? "Những người chơi đạt danh hiệu Bậc cao niên (cấp 30) và đồng ý ghi tên." : tab === "speed" ? "Điểm cao nhất tuần ở chế độ Tốc chiến 60 giây." : "Chỉ tính XP từ câu có đáp án và số chặng hoàn thành trong tuần."}</p>
      <div id="lb" class="lb"><p class="muted dots">Đang tải</p></div>
      <p class="small muted" style="margin-top:14px">Tên hiện trên bảng là biệt danh của bạn (${esc(S.player.nickname || "chưa đặt — đang dùng mã ẩn danh")}). Đổi hoặc ẩn trong Cài đặt.</p></div>`;
    $("[data-back]").onclick = () => history.back();
    $("#tabs").onclick = (e) => { const b = e.target.closest("button"); if (b) go("leaderboard", { tab: b.dataset.v }, { replace: true }); };
    (async () => {
      bindHall();
      let j; try { j = await api("leaderboard", { kind: tab === "speed" ? "speed" : tab === "hall" ? "hall" : "journey", province: tab === "prov" ? prov : "", player_id: S.player.id }); } catch (e) { j = null; }
      const box = $("#lb"); if (!box) return;
      if (!j || !j.ok) { box.innerHTML = `<p class="muted">Không tải được bảng xếp hạng.</p>`; return; }
      const top = j.top || [];
      box.innerHTML = (top.length ? top.map((x, i) => `<div style="${x.mine ? "border-color:var(--gold);background:color-mix(in srgb,var(--gold) 12%,var(--surface))" : ""}"><b>${i + 1}</b><span>${esc(x.name)} <span class="muted small">${esc(x.province || "")}${x.stages != null ? ` · ${x.stages} chặng` : ""}${x.joined ? ` · ${new Date(x.joined).toLocaleDateString("vi")}` : ""}</span></span><b>${tab === "hall" ? "cấp " + x.score : x.score}</b></div>`).join("")
        : `<p class="muted">Tuần này chưa có ai. Chơi một chặng để lên bảng!</p>`)
        + (j.me && j.me.rank > top.length ? `<div style="border-color:var(--gold)"><b>${j.me.rank}</b><span>${esc(j.me.name)} (bạn)</span><b>${j.me.score}</b></div>` : "")
        + (j.demo ? `<p class="small muted">Chế độ thử: bảng chỉ gồm dữ liệu trên máy này.</p>` : "");
    })();
  };

  // ---------- bộ thẻ
  SCREENS.cards = () => {
    const all = Object.keys(BANK.concepts).filter((c) => c !== "attention_check").sort((a, b) => BANK.concepts[a].level - BANK.concepts[b].level);
    const n = all.filter((c) => S.cards[c]).length;
    app.innerHTML = `<div class="screen">
      <div class="topbar"><button class="icon-btn" data-back aria-label="Quay lại">←</button><h2>Bộ thẻ danh xưng</h2><span class="chip gold">${n}/${all.length}</span></div>
      <p class="small muted" style="margin:0 0 12px">Mỗi khái niệm là một thẻ. Thẻ mở sau khi bạn đã trả lời câu hỏi về khái niệm đó. Thẻ vàng là những cách gọi hiếm.</p>
      ${Object.keys(S.events).some((k) => S.events[k].card) ? `<div class="section-title">🎴 Thẻ giới hạn theo mùa</div><div class="cards" style="margin-bottom:14px">${Object.entries(S.events).filter(([, e]) => e.card).map(([id, e]) => eventCardHtml(id, e)).join("")}</div>` : ""}
      <div class="cards" id="kc">${all.map((c) => cardHtml(c)).join("")}</div></div>`;
    $("[data-back]").onclick = () => history.back();
    $("#kc").onclick = (e) => {
      const b = e.target.closest("[data-card]"); if (!b) return;
      const c = b.dataset.card, info = S.info[c];
      if (!S.cards[c] || !info) return toast("Chưa mở — gặp khái niệm này trong Hành trình để mở thẻ.");
      const ex = BY_C[c]?.[0];
      sheet(`<div class="row"><span class="han serif" style="font-size:2em;color:var(--seal)">${esc(info.han || "")}</span><div class="spacer"></div><span class="chip ${BANK.concepts[c].rarity === "vàng" ? "gold" : ""}">${esc(BANK.concepts[c].rarity)}</span></div>
        <h2 style="margin:4px 0">${esc(info.title)}</h2><p>${esc(info.story)}</p>${ex ? `<div class="chart-wrap" style="min-height:0">${LDChart.render(ex.ch)}</div><p class="small muted">Ví dụ sơ đồ: người viền vàng so với “Bạn”.</p>` : ""}`);
    };
  };

  // ---------- cài đặt
  SCREENS.settings = () => {
    const p = S.player, s = S.settings;
    const tog = (k, t, sub) => `<label class="toggle"><span><b>${t}</b>${sub ? `<br><span class="small muted">${sub}</span>` : ""}</span><input type="checkbox" data-set="${k}" ${s[k] ? "checked" : ""}></label>`;
    app.innerHTML = `<div class="screen">
      <div class="topbar"><button class="icon-btn" data-back aria-label="Quay lại">←</button><h2>Cài đặt</h2></div>
      <div class="card" style="padding:4px 16px">
        <div class="field"><label for="nick">Biệt danh (bảng xếp hạng, đố bạn bè)</label><input type="text" id="nick" maxlength="24" value="${esc(p.nickname || "")}" placeholder="Không dùng họ tên thật"></div>
        ${tog("hideLb", "Ẩn bảng xếp hạng", "Không so điểm với ai, không hiện tên trên bảng")}${tog("big", "Chữ lớn", "Dễ đọc hơn")}${tog("contrast", "Tương phản cao")}${tog("sound", "Âm thanh", "Trống chiêng khi lên cấp")}${tog("reduce", "Giảm chuyển động")}
        <div class="field"><label>Giao diện</label><div class="seg" id="theme">${[["auto", "Tự động"], ["light", "Sáng"], ["dark", "Tối"]].map(([v, t]) => `<button aria-pressed="${s.theme === v}" data-v="${v}">${t}</button>`).join("")}</div></div>
      </div>
      <div class="section-title">Lời nhắc giữ chuỗi ngày</div>
      <div class="card"><p class="small muted" style="margin-top:0">Trò chơi không gửi thông báo đẩy. Nếu muốn, hãy thêm một lời nhắc hằng ngày vào lịch của điện thoại — bạn tự xóa được bất cứ lúc nào.</p>
        <div class="row"><input type="time" id="remt" value="${esc(S.reminder.time)}" style="max-width:9em;min-height:46px;border-radius:12px;border:1.5px solid var(--line);padding:6px 10px;background:var(--surface);color:var(--ink);font:inherit"><button class="btn" id="rem" style="flex:1">📅 Thêm lời nhắc vào lịch</button></div></div>
      ${S.badges.local_keeper || L30() ? `<div class="section-title">Huy hiệu</div><div class="card">${S.badges.local_keeper ? `<p style="margin-top:0">🗣️ <b>Người giữ tiếng địa phương</b> — ${S.badges.local_keeper} cách gọi riêng đã được xác nhận.</p>` : ""}${L30() ? `<p style="margin:0">✦ <b>Bậc cao niên</b> — danh hiệu vĩnh viễn. ${S.hall ? "Đã ghi tên lên Bảng vàng." : "Chưa ghi tên lên Bảng vàng."}</p>` : ""}</div>` : ""}
      <div class="section-title">Dữ liệu & quyền riêng tư</div>
      <div class="card">
        <div class="field" style="margin-top:0"><label>Lưu dữ liệu chơi</label><div class="seg" id="consent">
          <button aria-pressed="${p.consent === "research"}" data-v="research">Cho phép lưu</button><button aria-pressed="${p.consent === "play_only"}" data-v="play_only">Không lưu (chỉ chơi)</button></div>
          <span class="small muted">Thông tin hồ sơ và dữ liệu khi chơi được thu thập để vận hành trò chơi, và có thể phục vụ các nghiên cứu khoa học nhằm nâng cao trải nghiệm. “Không lưu”: câu trả lời vẫn được gửi để chấm nhưng không được lưu lại.</span></div>
        <p class="small muted">Mã ẩn danh: <code>${esc(p.id)}</code></p>
        <div style="display:grid;gap:8px">
          <button class="btn" id="prof">Sửa hồ sơ (nhóm tuổi, quê…)</button>
          <button class="btn" id="backup">Sao lưu tiến độ ra tệp</button>
          <label class="btn" style="cursor:pointer">Khôi phục từ tệp<input type="file" id="restore" accept="application/json" hidden></label>
          <button class="btn" id="del" style="color:var(--bad);border-color:var(--bad)">Xóa dữ liệu của tôi</button>
        </div>
      </div>
      ${installEvt ? `<button class="btn block" id="install" style="margin-top:12px">📲 Cài vào màn hình chính</button>` : ""}
      <p class="small muted" style="text-align:center;margin-top:16px">Lên Đời ${esc(CFG.APP_VERSION)} · ngân hàng câu ${esc(BANK.version)} (${BANK.items.length} câu)<br>${esc(CFG.CONTACT || "")}</p>
    </div>`;
    bindSettingToggles();
    $("[data-back]").onclick = () => history.back();
    $("#nick").onchange = (e) => { p.nickname = e.target.value.trim().slice(0, 24); saveNow(); toast("Đã lưu biệt danh"); };
    $("#rem").onclick = () => { S.reminder.time = $("#remt").value || "20:00"; saveNow(); downloadReminder(S.reminder.time); };
    $("#theme").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; s.theme = b.dataset.v; applySettings(); save(); render(); };
    $("#consent").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; p.consent = b.dataset.v; saveNow(); render(); };
    $("#prof").onclick = () => go("profile", { edit: true });
    $("#backup").onclick = () => {
      const blob = new Blob([JSON.stringify(S)], { type: "application/json" });
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `len-doi-${p.id.slice(0, 8)}.json`; a.click();
    };
    $("#restore").onchange = async (e) => {
      try { const j = JSON.parse(await e.target.files[0].text()); if (!j.player?.id) throw 0; S = Object.assign(fresh(), j); saveNow(); applySettings(); toast("Đã khôi phục tiến độ"); go("home"); }
      catch (err) { toast("Tệp không hợp lệ"); }
    };
    $("#del").onclick = () => {
      const sh = sheet(`<h3 style="margin:0 0 6px">Xóa toàn bộ dữ liệu?</h3><p class="muted">Mọi câu trả lời của mã <b>${esc(p.id.slice(0, 8).toUpperCase())}</b> sẽ bị xóa khỏi máy chấm và khỏi máy này. Tiến độ chơi cũng mất.</p>
        <div class="row"><button class="btn" id="n">Thôi</button><div class="spacer"></div><button class="btn seal" id="y">Xóa hết</button></div>`);
      $("#n", sh).onclick = closeSheet;
      $("#y", sh).onclick = async () => {
        $("#y", sh).disabled = true; $("#y", sh).textContent = "Đang xóa…";
        if (!DEMO) {
          try {
            const r = await fetch(CFG.GRADER_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action: "delete", player_id: p.id }) });
            const j = await r.json(); if (!j.ok) throw new Error(j.error);
          } catch (err) { toast("Không kết nối được máy chấm, chưa xóa được. Thử lại khi có mạng."); closeSheet(); return; }
        }
        try { localStorage.removeItem(KEY); localStorage.removeItem("ld_demo_counts"); } catch (err) {}
        S = fresh(); applySettings(); closeSheet(); toast("Đã xóa dữ liệu của bạn"); go("welcome", {}, { replace: true });
      };
    };
    $("#install") && ($("#install").onclick = async () => { installEvt.prompt(); await installEvt.userChoice; installEvt = null; render(); });
  };

  // ------------------------------------------------------------ PWA
  let installEvt = null;
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; if (current?.name === "home") render(); });
  if ("serviceWorker" in navigator && /^https?:/.test(location.protocol)) {
    addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }

  // ------------------------------------------------------------ khởi động
  (async () => {
    applySettings();
    matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", applySettings);
    try { await loadBank(); }
    catch (e) {
      app.innerHTML = `<div class="screen grading"><h2>Không tải được ngân hàng câu hỏi</h2><p class="muted">Hãy mở trò chơi qua máy chủ web (http/https), không mở trực tiếp tệp.</p></div>`;
      return;
    }
    const start = S.player ? "home" : "welcome";
    current = { name: start, params: {} };
    try { history.replaceState({ name: start, params: {} }, ""); } catch (e) {}
    render();
    const ch = readChallengeHash();
    if (ch) { if (S.player) setTimeout(() => openChallenge(ch), 300); else { S.pendingChallenge = ch; saveNow(); } }
    setTimeout(() => flushQueue(), 1500);
    refreshServerState();
  })();

  // cho kiểm thử tự động
  self.LD_DEBUG = { get S() { return S; }, selectRound, levelOf, xpFor, get R() { return R; } };
})();
