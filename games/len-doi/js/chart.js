/* Lên Đời — vẽ sơ đồ gia đình (SVG) từ chart của ngân hàng câu hỏi.
 * chart = {people:[[id,g,by,ord]], parent_of:[[p,c]], spouses:[[x,y]], alter}
 * Bố cục theo đời, từ trên xuống; vợ chồng đứng cạnh nhau; anh chị em theo thứ tự sinh.
 */
(function (root) {
  "use strict";
  const W = 78, AV = 21; let ROW = 118; // khoảng cách ngang, chiều cao hàng, bán kính avatar

  function layout(chart) {
    const P = new Map();
    for (const [id, g, by, ord] of chart.people) P.set(id, { id, g, by, ord, parents: [], kids: [], sp: [], gen: null, x: 0 });
    for (const [p, c] of chart.parent_of) { if (P.has(p) && P.has(c)) { P.get(c).parents.push(p); P.get(p).kids.push(c); } }
    for (const [a, b] of chart.spouses) { if (P.has(a) && P.has(b)) { P.get(a).sp.push(b); P.get(b).sp.push(a); } }
    // đời: BFS từ "a"
    const start = P.has("a") ? "a" : chart.people[0][0];
    P.get(start).gen = 0;
    const q = [start];
    while (q.length) {
      const u = P.get(q.shift());
      const nb = [...u.parents.map((x) => [x, -1]), ...u.kids.map((x) => [x, 1]), ...u.sp.map((x) => [x, 0])];
      for (const [v, d] of nb) { const pv = P.get(v); if (pv.gen == null) { pv.gen = u.gen + d; q.push(v); } }
    }
    for (const p of P.values()) if (p.gen == null) p.gen = 0;
    const gens = [...new Set([...P.values()].map((p) => p.gen))].sort((a, b) => a - b);
    ROW = gens.length >= 5 ? 96 : 118;
    // đơn vị = nhóm vợ chồng trong cùng hàng
    const unitOf = new Map(), units = [];
    for (const p of P.values()) {
      if (unitOf.has(p.id)) continue;
      const mem = [], st = [p.id];
      while (st.length) { const x = st.pop(); if (unitOf.has(x)) continue; unitOf.set(x, null); mem.push(x); for (const s of P.get(x).sp) if (P.get(s).gen === p.gen) st.push(s); }
      const u = { mem, gen: p.gen, x: 0 };
      mem.forEach((m) => unitOf.set(m, u));
      units.push(u);
    }
    const rows = new Map(gens.map((g) => [g, units.filter((u) => u.gen === g)]));
    const born = (id) => { const p = P.get(id); return [p.ord ?? 99, p.by ?? 9999]; };
    const unitBorn = (u) => born(u.mem.find((m) => P.get(m).parents.length) || u.mem[0]);
    const placeRow = (row) => { let x = 0; for (const u of row) { const w = u.mem.length * W; u.x = x + w / 2; x += w + 14; } };
    gens.forEach((g) => placeRow(rows.get(g)));
    const px = (id) => { const u = unitOf.get(id); return u.x + (u.mem.indexOf(id) - (u.mem.length - 1) / 2) * W; };
    const parBary = (u) => { const xs = u.mem.flatMap((m) => P.get(m).parents.map(px)); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null; };
    const kidBary = (u) => { const xs = u.mem.flatMap((m) => P.get(m).kids.map(px)); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null; };
    const orderMembers = (u) => {
      const blood = u.mem.filter((m) => P.get(m).parents.length);
      const inlaw = u.mem.filter((m) => !P.get(m).parents.length);
      const pb = (m) => P.get(m).parents.map(px).reduce((a, b) => a + b, 0) / Math.max(1, P.get(m).parents.length);
      blood.sort((a, b) => pb(a) - pb(b));
      if (!blood.length) { // không ai có bố mẹ trong sơ đồ: chồng trái, vợ phải; người nhiều vợ/chồng ở giữa
        const hub = inlaw.slice().sort((a, b) => P.get(b).sp.length - P.get(a).sp.length)[0];
        const rest = inlaw.filter((m) => m !== hub).sort((a, b) => (P.get(a).g === "M" ? -1 : 1) - (P.get(b).g === "M" ? -1 : 1));
        u.mem = rest.length >= 2 ? [rest[1], hub, rest[0]] : P.get(hub).g === "M" ? [hub, ...rest] : [...rest, hub];
        if (rest.length === 1 && P.get(hub).g === "F" && P.get(rest[0]).g === "M") u.mem = [rest[0], hub];
        return;
      }
      const res = blood.slice();
      inlaw.forEach((m, i) => { if (i % 2 === 0) res.push(m); else res.unshift(m); });
      u.mem = res;
    };
    for (let it = 0; it < 4; it++) {
      for (const g of gens) { // trên → dưới
        const row = rows.get(g);
        row.forEach(orderMembers);
        row.forEach((u, i) => { u._k = parBary(u); u._i = i; });
        row.sort((a, b) => {
          const ka = a._k ?? a.x, kb = b._k ?? b.x;
          if (Math.abs(ka - kb) > 1) return ka - kb;
          const [oa, ya] = unitBorn(a), [ob, yb] = unitBorn(b);
          return oa - ob || ya - yb || a._i - b._i;
        });
        placeRow(row);
      }
      for (const g of gens.slice().reverse()) { // dưới → trên: chỉ sắp các đơn vị không có bố mẹ trong sơ đồ
        const row = rows.get(g);
        if (row.some((u) => parBary(u) != null)) continue;
        row.forEach((u) => { u._k = kidBary(u); });
        row.sort((a, b) => (a._k ?? a.x) - (b._k ?? b.x));
        placeRow(row);
      }
    }
    // căn x: kéo đơn vị về giữa bố mẹ / con, giữ thứ tự và khoảng cách tối thiểu
    for (let it = 0; it < 40; it++) {
      for (const g of gens) {
        const row = rows.get(g);
        for (const u of row) {
          const a = parBary(u), b = kidBary(u);
          const t = a != null && b != null ? (a + b) / 2 : a != null ? a : b;
          if (t != null) u.x += (t - u.x) * 0.5;
        }
        for (let i = 1; i < row.length; i++) { const p = row[i - 1], c = row[i]; const min = p.x + (p.mem.length * W) / 2 + 14 + (c.mem.length * W) / 2; if (c.x < min) c.x = min; }
        for (let i = row.length - 2; i >= 0; i--) { const c = row[i + 1], p = row[i]; const max = c.x - (c.mem.length * W) / 2 - 14 - (p.mem.length * W) / 2; if (p.x > max) p.x = max; }
      }
    }
    let minX = Infinity, maxX = -Infinity;
    for (const p of P.values()) { p.x = px(p.id); minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); }
    const g0 = gens[0];
    for (const p of P.values()) { p.x = p.x - minX + W / 2 + 6; p.y = (p.gen - g0) * ROW + 34; }
    return { P, width: maxX - minX + W + 12, height: gens.length * ROW - 8, gens };
  }

  function person(p, isEgo, isAlter) {
    const male = p.g === "M";
    const cls = `pn ${male ? "m" : "f"}${isEgo ? " ego" : ""}${isAlter ? " alter" : ""}`;
    const body = male
      ? `<path d="M${-12} 15 q0 -11 12 -11 q12 0 12 11 z" class="pb"/><circle cy="-5" r="7.2" class="ph"/><path d="M-7 -8 q7 -6 14 0 q-1 -6 -7 -6 q-6 0 -7 6z" class="hair"/>`
      : `<path d="M-13 15 q0 -12 13 -12 q13 0 13 12 z" class="pb"/><path d="M-9 -2 q-1 -13 9 -13 q10 0 9 13 q-3 4 -9 4 q-6 0 -9 -4z" class="hair"/><circle cy="-5" r="6.6" class="ph"/>`;
    let label = "";
    if (isEgo) label = `<g class="tag ego-tag"><rect x="-19" y="${AV + 4}" width="38" height="17" rx="8.5"/><text y="${AV + 16.5}">Bạn</text></g>${p.by ? `<text class="yr" y="${AV + 33}">${p.by}</text>` : ""}`;
    else label = `<text class="yr" y="${AV + 17}">${p.by ?? ""}</text>`;
    const ord = p.ord ? `<text class="ord" y="${AV + (isEgo ? 45 : 29)}">con thứ ${p.ord}</text>` : "";
    const yrEgo = "";
    const alterFx = isAlter ? `<circle r="${AV + 7}" class="halo"/><circle r="${AV + 7}" class="halo h2"/><g class="qbadge" transform="translate(${AV - 2},${-AV + 2})"><circle r="9"/><text y="4">?</text></g>` : "";
    return `<g class="${cls}" transform="translate(${p.x.toFixed(1)},${p.y.toFixed(1)})">${alterFx}<circle r="${AV}" class="disc"/><g clip-path="url(#avclip)">${body}</g><circle r="${AV}" class="ring"/>${label}${ord}${yrEgo}</g>`;
  }

  function render(chart, opts = {}) {
    const L = layout(chart), P = L.P;
    const ego = opts.ego || "a";
    let edges = "";
    // vợ chồng
    const done = new Set();
    for (const [a, b] of chart.spouses) {
      const pa = P.get(a), pb = P.get(b); if (!pa || !pb) continue;
      const k = [a, b].sort().join(); if (done.has(k)) continue; done.add(k);
      const [l, r] = pa.x < pb.x ? [pa, pb] : [pb, pa];
      edges += `<path class="sp" d="M${l.x + AV} ${l.y - 2}H${r.x - AV}M${l.x + AV} ${l.y + 2}H${r.x - AV}"/>`;
    }
    // bố mẹ → con
    const groups = new Map();
    for (const p of P.values()) {
      if (!p.parents.length) continue;
      const key = p.parents.slice().sort().join("+");
      if (!groups.has(key)) groups.set(key, { par: p.parents.map((x) => P.get(x)), kids: [] });
      groups.get(key).kids.push(p);
    }
    for (const { par, kids } of groups.values()) {
      const y0 = par[0].y;
      const dropX = par.reduce((s, p) => s + p.x, 0) / par.length;
      const startY = par.length > 1 ? y0 : y0 + AV + (par[0].ord ? 34 : 22);
      const barY = kids[0].y - AV - 22;
      const xs = kids.map((k) => k.x).concat([dropX]);
      edges += `<path class="pc" d="M${dropX} ${startY}V${barY}M${Math.min(...xs)} ${barY}H${Math.max(...xs)}${kids.map((k) => `M${k.x} ${barY}V${k.y - AV}`).join("")}"/>`;
    }
    let nodes = "";
    const order = [...P.values()].sort((a, b) => (a.id === chart.alter) - (b.id === chart.alter));
    for (const p of order) nodes += person(p, p.id === ego, p.id === chart.alter);
    const w = Math.max(L.width, 200), h = L.height + 20;
    return `<svg class="chart" viewBox="0 0 ${w.toFixed(0)} ${h}" role="img" aria-label="${opts.label || "Sơ đồ gia đình"}" preserveAspectRatio="xMidYMid meet">
<defs><clipPath id="avclip"><circle r="${AV - 1}"/></clipPath></defs>
<g class="edges">${edges}</g><g class="nodes">${nodes}</g></svg>`;
  }

  root.LDChart = { render, layout };
})(typeof window !== "undefined" ? window : globalThis);
