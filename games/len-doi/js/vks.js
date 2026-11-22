/* VKS — Vietnamese Kinship Solver, JavaScript port (Northern dialect).
 * Mirrors vikinship/solver.py, lexicon.py ("bac") and hanviet.py; checked
 * against the Python reference on every ordered pair of random families
 * by tests/test_js_port.py.  Works in browsers (window.VKS) and Node.
 */
(function (root) {
  "use strict";
  const M = "M", F = "F";
  const SENIOR = "senior", JUNIOR = "junior", UNKNOWN = "unknown";
  const MAX_DEPTH = 12, MAX_PATHS = 8;

  // ------------------------------------------------------------ graph
  class Graph {
    constructor() { this.p = new Map(); this.kids = new Map(); }
    /** person: {id, gender, name, father, mother, birthOrder, birthKey, spouses} */
    add(x) {
      const p = { id: x.id, gender: x.gender, name: x.name || "", father: x.father || null,
        mother: x.mother || null, birthOrder: x.birthOrder ?? null, birthKey: x.birthKey ?? null,
        spouses: [] };
      this.p.set(p.id, p);
      return p;
    }
    link() { // build children index and symmetric spouse lists after all adds
      this.kids = new Map();
      for (const p of this.p.values()) {
        for (const par of [p.father, p.mother]) {
          if (par && this.p.has(par)) {
            if (!this.kids.has(par)) this.kids.set(par, []);
            this.kids.get(par).push(p.id);
          }
        }
      }
    }
    marry(a, b) {
      const pa = this.p.get(a), pb = this.p.get(b);
      if (!pa || !pb || a === b) return;
      if (!pa.spouses.includes(b)) pa.spouses.push(b);
      if (!pb.spouses.includes(a)) pb.spouses.push(a);
    }
    get(id) { return this.p.get(id); }
    parents(id) { const p = this.p.get(id); return [p.father, p.mother].filter(x => x && this.p.has(x)); }
    children(id) { return this.kids.get(id) || []; }
    spouses(id) { return this.p.get(id).spouses.slice(); }
    ancestors(id) {
      const found = new Map([[id, [[id]]]]);
      let frontier = [[id]];
      for (let lvl = 0; lvl < MAX_DEPTH; lvl++) {
        const nxt = [], levelNew = new Map();
        for (const path of frontier) {
          for (const par of this.parents(path[path.length - 1])) {
            if (found.has(par)) continue;
            if (!levelNew.has(par)) levelNew.set(par, []);
            const lst = levelNew.get(par);
            if (lst.length < MAX_PATHS) { const np = path.concat([par]); lst.push(np); nxt.push(np); }
          }
        }
        if (!levelNew.size) break;
        for (const [k, v] of levelNew) found.set(k, v);
        frontier = nxt;
      }
      return found;
    }
    /** would setting `par` as a parent of `child` create a cycle? */
    wouldCycle(child, par) { return par === child || this.ancestors(par).has(child); }
  }

  // ---------------------------------------------------------- lexicon (bac)
  const gw = g => (g === M ? "ông" : "bà");
  const gt = g => (g === M ? "trai" : "gái");
  function lexParent(g) { return g === M ? "bố" : "mẹ"; }
  function lineal_up(u, g, side) {
    if (u === 1) return lexParent(g);
    if (u === 2) return gw(g) + ({ noi: " nội", ngoai: " ngoại" }[side] || "");
    if (u === 3) return g === M ? "cụ ông" : "cụ bà";
    if (u === 4) return g === M ? "kỵ ông" : "kỵ bà";
    return `${gw(g)} tổ đời thứ ${u}`;
  }
  const DOWN = { 1: "con", 2: "cháu", 3: "chắt", 4: "chút", 5: "chít" };
  function lineal_down(d, g, side) {
    if (d === 1) return `con ${gt(g)}`;
    if (d === 2) return "cháu" + ({ noi: " nội", ngoai: " ngoại" }[side] || "");
    if (d <= 5) return DOWN[d];
    return `hậu duệ đời thứ ${d}`;
  }
  function sibling_core(sen, g) {
    if (sen === SENIOR) return [g === M ? "anh" : "chị", false];
    if (sen === JUNIOR) return ["em", false];
    return [g === M ? "anh/em" : "chị/em", true];
  }
  function sibling(sen, g, cousin, half) {
    const [core, amb] = sibling_core(sen, g);
    let main = cousin ? core + " họ" : (core === "em" ? `em ${gt(g)}` : core);
    if (half) main = `${main} ${half}`;
    return [main, amb];
  }
  function uncle_core(side, sen, g) {
    const tbl = side === "noi"
      ? (g === M ? ["bác", "chú", "bác/chú"] : ["bác", "cô", "bác/cô"])
      : (g === M ? ["bác", "cậu", "bác/cậu"] : ["bác", "dì", "bác/dì"]);
    if (sen === SENIOR) return [tbl[0], false];
    if (sen === JUNIOR) return [tbl[1], false];
    return [tbl[2], true];
  }
  function generation_prefix(g, gender) {
    if (g === 2) return gw(gender);
    if (g === 3) return "cụ";
    if (g === 4) return "kỵ";
    return `${gw(gender)} tổ`;
  }
  function junior_collateral(absg, cousin) {
    const w = { 1: "cháu", 2: "cháu", 3: "chắt", 4: "chút", 5: "chít" }[absg] || `hậu duệ đời thứ ${absg}`;
    return w + (cousin ? " họ" : "");
  }
  const SPOUSE_OF_UNCLE = { "bác": "bác", "chú": "thím", "cô": "chú", "cậu": "mợ", "dì": "chú",
    "bác/chú": "bác/thím", "bác/cô": "bác/chú", "bác/cậu": "bác/mợ", "bác/dì": "bác/chú" };
  const PREFIX_SWAP = { "ông": "bà", "bà": "ông", "ông tổ": "bà tổ", "bà tổ": "ông tổ" };
  function spouse_of_uncle(core, prefix, cousin) {
    if (!(core in SPOUSE_OF_UNCLE)) return null;
    const pre = PREFIX_SWAP[prefix] ?? prefix;
    return `${pre} ${SPOUSE_OF_UNCLE[core]}${cousin ? " họ" : ""}`.trim();
  }
  function spouse_of_sibling(core, ag, cousin) {
    const h = cousin ? " họ" : "", end = ag === F ? "dâu" : "rể";
    if (core === "anh" || core === "chị") return `${ag === F ? "chị" : "anh"} ${end}${h}`;
    if (core === "em") return `em ${end}${h}`;
    if (core === "anh/em" || core === "chị/em") return `${ag === F ? "chị" : "anh"}/em ${end}${h}`;
    return null;
  }

  // ---------------------------------------------------------- hanviet
  const ASC = { 1: ["phụ", "mẫu"], 2: ["tổ phụ", "tổ mẫu"], 3: ["tằng tổ phụ", "tằng tổ mẫu"], 4: ["cao tổ phụ", "cao tổ mẫu"] };
  const DESC = { 3: "tằng tôn", 4: "huyền tôn", 5: "lai tôn", 6: "côn tôn", 7: "nhưng tôn", 8: "vân tôn" };
  const EXACT = {
    FeB: "bá phụ", FyB: "thúc phụ", FeZ: "cô mẫu", FyZ: "cô mẫu", FZ: "cô mẫu",
    MeB: "cữu phụ", MyB: "cữu phụ", MB: "cữu phụ", MeZ: "di mẫu", MyZ: "di mẫu", MZ: "di mẫu",
    FeBW: "bá mẫu", FyBW: "thẩm mẫu", FeZH: "cô trượng", FyZH: "cô trượng", FZH: "cô trượng",
    MeBW: "cữu mẫu", MyBW: "cữu mẫu", MBW: "cữu mẫu", MeZH: "di trượng", MyZH: "di trượng", MZH: "di trượng",
    FFeB: "bá tổ phụ", FFyB: "thúc tổ phụ", FFeZ: "cô tổ mẫu", FFyZ: "cô tổ mẫu", FFZ: "cô tổ mẫu",
    eBW: "tẩu", eZH: "tỷ phu", yZH: "muội phu", SW: "tức phụ", DH: "nữ tế",
    WF: "nhạc phụ", WM: "nhạc mẫu", H: "phu", W: "thê",
  };
  function hanViet(kintype, kind, ag) {
    if (!kintype) return null;
    const kt = kintype.replace(/h/g, "");
    if (kt in EXACT) return EXACT[kt];
    const fem = ag !== M ? 1 : 0;
    if (kind === "lineal" && /^[FM]+$/.test(kt)) {
      const n = kt.length;
      if (n === 2) return `${kt[0] === "F" ? "nội" : "ngoại"} ${ASC[2][fem]}`;
      return ASC[n] ? ASC[n][fem] : null;
    }
    if (kind === "lineal" && /^[SD]+$/.test(kt)) {
      const n = kt.length;
      if (n === 1) return fem ? "nữ" : "tử";
      if (n === 2) return (kt[0] === "S" ? "tôn" : "ngoại tôn") + (fem ? " nữ" : "");
      return DESC[n] || null;
    }
    if (kind !== "collateral") return null;
    let m = /^([ey])([BZ])$/.exec(kt);
    if (m) return { eB: "huynh", eZ: "tỷ", yB: "đệ", yZ: "muội" }[m[1] + m[2]];
    m = /^([FM])([ey])([BZ])([SD])$/.exec(kt);
    if (m) {
      const word = m[2] === "e" ? (fem ? "tỷ" : "huynh") : (fem ? "muội" : "đệ");
      return `${m[1] === "F" && m[3] === "B" ? "đường" : "biểu"} ${word}`;
    }
    m = /^[ey]?([BZ])([SD])$/.exec(kt);
    if (m) {
      if (m[1] === "B") return m[2] === "D" ? "điệt nữ" : "điệt";
      return m[2] === "D" ? "sanh nữ" : "ngoại sanh";
    }
    return null;
  }

  // ---------------------------------------------------------- solver
  function elder(G, x, y) {
    const a = G.get(x), b = G.get(y);
    if (a.birthOrder != null && b.birthOrder != null && a.birthOrder !== b.birthOrder) return a.birthOrder < b.birthOrder ? -1 : 1;
    if (a.birthKey != null && b.birthKey != null && a.birthKey !== b.birthKey) return a.birthKey < b.birthKey ? -1 : 1;
    return 0;
  }
  const sen = c => ({ "-1": JUNIOR, "1": SENIOR, "0": UNKNOWN }[String(c)]);
  function cmpArr(a, b) {
    for (let i = 0; i < Math.min(a.length, b.length); i++) { if (a[i] < b[i]) return -1; if (a[i] > b[i]) return 1; }
    return a.length - b.length;
  }

  function bloodLink(G, a, b) {
    const A = G.ancestors(a), B = G.ancestors(b);
    let best = null, cands = [];
    for (const [c, paList] of A) {
      if (!B.has(c)) continue;
      const pbList = B.get(c);
      const u = paList[0].length - 1, d = pbList[0].length - 1;
      const key = [u + d, Math.max(u, d)];
      if (best === null || key[0] < best[0] || (key[0] === best[0] && key[1] < best[1])) { best = key; cands = []; }
      if (key[0] === best[0] && key[1] === best[1]) {
        for (const pa of paList) for (const pb of pbList) {
          if (u && d && pa[u - 1] === pb[d - 1]) continue;
          cands.push([pa, pb]);
        }
      }
    }
    if (!cands.length) return null;
    cands.sort((x, y) => {
      const gx = G.get(x[0][x[0].length - 1]).gender !== M ? 1 : 0, gy = G.get(y[0][y[0].length - 1]).gender !== M ? 1 : 0;
      return (gx - gy) || cmpArr(x[0], y[0]) || cmpArr(x[1], y[1]);
    });
    const [pa, pb] = cands[0];
    const distinct = new Set(cands.map(([p, q]) => JSON.stringify([p.slice(1, -1), q.slice(1, -1)])));
    return { u: pa.length - 1, d: pb.length - 1, pa, pb, nPaths: distinct.size };
  }

  const up = (G, id) => (G.get(id).gender === M ? "F" : "M");
  const down = (G, id) => (G.get(id).gender === M ? "S" : "D");
  function kintypeOf(G, bl, s, half) {
    const { u, d, pa, pb } = bl;
    if (d === 0) return pa.slice(1, u + 1).map(p => up(G, p)).join("");
    if (u === 0) return pb.slice(0, d).reverse().map(p => down(G, p)).join("");
    const ups = pa.slice(1, u).map(p => up(G, p)).join("");
    let sib = ({ senior: "e", junior: "y" }[s] || "") + (G.get(pb[d - 1]).gender === M ? "B" : "Z");
    if (half) sib = "h" + sib;
    return ups + sib + pb.slice(0, d - 1).reverse().map(p => down(G, p)).join("");
  }
  const sideUp = (G, path) => (path.length < 2 ? null : (G.get(path[1]).gender === M ? "noi" : "ngoai"));
  function isHalf(G, x, y) {
    const a = G.get(x), b = G.get(y);
    const sf = a.father && a.father === b.father, sm = a.mother && a.mother === b.mother;
    if (sf && sm) return [false, ""];
    if (!(a.father && a.mother && b.father && b.mother)) return [false, ""];
    return [true, sf ? "cùng cha khác mẹ" : "cùng mẹ khác cha"];
  }

  function consanguineal(G, a, b, bl) {
    bl = bl || bloodLink(G, a, b);
    if (!bl) return null;
    const { u, d, pa, pb } = bl, alt = G.get(b), gen = u - d;
    const via = pa.concat(pb.slice(0, -1).reverse());
    const base = { gen, u, d, via, alterGender: alt.gender, nPaths: bl.nPaths, side: null, seniority: null,
      half: false, ambiguous: false, core: "", prefix: "", cousin: false };
    if (d === 0) {
      const side = sideUp(G, pa), term = lineal_up(u, alt.gender, side);
      return { ...base, term, kind: "lineal", side, core: term, kintype: kintypeOf(G, bl, null, false) };
    }
    if (u === 0) {
      const side = G.get(pb[d - 1]).gender === M ? "noi" : "ngoai", term = lineal_down(d, alt.gender, side);
      return { ...base, term, kind: "lineal", side, core: DOWN[d] || term, kintype: kintypeOf(G, bl, null, false) };
    }
    const be = pa[u - 1], ba = pb[d - 1];
    const [half, halfNote] = isHalf(G, be, ba);
    const s = sen(elder(G, be, ba));
    const kt = kintypeOf(G, bl, s, half);
    if (gen === 0) {
      const cousin = u >= 2;
      const [term, amb] = sibling(s, alt.gender, cousin, cousin ? "" : halfNote);
      return { ...base, term, kind: "collateral", side: cousin ? sideUp(G, pa) : null, seniority: s, half,
        ambiguous: amb, kintype: kt, core: sibling_core(s, alt.gender)[0], cousin };
    }
    if (gen > 0) {
      const ii = gen - 1, side = G.get(pa[ii + 1]).gender === M ? "noi" : "ngoai";
      const cousin = !((u - ii) === 2 && d === 1);
      const [core, amb] = uncle_core(side, s, alt.gender);
      const prefix = gen >= 2 ? generation_prefix(gen, alt.gender) : "";
      const term = `${prefix} ${core}${cousin ? " họ" : ""}`.trim();
      return { ...base, term, kind: "collateral", side, seniority: s, half, ambiguous: amb, kintype: kt,
        core, prefix, cousin };
    }
    const cousin = u >= 2, term = junior_collateral(-gen, cousin);
    return { ...base, term, kind: "collateral", seniority: s, half, kintype: kt, core: term.replace(" họ", ""), cousin };
  }

  function spouseOfKinTerm(G, base, alter, x) {
    const ag = G.get(alter).gender, xg = G.get(x).gender;
    const desc = `${ag === F ? "vợ" : "chồng"} của ${base.term}`;
    if (ag === xg) return desc;
    if (base.kind === "lineal" && base.gen === 1) return xg === M ? "mẹ kế" : "bố dượng";
    if (base.kind === "lineal" && base.gen < 0) {
      const w = DOWN[-base.gen];
      return w ? `${w} ${ag === F ? "dâu" : "rể"}` : desc;
    }
    if (base.kind === "collateral") {
      if (base.gen === 0) return spouse_of_sibling(base.core, ag, base.cousin) || desc;
      if (base.gen > 0) return spouse_of_uncle(base.core, base.prefix, base.cousin) || desc;
      return `${base.core} ${ag === F ? "dâu" : "rể"}${base.cousin ? " họ" : ""}`;
    }
    return desc;
  }

  function relateRaw(G, ego, alter) {
    if (ego === alter) return { term: "bản thân", kind: "self", gen: 0, kintype: "", via: [ego] };
    const t = consanguineal(G, ego, alter);
    if (t) return t;
    const ag = G.get(alter).gender;
    if (G.spouses(ego).includes(alter)) {
      return { term: ag === M ? "chồng" : "vợ", kind: "spouse", gen: 0, kintype: ag === M ? "H" : "W", via: [ego, alter], alterGender: ag };
    }
    const cands = [];
    for (const x of G.spouses(alter)) {
      if (x === ego) continue;
      const bl = bloodLink(G, ego, x);
      if (bl) cands.push([bl.u + bl.d, [alter, x].sort(), "B", x, bl]);
    }
    for (const s of G.spouses(ego)) {
      const bl = bloodLink(G, s, alter);
      if (bl) cands.push([bl.u + bl.d, [ego, s].sort(), "C", s, bl]);
    }
    if (cands.length) {
      cands.sort((p, q) => (p[0] - q[0]) || cmpArr(p[1], q[1]));
      const [, , kind, x, bl] = cands[0];
      if (kind === "B") {
        const base = consanguineal(G, ego, x, bl);
        return { ...base, term: spouseOfKinTerm(G, base, alter, x), kind: "spouse_of_kin", alterGender: ag,
          kintype: base.kintype + (ag === M ? "H" : "W"), via: base.via.concat([alter]) };
      }
      const base = consanguineal(G, x, alter, bl);
      const sfx = G.get(x).gender === M ? "chồng" : "vợ";
      const term = base.kind === "lineal" && base.gen === -1 ? `con riêng của ${sfx}` : `${base.term} ${sfx}`;
      return { ...base, term, kind: "kin_of_spouse", kintype: (G.get(x).gender === M ? "H" : "W") + base.kintype,
        via: [ego].concat(base.via) };
    }
    let best = null;
    for (const s of G.spouses(ego)) for (const t2 of G.spouses(alter)) {
      if (t2 === s) continue;
      const bl = bloodLink(G, s, t2);
      if (bl) {
        const key = [bl.u + bl.d, s, t2];
        const better = !best || key[0] < best[0][0] ||
          (key[0] === best[0][0] && cmpArr(key.slice(1), best[0].slice(1)) < 0);
        if (better) best = [key, s, t2, bl];
      }
    }
    if (best) {
      const [, s, t2, bl] = best;
      const base = consanguineal(G, s, t2, bl);
      const term = spouseOfKinTerm(G, base, alter, t2) + (G.get(s).gender === M ? " bên chồng" : " bên vợ");
      return { ...base, term, kind: "spouse_of_spouse_kin", alterGender: ag,
        kintype: (G.get(s).gender === M ? "H" : "W") + base.kintype + (ag === M ? "H" : "W"),
        via: [ego].concat(base.via, [alter]) };
    }
    for (const c of G.children(ego)) for (const y of G.spouses(c)) {
      if (G.parents(y).includes(alter)) {
        return { term: `${gw(ag)} thông gia`, kind: "co_parent_in_law", gen: 0, via: [ego, c, y, alter], alterGender: ag,
          kintype: (G.get(c).gender === M ? "SW" : "DH") + (ag === M ? "F" : "M") };
      }
    }
    return { term: "không có quan hệ", kind: "unrelated", gen: 0, kintype: "", via: [], alterGender: ag };
  }

  /** Kin term for `alter` as seen from `ego` ("alter là gì của ego"). */
  function relate(G, ego, alter) {
    const t = relateRaw(G, ego, alter);
    t.hanViet = (t.kind === "self" || t.kind === "unrelated") ? null : hanViet(t.kintype, t.kind, t.alterGender);
    return t;
  }

  /** gia phả generation numbers: founder = 1; married-in spouses share the partner's number */
  function generationNumbers(G, founder) {
    const gen = new Map([[founder, 1]]), q = [founder];
    while (q.length) {
      const p = q.shift();
      for (const s of G.spouses(p)) if (!gen.has(s)) gen.set(s, gen.get(p));
      for (const c of G.children(p)) if (!gen.has(c)) { gen.set(c, gen.get(p) + 1); q.push(c); }
    }
    return gen;
  }

  const api = { Graph, relate, bloodLink, hanViet, generationNumbers, M, F };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.VKS = api;
})(typeof window !== "undefined" ? window : globalThis);
