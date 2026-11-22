var LD_RULES = {
  XP_GOLD: 10, XP_SURVEY: 15, XP_FREE_TEXT: 5, XP_COMPLETE: 20, XP_BOSS: 100,
  XP_DAILY: 30, XP_EVENT: 50, XP_DAILY_STREAK: 5, XP_DAILY_STREAK_MAX: 50,
  BETA: 0.35, GAMMA: 0.08, TOO_FAST_MS: 700, RT_MAX_MS: 60000, BOSS_LIVES: 3,
};

function ldNorm(s) { return String(s == null ? "" : s).toLowerCase().replace(/\s+/g, " ").trim(); }
function ldComboMult(streak) { return streak >= 8 ? 2.0 : streak >= 5 ? 1.5 : streak >= 3 ? 1.2 : 1.0; }
function ldXAdj(rt, n, hops) { return Math.log(rt) - LD_RULES.BETA * Math.log(Math.max(1, n || 1)) - LD_RULES.GAMMA * (hops || 0); }

/**
 * payload: {player:{id,consent,research_eligible}, session:{id,mode,level,stage,completed,daily_streak},
 *           rt_stats:{median,mad,n}, answers:[{item_id,position,chosen,free_text,rt_ms,too_fast,rt_invalid,n_people,hops,...}]}
 * key: KEY (từ Key.gs)
 * opts.counts(item_id) → {phương án: số lượt} (đã gồm lượt vừa trả lời nếu được lưu), hoặc null
 */
function ldGrade(payload, key, opts) {
  opts = opts || {};
  var session = payload.session || {};
  var answers = (payload.answers || []).slice().sort(function (a, b) { return (a.position || 0) - (b.position || 0); });
  var rs = payload.rt_stats || {};
  var useSpeed = rs.n >= 8 && rs.mad > 0;
  var streak = 0, maxStreak = 0, lives = LD_RULES.BOSS_LIVES, isBoss = session.mode === "journey" && Number(session.stage) === 6;
  var results = [], concepts = {}, community = {};
  var goldTotal = 0, goldCorrect = 0, attnFailed = 0, surveyN = 0, xpAnswers = 0;

  for (var i = 0; i < answers.length; i++) {
    var a = answers[i], k = key.items[a.item_id];
    if (!k) { results.push({ item_id: a.item_id, position: a.position, error: "unknown_item" }); continue; }
    var res = { item_id: a.item_id, position: a.position, role: k.r, concept: k.c, chosen: a.chosen, free_text: a.free_text || null,
      correct: null, xp: 0, speed_bonus: 0, combo_mult: 1, conf: null };
    if (a.rt_ms > 0 && !a.rt_invalid) {
      var xa = ldXAdj(a.rt_ms, a.n_people, a.hops);
      if (useSpeed) { var z = (xa - rs.median) / rs.mad; res.z = Math.round(z * 100) / 100; res.conf = Math.round(100 / (1 + Math.exp(1.5 * z))) / 100; }
    }
    if (k.r === "survey") {
      surveyN++;
      res.xp = LD_RULES.XP_SURVEY;
      var ft = String(a.free_text || "").trim();
      if (a.chosen === "__other__" && ft.length >= 1 && ft.length <= 40 && /[a-zà-ỹđ]/i.test(ft)) res.xp += LD_RULES.XP_FREE_TEXT;
      if (opts.counts) {
        var c = opts.counts(a.item_id) || {}, total = 0, mineKey = a.chosen === "__other__" ? "__other__" : a.chosen;
        for (var o in c) total += c[o];
        var dist = [];
        for (var o2 in c) dist.push({ option: o2, n: c[o2], pct: total ? Math.round(1000 * c[o2] / total) / 10 : 0 });
        dist.sort(function (x, y) { return y.n - x.n; });
        community[a.item_id] = { total: total, dist: dist, mine: mineKey, mine_pct: total && c[mineKey] ? Math.round(1000 * c[mineKey] / total) / 10 : 0 };
      }
      // câu khảo sát: không chấm, không ngắt combo, không mất nén
    } else {
      var ok = false;
      for (var j = 0; j < k.a.length; j++) if (ldNorm(k.a[j]) === ldNorm(a.chosen)) ok = true;
      res.correct = ok; res.answer = k.v;
      if (k.r === "attention") { if (!ok) attnFailed++; }
      else { goldTotal++; if (ok) goldCorrect++; }
      if (ok) {
        streak++; if (streak > maxStreak) maxStreak = streak;
        var base = LD_RULES.XP_GOLD;
        if (useSpeed && res.z != null && res.z < 0 && !a.too_fast && !a.rt_invalid) res.speed_bonus = Math.max(1, Math.min(5, Math.round(-res.z * 2.5)));
        res.combo_mult = ldComboMult(streak);
        res.xp = Math.round((base + res.speed_bonus) * res.combo_mult);
      } else {
        streak = 0;
        if (isBoss) lives = Math.max(0, lives - 1);
      }
    }
    xpAnswers += res.xp;
    if (key.concepts[k.c]) concepts[k.c] = key.concepts[k.c];
    results.push(res);
  }

  var completed = !!session.completed;
  var xpComplete = completed ? LD_RULES.XP_COMPLETE : 0;
  var passed = completed && (!isBoss || lives > 0);
  var xpBoss = isBoss && passed ? LD_RULES.XP_BOSS : 0;
  var xpDaily = 0;
  if (session.mode === "daily" && completed) xpDaily = LD_RULES.XP_DAILY + Math.min(LD_RULES.XP_DAILY_STREAK_MAX, LD_RULES.XP_DAILY_STREAK * (Number(session.daily_streak) || 0));
  var xpEvent = session.mode === "event" && completed ? LD_RULES.XP_EVENT : 0;
  var acc = goldTotal ? goldCorrect / goldTotal : null;
  var stars = !passed ? 0 : acc == null ? 3 : acc >= 0.9 ? 3 : acc >= 0.7 ? 2 : 1;

  return {
    ok: true, bank_version: key.version, session_id: session.id, mode: session.mode, level: session.level, stage: session.stage,
    results: results, concepts: concepts, community: community,
    summary: {
      gold_total: goldTotal, gold_correct: goldCorrect, accuracy: acc, attention_failed: attnFailed, survey_n: surveyN,
      max_combo: maxStreak, lives_left: isBoss ? lives : null, is_boss: isBoss, completed: completed, passed: passed, stars: stars,
      xp: { answers: xpAnswers, completion: xpComplete, boss: xpBoss, daily: xpDaily, event: xpEvent, total: xpAnswers + xpComplete + xpBoss + xpDaily + xpEvent },
    },
  };
}

if (typeof self !== "undefined") { self.ldGrade = ldGrade; self.LD_RULES = LD_RULES; self.ldXAdj = ldXAdj; }
