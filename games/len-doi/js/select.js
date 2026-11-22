/* Lên Đời — bộ chọn câu cho mỗi ván (GAME_PLAN §6.2). Thuần JS, dùng chung trình duyệt và Node (mô phỏng).
 *
 * ctx = {
 *   bank,                        // data/bank.json
 *   byC,                         // {concept_id: [items]}
 *   exposure: {concept: n},      // số lần người chơi đã thấy lời giải thích của khái niệm
 *   seen: {item_id: 1},          // câu đã gặp (không lặp lại, trừ ôn tập / tốc chiến)
 *   theta,                       // năng lực người chơi (Elo/Rasch đơn giản), mặc định 1.1 ≈ 75% đúng câu độ khó 0
 *   server: { closed: {item_id:1}, n: {item_id: lượt khảo sát hợp lệ}, p: {item_id: [đúng, tổng]} },
 *   rnd,                         // () => [0,1)
 *   maxL,                        // Đời cao nhất đã mở
 * }
 */
(function (root) {
  "use strict";
  const TARGET_P = 0.75, N_MIN = 7, N_MAX = 15;

  function mulberry(seed) {
    let a = 0; for (const ch of String(seed)) a = (Math.imul(a, 31) + ch.charCodeAt(0)) | 0;
    return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const shuffle = (arr, rnd = Math.random) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const sigmoid = (x) => 1 / (1 + Math.exp(-x));

  /** độ khó câu kiểm chứng: logit tỷ lệ sai, co về 0 khi ít dữ liệu (prior Beta(3,1) ≈ 75% đúng) */
  function difficulty(ctx, id) {
    const s = ctx.server && ctx.server.p && ctx.server.p[id];
    const k = s ? s[0] : 0, n = s ? s[1] : 0;
    const p = (k + 3) / (n + 4);
    return Math.max(-3, Math.min(3, Math.log((1 - p) / p) + Math.log(3))); // = 0 khi p = 0.75
  }
  const pCorrect = (ctx, id) => sigmoid((ctx.theta ?? 1.1) - 1.1 - difficulty(ctx, id) + Math.log(3));

  // §6.2 (c): ô nhân khẩu = nhóm tuổi × vùng nơi lớn lên, theo 34 tỉnh/thành từ 01/7/2025
  const OLD_TO_NEW = { "Hà Giang": "Tuyên Quang", "Yên Bái": "Lào Cai", "Bắc Kạn": "Thái Nguyên", "Vĩnh Phúc": "Phú Thọ", "Hòa Bình": "Phú Thọ",
    "Bắc Giang": "Bắc Ninh", "Thái Bình": "Hưng Yên", "Hải Dương": "Hải Phòng", "Hà Nam": "Ninh Bình", "Nam Định": "Ninh Bình", "Quảng Bình": "Quảng Trị",
    "Thừa Thiên Huế": "Huế", "Quảng Nam": "Đà Nẵng", "Kon Tum": "Quảng Ngãi", "Bình Định": "Gia Lai", "Ninh Thuận": "Khánh Hòa", "Đắk Nông": "Lâm Đồng",
    "Bình Thuận": "Lâm Đồng", "Phú Yên": "Đắk Lắk", "Bình Dương": "TP. Hồ Chí Minh", "Bà Rịa – Vũng Tàu": "TP. Hồ Chí Minh", "Hồ Chí Minh": "TP. Hồ Chí Minh",
    "Bình Phước": "Đồng Nai", "Long An": "Tây Ninh", "Sóc Trăng": "Cần Thơ", "Hậu Giang": "Cần Thơ", "Bến Tre": "Vĩnh Long", "Trà Vinh": "Vĩnh Long",
    "Tiền Giang": "Đồng Tháp", "Bạc Liêu": "Cà Mau", "Kiên Giang": "An Giang",
    "Thanh Hóa – Nghệ An – Hà Tĩnh": "", "Miền Trung khác": "", "Miền Nam": "", "Khác": "" };
  const newProvince = (n) => (n in OLD_TO_NEW ? OLD_TO_NEW[n] : n);
  const REGION = {
    DBSH: ["Hà Nội", "Hải Phòng", "Quảng Ninh", "Bắc Ninh", "Hưng Yên", "Ninh Bình"],
    TDMN: ["Tuyên Quang", "Lào Cai", "Thái Nguyên", "Phú Thọ", "Lạng Sơn", "Cao Bằng", "Điện Biên", "Lai Châu", "Sơn La"],
    Trung: ["Thanh Hóa", "Nghệ An", "Hà Tĩnh", "Quảng Trị", "Huế", "Đà Nẵng", "Quảng Ngãi", "Gia Lai", "Đắk Lắk", "Khánh Hòa", "Lâm Đồng"],
    Nam: ["TP. Hồ Chí Minh", "Đồng Nai", "Tây Ninh", "Cần Thơ", "Vĩnh Long", "Đồng Tháp", "Cà Mau", "An Giang"],
  };
  function regionOf(prov) {
    const g = newProvince(prov || "");
    if (!g) return "?";
    if (g === "Nước ngoài") return "NN";
    for (const [r, list] of Object.entries(REGION)) if (list.includes(g)) return r;
    return "?";
  }
  const cellOf = (profile) => `${(profile && profile.age_group) || "?"}|${regionOf(profile && profile.grew_up_province)}`;
  const cellCount = (ctx, c) => (ctx.cell && ctx.server && ctx.server.cells && ctx.server.cells[c] && ctx.server.cells[c][ctx.cell]) || 0;

  const conceptsWhere = (ctx, fn) => Object.entries(ctx.bank.concepts).filter(([c, m]) => fn(m, c)).map(([c]) => c);

  /** Lấy n câu xoay vòng qua các khái niệm; trong mỗi khái niệm chọn câu tốt nhất theo `score` (nhỏ = tốt). */
  function takeFrom(ctx, concepts, n, { allowSeen = false, taken, score, allowClosed = false } = {}) {
    const out = [], order = concepts.slice(), rnd = ctx.rnd;
    let guard = 0;
    while (out.length < n && order.length && guard++ < 1000) {
      for (const c of order.slice()) {
        if (out.length >= n) break;
        let pool = (ctx.byC[c] || []).filter((it) => !taken.has(it.id) && (allowSeen || !ctx.seen[it.id]) && (allowClosed || !(ctx.server && ctx.server.closed && ctx.server.closed[it.id])));
        if (!pool.length) { order.splice(order.indexOf(c), 1); continue; }
        let it;
        if (score) {
          pool = pool.map((x) => [score(x) + rnd() * 1e-3, x]).sort((a, b) => a[0] - b[0]);
          it = pool[Math.floor(rnd() * Math.min(3, pool.length))][1]; // ngẫu nhiên trong 3 câu tốt nhất
        } else it = pool[Math.floor(rnd() * pool.length)];
        taken.add(it.id); out.push(it);
      }
    }
    return out;
  }

  function selectRound(ctx, mode, level, stage) {
    const rnd = ctx.rnd, taken = new Set(), maxL = ctx.maxL || 1;
    const nOf = (it) => (ctx.server && ctx.server.n && ctx.server.n[it.id]) || 0;
    // (b) ưu tiên câu khảo sát còn ít lượt; dưới N_MIN được ưu tiên mạnh
    const surveyScore = (it) => (nOf(it) < N_MIN ? 0 : 1) + nOf(it) / N_MAX;
    const goldScore = (it) => Math.abs(pCorrect(ctx, it.id) - TARGET_P);
    // (a) khái niệm chưa thấy lời giải thích lên trước
    const byExposure = (cs) => shuffle(cs, rnd).sort((a, b) => ((ctx.exposure[a] || 0) > 0) - ((ctx.exposure[b] || 0) > 0));

    if (mode === "speed") {
      const gc = conceptsWhere(ctx, (m) => m.role === "gold" && m.level <= Math.max(2, maxL));
      return shuffle(takeFrom(ctx, shuffle(gc, rnd), 60, { allowSeen: true, allowClosed: true, taken, score: goldScore }), rnd);
    }
    if (mode === "review") { // ôn tập: các khái niệm kiểm chứng được truyền vào qua ctx.reviewConcepts
      const cs = ctx.reviewConcepts || [];
      const per = Math.max(1, Math.ceil(8 / Math.max(1, cs.length)));
      return shuffle(takeFrom(ctx, cs.flatMap((c) => Array(per).fill(c)).slice(0, 8), 8, { allowSeen: true, allowClosed: true, taken, score: goldScore }), rnd);
    }
    if (mode === "friends") { // 5 câu kiểm chứng cố định cho một thách đấu
      const gc = conceptsWhere(ctx, (m) => m.role === "gold" && m.level <= Math.max(5, maxL));
      return takeFrom(ctx, shuffle(gc, rnd), 5, { allowSeen: true, allowClosed: true, taken });
    }
    if (mode === "event") { // chặng lễ: khái niệm theo chủ đề, khảo sát chỉ exposure = 0
      const th = ctx.theme || { survey: [], gold: [] }, unlocked = (c) => ctx.bank.concepts[c] && ctx.bank.concepts[c].level <= Math.max(maxL + 1, 2);
      const sv = shuffle(th.survey.filter((c) => (ctx.exposure[c] || 0) === 0), rnd).sort((a, b) => cellCount(ctx, a) - cellCount(ctx, b));
      const survey = [];
      for (const c of sv) { if (survey.length >= 3) break; survey.push(...takeFrom(ctx, [c], 3 - survey.length, { taken, score: surveyScore })); }
      let gc = th.gold.filter(unlocked);
      if (gc.length < 3) gc = gc.concat(conceptsWhere(ctx, (m) => m.role === "gold" && m.level <= Math.max(2, maxL)));
      const gold = takeFrom(ctx, shuffle(gc, rnd), 10 - survey.length, { taken, score: goldScore, allowSeen: true, allowClosed: true });
      return shuffle([...survey, ...gold], rnd);
    }
    let total, nSurvey, lv;
    if (mode === "daily") { total = 5; nSurvey = 2; lv = (m) => m.level <= maxL; }
    else { total = stage === 6 ? 12 : 10; nSurvey = stage === 6 ? 4 : 3; lv = (m) => m.level === level; }
    const nAttn = mode === "journey" && rnd() < 0.3 ? 1 : 0;
    // Câu khảo sát: chỉ lấy khái niệm người chơi CHƯA thấy lời giải thích (exposure = 0), ưu tiên Đời hiện tại,
    // rồi các Đời gần nhất (Hán-Việt chỉ sau Đời 5). Lấy dồn nhiều câu của cùng một khái niệm: lời giải thích chỉ hiện ở cuối ván,
    // nên mọi câu trong ván đều còn exposure = 0. Khi đã hết khái niệm mới: thỉnh thoảng 1 câu khảo sát đã-lộ (đo hiệu ứng học, RQ4).
    const lvKey = (c) => { const L = ctx.bank.concepts[c].level; return mode === "daily" ? 0 : L === level ? 0 : Math.abs(L - level); };
    const fresh0 = shuffle(conceptsWhere(ctx, (m, c) => m.role === "survey" && (ctx.exposure[c] || 0) === 0 && (m.level < 9 || maxL >= 6 || level === 9)), rnd)
      .sort((a, b) => lvKey(a) - lvKey(b) || cellCount(ctx, a) - cellCount(ctx, b));
    const survey = [];
    for (const c of fresh0) {
      if (survey.length >= nSurvey) break;
      survey.push(...takeFrom(ctx, [c], nSurvey - survey.length, { taken, score: surveyScore }));
    }
    if (!survey.length && rnd() < 0.25) survey.push(...takeFrom(ctx, byExposure(conceptsWhere(ctx, (m) => m.role === "survey" && lv(m))), 1, { taken, score: surveyScore }));
    let gc = conceptsWhere(ctx, (m) => m.role === "gold" && lv(m));
    if (!gc.length) gc = conceptsWhere(ctx, (m) => m.role === "gold" && m.level < Math.max(level, 2)); // Đời không có câu kiểm chứng riêng → ôn Đời trước
    const nGold = total - survey.length - nAttn;
    const gold = takeFrom(ctx, shuffle(gc, rnd), nGold, { taken, score: goldScore });
    if (gold.length < nGold) gold.push(...takeFrom(ctx, shuffle(gc, rnd), nGold - gold.length, { allowSeen: true, allowClosed: true, taken, score: goldScore }));
    const attn = nAttn ? takeFrom(ctx, ["attention_check"], 1, { allowSeen: true, allowClosed: true, taken }) : [];
    const items = shuffle([...survey, ...gold, ...attn], rnd);
    // câu khảo sát của một khái niệm luôn đứng trước câu kiểm chứng cùng khái niệm
    const role = (it) => ctx.bank.concepts[it.c].role;
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      if (items[i].c === items[j].c && role(items[i]) !== "survey" && role(items[j]) === "survey") [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }

  /** cập nhật năng lực người chơi sau khi máy chấm trả kết quả */
  function updateTheta(ctx, results) {
    let th = ctx.theta ?? 1.1;
    for (const r of results) {
      if (r.role !== "gold" || r.correct == null) continue;
      th += 0.35 * ((r.correct ? 1 : 0) - pCorrect({ ...ctx, theta: th }, r.item_id));
    }
    return Math.max(-2, Math.min(5, th));
  }

  const api = { selectRound, updateTheta, pCorrect, difficulty, mulberry, shuffle, cellOf, regionOf, newProvince, OLD_TO_NEW, REGION, N_MIN, N_MAX };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.LDSelect = api;
})(typeof window !== "undefined" ? window : globalThis);
