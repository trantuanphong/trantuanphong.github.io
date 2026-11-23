// Biên bản họp KHÔNG cần LLM (0 MB): tóm tắt trích xuất + nhận diện quyết định / việc cần làm / câu hỏi.
// Port từ server/meetscribe/notes_rules.py. Lưu ý: \b của JS không hiểu chữ có dấu → dùng ranh giới Unicode tự định nghĩa.
(function () {
  const L = "[\\p{L}\\p{N}_']";
  const W = (alts) => new RegExp(`(?<!${L})(?:${alts})(?!${L})`, "iu");

  const STOP_VI = new Set(`à ạ ai anh bị bởi các cái cả cần càng chỉ chiếc cho chứ chưa có cũng của cùng cứ đã đang đâu để đến đi
điều do đó được gì hay hơn khi không là lại lên lúc mà mình mọi một này nên nếu nhé nhỉ như những nhưng nó
ở phải qua ra rằng rất rồi sau sẽ so sự tại thì theo thế thôi trên trong từ tức và vào vẫn về vì việc với
vừa xong ừ ờ dạ vâng ok okay bên kia nay đây đấy ấy hả nhá nha luôn lắm thật em chị bạn tôi mình chúng ta họ
ông bà cô chú bác thằng con người nào gì sao bao nhiêu vậy thì hôm ngày mai tuần trước khác thêm nữa đều`.split(/\s+/));
  const STOP_EN = new Set(`a about above after again all also am an and any are as at be because been before being below between both
but by can could did do does doing done down during each few for from further had has have having he her here hers him his how i if
in into is it its itself just let me more most my no nor not now of off on once only or other our ours out over own same she should so
some such than that the their them then there these they this those through to too under until up very was we were what when where
which while who whom why will with would you your yeah yes okay ok um uh like right well gonna got get really thing things think know`.split(/\s+/));
  const STOP = new Set([...STOP_VI, ...STOP_EN]);

  const DECISION = W("chốt|quyết định|thống nhất|nhất trí|đồng ý|phê duyệt|duyệt|chọn phương án|sẽ dùng|sẽ theo|decided|decision|agreed|agrees?|let'?s go with|we'?ll go with|approved?|final call");
  const ACTION = W("sẽ|cần phải|cần|phải|nhờ|giao cho|giao|phụ trách|chịu trách nhiệm|hoàn thành|làm nốt|gửi lại|gửi|cập nhật|chuẩn bị|kiểm tra lại|follow up|deadline|hạn chót|will|need to|needs to|have to|has to|action item|to do|todo|take care of|assigned|assign|send|prepare");
  const STRONG = W("sẽ|will|need to|cần|phải|nhờ|giao");
  const DUE = new RegExp(`(?<!${L})(?:(?:trước )?(?:thứ (?:hai|ba|tư|năm|sáu|bảy)|chủ nhật|ngày mai|ngày kia|sáng mai|chiều mai|tối mai|chiều nay|tối nay|hôm nay|cuối (?:ngày|tuần|tháng)|đầu tuần (?:sau|tới)|tuần (?:này|sau|tới)|tháng (?:này|sau|tới)|ngày (?:mùng )?\\p{L}+(?: tháng \\p{L}+)?|\\d{1,2}/\\d{1,2})|(?:by |before |on )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|tomorrow|tonight|today|next (?:week|month)|end of (?:the )?(?:day|week|month)|eod|eow)(?!${L})`, "iu");
  const OWNER = new RegExp(`(?<!${L})(anh|chị|em|bạn|cô|chú|ông|bà|bác) (\\p{L}+)`, "giu");
  const SELF = W("(?:tôi|mình|em|tớ|i|we) (?:sẽ|will|cần|need)|i'll|we'll");
  const Q_END = new RegExp(`(?:\\?|(?<!${L})(?:không|chưa|à|hả|nhỉ|sao|gì|nào|bao giờ|khi nào|ở đâu|bao nhiêu|được không|phải không|đúng không))\\s*$`, "iu");
  const Q_START = /^\s*(liệu|có nên|tại sao|vì sao|làm sao|what|why|how|when|who|where|should|can|could|do|does|is|are)(?![\p{L}])/iu;
  const NOT_NAME = new Set(`ấy ta em chị anh mình này kia đó sẽ cần đã đang cũng có không bên với và là thì ơi nhé nhỉ cho của vẫn còn mới chưa phải được bị đi làm nói hỏi xem biết nghĩ thấy muốn hay`.split(/\s+/));
  const DUE_WORD_OK = new Set("mai kia mười một hai ba bốn năm sáu bảy tám chín".split(" "));

  const fmt = (t) => { t = Math.floor(t); return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; };
  const words = (t) => t.normalize("NFC").toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  const content = (ws) => ws.filter((w) => !STOP.has(w) && w.length > 1 && !/^\d+$/.test(w));
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  function pickLang(segs, force) {
    if (force === "vi" || force === "en") return force;
    let en = 0, all = 0;
    for (const s of segs) { all += s.text.length; if (s.lang === "en") en += s.text.length; }
    return all && en / all > 0.7 ? "en" : "vi";
  }
  function units(segs) {
    const out = [];
    for (const s of segs) {
      const parts = s.lang === "en" ? s.text.split(/(?<=[.!?])\s+/) : [s.text];
      for (const p of parts) if (p.trim()) out.push({ ...s, text: p.trim() });
    }
    return out;
  }
  function keyphrases(us, lang, k = 8) {
    const grams = new Map(), uni = new Map(), inc = (m, key) => m.set(key, (m.get(key) || 0) + 1);
    for (const u of us) {
      const ws = words(u.text);
      for (const w of ws) if (!STOP.has(w) && w.length > 1) inc(uni, w);
      for (const n of [2, 3, 4]) for (let i = 0; i + n <= ws.length; i++) {
        const g = ws.slice(i, i + n);
        if (g.every((w) => !STOP.has(w) && w.length > 1)) inc(grams, g.join(" "));
      }
    }
    const cands = [...grams].filter(([, c]) => c >= 2).sort((a, b) => b[1] * b[0].split(" ").length - a[1] * a[0].split(" ").length || b[0].length - a[0].length);
    const chosen = [];
    for (const [g] of cands) {
      const gw = new Set(g.split(" "));
      if (chosen.some((c) => c.includes(g) || c.split(" ").filter((w) => gw.has(w)).length * 2 >= gw.size)) continue;
      chosen.push(g);
    }
    if (lang === "en") {
      const used = new Set(chosen.join(" ").split(" "));
      for (const [w, c] of [...uni].sort((a, b) => b[1] - a[1])) if (c >= 3 && !used.has(w)) chosen.push(w);
    }
    return chosen.slice(0, k);
  }
  function summary(us) {
    const docs = us.map((u) => content(words(u.text)));
    const tf = new Map(), df = new Map();
    for (const d of docs) { for (const w of d) tf.set(w, (tf.get(w) || 0) + 1); for (const w of new Set(d)) df.set(w, (df.get(w) || 0) + 1); }
    const n = docs.length, scored = [];
    us.forEach((u, i) => {
      const d = docs[i];
      if (words(u.text).length < 6 || !d.length) return;
      let s = 0; for (const w of new Set(d)) s += tf.get(w) * Math.log(1 + n / df.get(w));
      s /= Math.sqrt(d.length);
      if (DECISION.test(u.text) || ACTION.test(u.text)) s *= 1.3;
      scored.push([s, i]);
    });
    const k = Math.max(3, Math.min(7, Math.floor(n / 8) || 3));
    return scored.sort((a, b) => b[0] - a[0]).slice(0, k).map((x) => x[1]).sort((a, b) => a - b).map((i) => us[i]);
  }
  function owner(u) {
    for (const m of u.text.matchAll(OWNER)) if (!NOT_NAME.has(m[2].toLowerCase())) return `${cap(m[1].toLowerCase())} ${cap(m[2].toLowerCase())}`;
    if (SELF.test(u.text)) return u.speaker || "?";
    const en = u.text.match(/^\s*(\p{L}+) (?:will|is going to|needs? to)(?![\p{L}])/iu); // "john will …"
    if (en && !STOP.has(en[1].toLowerCase())) return cap(en[1].toLowerCase());
    return "";
  }
  function pretty(t) {
    return t.replace(OWNER, (all, h, w) => (NOT_NAME.has(w.toLowerCase()) ? all : `${h} ${cap(w)}`));
  }
  function due(t) {
    const m = t.match(DUE); if (!m) return "";
    const d = m[0].trim(), ws = d.toLowerCase().split(" ");
    if (ws[0] === "ngày" && !DUE_WORD_OK.has(ws[1]) && !/\d/.test(d) && !/tháng/i.test(d)) return "";
    return d;
  }
  const isQ = (t) => Q_END.test(t) || Q_START.test(t);

  function analyze(segs, force) {
    const us = units(segs), lang = pickLang(segs, force), decisions = [], actions = [], questions = [];
    for (const u of us) {
      const t = u.text;
      if (words(t).length < 3) continue;
      const q = isQ(t);
      if (DECISION.test(t) && !q) decisions.push(u);
      else if (ACTION.test(t) && !q && (owner(u) || due(t) || STRONG.test(t))) actions.push({ ...u, owner: owner(u), due: due(t) });
      else if (q && content(words(t)).length >= 2) questions.push(u);
    }
    const talk = new Map();
    for (const s of segs) talk.set(s.speaker, (talk.get(s.speaker) || 0) + Math.max(0, s.end - s.start));
    return { lang, units: us, keyphrases: keyphrases(us, lang), summary: summary(us), decisions: decisions.slice(0, 10),
             actions: actions.slice(0, 15), questions: questions.slice(0, 8), talk,
             duration: segs.reduce((a, s) => Math.max(a, s.end), 0) };
  }

  function build(title, segs, force) {
    if (!segs.length) return `# Biên bản cuộc họp: ${title}\n\n_Không ghi nhận được lời thoại nào._\n`;
    const a = analyze(segs, force), vi = a.lang === "vi", T = (v, e) => (vi ? v : e);
    const cite = (u) => `\`[${fmt(u.start)}]\` **${u.speaker}:** ${pretty(u.text)}`;
    const total = [...a.talk.values()].reduce((x, y) => x + y, 0) || 1;
    const share = [...a.talk].sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${Math.round((v * 100) / total)}%`).join(", ");
    const mins = Math.max(1, Math.round(a.duration / 60));
    const md = [`# ${T("Biên bản cuộc họp", "Meeting minutes")}: ${title}`, "",
      T("_Biên bản tự động theo quy tắc (không dùng LLM) — các mục được **trích nguyên văn** từ transcript, nên rà soát lại._",
        "_Rule-based minutes (no LLM) — items are **quoted verbatim** from the transcript; please review._"),
      "", `## ${T("Tóm tắt", "Summary")}`,
      T(`- Thời lượng: ~${mins} phút · ${segs.length} lượt nói · tỉ lệ nói: ${share}`, `- Duration: ~${mins} min · ${segs.length} turns · talk share: ${share}`)];
    if (a.keyphrases.length) md.push(T("- Chủ đề nổi bật: ", "- Key topics: ") + a.keyphrases.join(", "));
    const none = T("_Không phát hiện_", "_None detected_");
    md.push("", `## ${T("Các ý chính", "Key points")}`, ...(a.summary.length ? a.summary.map((u) => `- ${cite(u)}`) : [none]));
    md.push("", `## ${T("Quyết định", "Decisions")}`, ...(a.decisions.length ? a.decisions.map((u) => `- ${cite(u)}`) : [none]));
    md.push("", `## ${T("Việc cần làm", "Action items")}`);
    if (a.actions.length) {
      const unk = T("Chưa rõ", "TBD");
      md.push(T("| Việc | Người phụ trách | Hạn | Thời điểm |", "| Task | Owner | Due | At |"), "|---|---|---|---|");
      for (const x of a.actions) md.push(`| ${pretty(x.text).replace(/\|/g, "/")} | ${x.owner || unk} | ${x.due || unk} | ${fmt(x.start)} |`);
    } else md.push(none);
    md.push("", `## ${T("Câu hỏi còn mở", "Open questions")}`, ...(a.questions.length ? a.questions.map((u) => `- ${cite(u)}`) : [none]));
    md.push("", "---", T("_Tạo bởi MeetScribe — chạy hoàn toàn trong trình duyệt._", "_Generated by MeetScribe — runs entirely in your browser._"), "");
    return md.join("\n");
  }
  window.MSNotes = { build, analyze, pretty, fmt };
})();
