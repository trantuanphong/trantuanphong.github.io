/* Lên Đời — đồ họa & hiệu ứng: nhà thờ họ dựng dần, hạt ánh vàng, âm thanh trống chiêng, thẻ chia sẻ. */
(function (root) {
  "use strict";
  const reduced = () => document.documentElement.classList.contains("reduce-motion") || matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ------------------------------------------------------------- nhà thờ họ
  const PARTS = ["Cột son", "Mái ngói", "Hoành phi", "Câu đối", "Bàn thờ", "Lư hương", "Đèn lồng", "Sân gạch", "Cổng tam quan"];
  function temple(built, fresh = -1) {
    const on = (i) => (built > i ? "" : " off") + (fresh === i ? " fresh" : "");
    const smoke = [0, 1, 2].map((i) => `<path class="smoke s${i}" d="M180 ${150 - i} c-6 -10 6 -18 0 -28 c-6 -10 6 -18 0 -28"/>`).join("");
    return `<svg class="temple" viewBox="0 0 360 250" role="img" aria-label="Nhà thờ họ: đã dựng ${built}/9 phần">
<defs>
  <linearGradient id="tsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="sky0"/><stop offset="1" class="sky1"/></linearGradient>
  <linearGradient id="troof" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a2a22"/><stop offset="1" stop-color="#3a1712"/></linearGradient>
  <linearGradient id="tgold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3d27a"/><stop offset=".5" stop-color="#c9962b"/><stop offset="1" stop-color="#f0cf75"/></linearGradient>
  <linearGradient id="tcol" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7d1d14"/><stop offset=".45" stop-color="#b8372a"/><stop offset="1" stop-color="#6e1810"/></linearGradient>
  <radialGradient id="tglow"><stop offset="0" stop-color="#ffd98a" stop-opacity=".9"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient>
  <pattern id="tbrick" width="20" height="10" patternUnits="userSpaceOnUse"><rect width="20" height="10" fill="#b8613f"/><path d="M0 .5H20M0 5.5H20M10 .5V5.5M0 5.5V10M20 5.5V10" stroke="#8f4528" stroke-width="1"/></pattern>
  <pattern id="ttile" width="8" height="6" patternUnits="userSpaceOnUse"><rect width="8" height="6" fill="url(#troof)"/><path d="M0 6 q4 -5 8 0" fill="none" stroke="#7a3a2c" stroke-width="1"/></pattern>
</defs>
<rect width="360" height="250" fill="url(#tsky)"/>
<circle class="sun" cx="292" cy="54" r="22"/>
<g class="cloud c1"><ellipse cx="60" cy="48" rx="26" ry="8"/><ellipse cx="78" cy="42" rx="16" ry="8"/></g>
<g class="cloud c2"><ellipse cx="250" cy="30" rx="22" ry="6"/><ellipse cx="236" cy="26" rx="12" ry="6"/></g>
<path class="hill h1" d="M0 170 Q60 120 120 160 T240 150 T360 160 V250 H0Z"/>
<path class="hill h2" d="M0 185 Q90 150 170 178 T360 172 V250 H0Z"/>
<!-- 8: sân gạch -->
<g class="part p7${on(7)}"><path d="M30 214 H330 L360 250 H0Z" fill="url(#tbrick)"/><path d="M30 214H330" stroke="#6d3018" stroke-width="2"/></g>
<!-- nền móng (luôn có) -->
<g class="base"><rect x="62" y="196" width="236" height="18" rx="2" fill="#9aa39d"/><rect x="54" y="208" width="252" height="8" rx="2" fill="#7f8984"/><path d="M150 214h60l6 8h-72z" fill="#8a948f"/></g>
<!-- 1: cột -->
<g class="part p0${on(0)}">${[84, 132, 228, 276].map((x) => `<rect x="${x - 6}" y="112" width="12" height="86" fill="url(#tcol)"/><rect x="${x - 8}" y="192" width="16" height="6" fill="#5b4a3a"/>`).join("")}
  <rect x="78" y="108" width="204" height="8" fill="#5b2c20"/></g>
<!-- 5: bàn thờ -->
<g class="part p4${on(4)}"><rect x="146" y="164" width="68" height="8" rx="1" fill="#5b2c20"/><rect x="150" y="172" width="60" height="24" fill="#3d1a12"/><path d="M152 176h56M152 190h56" stroke="url(#tgold)" stroke-width="1.5"/><rect x="176" y="178" width="8" height="8" fill="url(#tgold)"/></g>
<!-- 6: lư hương + khói -->
<g class="part p5${on(5)}"><circle cx="180" cy="150" r="22" fill="url(#tglow)" class="glow"/><path d="M168 164 q0 -12 12 -12 q12 0 12 12z" fill="url(#tgold)"/><rect x="171" y="149" width="18" height="3" rx="1" fill="#a0761e"/>
  <path d="M175 150V136M180 150V132M185 150V136" stroke="#7b2a1c" stroke-width="1.4"/><circle cx="175" cy="136" r="1.4" class="ember"/><circle cx="180" cy="132" r="1.4" class="ember"/><circle cx="185" cy="136" r="1.4" class="ember"/>
  <g class="smokes">${smoke}</g></g>
<!-- 2: mái -->
<g class="part p1${on(1)}">
  <path d="M40 112 Q60 104 70 86 H290 Q300 104 320 112 Q300 110 286 100 H74 Q60 110 40 112Z" fill="url(#ttile)"/>
  <path d="M40 112 Q30 104 34 94 Q38 104 52 106" fill="#5a2a22"/><path d="M320 112 Q330 104 326 94 Q322 104 308 106" fill="#5a2a22"/>
  <path d="M86 86 Q110 70 124 50 H236 Q250 70 274 86Z" fill="url(#ttile)"/>
  <path d="M120 50 H240" stroke="#3a1712" stroke-width="5" stroke-linecap="round"/>
  <path d="M120 50 q-10 -2 -12 -12 q8 4 14 2" fill="#3a1712"/><path d="M240 50 q10 -2 12 -12 q-8 4 -14 2" fill="#3a1712"/>
  <circle cx="180" cy="40" r="7" fill="url(#tgold)"/><path d="M150 46 q8 -8 20 -4 M210 46 q-8 -8 -20 -4" stroke="url(#tgold)" stroke-width="2.4" fill="none" stroke-linecap="round"/>
  <path d="M74 100 H286" stroke="url(#tgold)" stroke-width="1.5"/></g>
<!-- 3: hoành phi -->
<g class="part p2${on(2)}"><rect x="128" y="117" width="104" height="22" rx="3" fill="#3d1a12"/><rect x="131" y="120" width="98" height="16" rx="2" fill="none" stroke="url(#tgold)" stroke-width="1.4"/>
  <text x="180" y="132" class="hp" textLength="90" lengthAdjust="spacingAndGlyphs">UỐNG NƯỚC NHỚ NGUỒN</text></g>
<!-- 4: câu đối -->
<g class="part p3${on(3)}">${[84, 276].map((x) => `<rect x="${x - 5}" y="120" width="10" height="62" rx="1.5" fill="#2f1510"/><g fill="url(#tgold)">${[0, 1, 2, 3, 4].map((i) => `<rect x="${x - 2.5}" y="${125 + i * 11}" width="5" height="6" rx="1"/>`).join("")}</g>`).join("")}</g>
<!-- 7: đèn lồng -->
<g class="part p6${on(6)}">${[106, 254].map((x, i) => `<g class="lantern l${i}" style="transform-origin:${x}px 100px"><path d="M${x} 100V110" stroke="#3a1712"/><ellipse cx="${x}" cy="120" rx="9" ry="11" fill="#d33a28"/><ellipse cx="${x}" cy="120" rx="4" ry="11" fill="#f05a3c" opacity=".6"/><rect x="${x - 4}" y="108" width="8" height="3" fill="url(#tgold)"/><rect x="${x - 4}" y="130" width="8" height="3" fill="url(#tgold)"/><path d="M${x} 133v7" stroke="#f3c64f" stroke-width="1.5"/><circle cx="${x}" cy="120" r="14" fill="url(#tglow)" class="glow"/></g>`).join("")}</g>
<!-- 9: cổng tam quan (trụ biểu hai bên) -->
<g class="part p8${on(8)}">${[18, 342].map((x) => `<rect x="${x - 9}" y="150" width="18" height="98" fill="#c9c2b0"/><rect x="${x - 12}" y="144" width="24" height="8" fill="#a99f88"/><path d="M${x - 8} 144 q8 -16 16 0z" fill="#a99f88"/><circle cx="${x}" cy="128" r="6" fill="url(#tgold)"/><path d="M${x} 134v10" stroke="#a99f88" stroke-width="4"/><rect x="${x - 4}" y="160" width="8" height="70" fill="#b3ab96"/>`).join("")}</g>
</svg>`;
  }

  // ------------------------------------------------------------- hạt ánh vàng
  function burst(opts = {}) {
    if (reduced()) return;
    const cv = document.createElement("canvas");
    cv.className = "fx-canvas";
    document.body.appendChild(cv);
    const dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    const ctx = cv.getContext("2d"); ctx.scale(dpr, dpr);
    const ox = opts.x ?? W / 2, oy = opts.y ?? H * 0.62, n = opts.n ?? 90;
    const cols = ["#f6d77c", "#e8b847", "#fff1c1", "#d9822b", "#c2402e"];
    const ps = Array.from({ length: n }, () => ({
      x: ox + (Math.random() - 0.5) * 60, y: oy + (Math.random() - 0.5) * 20,
      vx: (Math.random() - 0.5) * 3.2, vy: -2 - Math.random() * 5.5, r: 1.5 + Math.random() * 3.2,
      c: cols[(Math.random() * cols.length) | 0], life: 0, max: 70 + Math.random() * 60, rot: Math.random() * 6, petal: Math.random() < 0.35,
    }));
    let raf;
    const step = () => {
      ctx.clearRect(0, 0, W, H);
      let alive = 0;
      for (const p of ps) {
        if (p.life > p.max) continue; alive++;
        p.life++; p.x += p.vx + Math.sin(p.life / 9) * 0.4; p.y += p.vy; p.vy += 0.035; p.vx *= 0.99; p.rot += 0.08;
        const a = 1 - p.life / p.max;
        ctx.globalAlpha = Math.max(0, a); ctx.fillStyle = p.c;
        if (p.petal) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.beginPath(); ctx.ellipse(0, 0, p.r * 1.8, p.r * 0.8, 0, 0, 7); ctx.fill(); ctx.restore(); }
        else { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); ctx.globalAlpha = a * 0.3; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 3, 0, 7); ctx.fill(); }
      }
      if (alive) raf = requestAnimationFrame(step); else cv.remove();
    };
    raf = requestAnimationFrame(step);
    setTimeout(() => { cancelAnimationFrame(raf); cv.remove(); }, 2600);
  }

  // ------------------------------------------------------------- âm thanh (WebAudio, mặc định tắt)
  let ac = null;
  const audio = () => (ac ||= new (window.AudioContext || window.webkitAudioContext)());
  function tone(f, t0, dur, type = "sine", gain = 0.2) {
    const a = audio(), o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, a.currentTime + t0);
    g.gain.linearRampToValueAtTime(gain, a.currentTime + t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t0 + dur);
    o.connect(g).connect(a.destination); o.start(a.currentTime + t0); o.stop(a.currentTime + t0 + dur + 0.05);
  }
  function drum(t0 = 0, gain = 0.5) {
    const a = audio(), o = a.createOscillator(), g = a.createGain();
    o.frequency.setValueAtTime(140, a.currentTime + t0); o.frequency.exponentialRampToValueAtTime(48, a.currentTime + t0 + 0.25);
    g.gain.setValueAtTime(gain, a.currentTime + t0); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + t0 + 0.4);
    o.connect(g).connect(a.destination); o.start(a.currentTime + t0); o.stop(a.currentTime + t0 + 0.45);
  }
  const SFX = {
    tap() { tone(660, 0, 0.07, "triangle", 0.08); },
    bell() { tone(880, 0, 1.2, "sine", 0.12); tone(1320, 0, 0.9, "sine", 0.05); },
    good() { tone(523, 0, 0.18, "triangle", 0.1); tone(784, 0.09, 0.3, "triangle", 0.1); },
    bad() { tone(220, 0, 0.25, "sine", 0.1); },
    levelup() { drum(0); drum(0.18, 0.4); drum(0.36, 0.6); [196, 233, 294, 392, 523].forEach((f) => tone(f, 0.5, 2.2, "sine", 0.07)); tone(1046, 0.55, 1.6, "sine", 0.04); },
  };
  function sfx(name) { try { if (root.LD_SOUND && SFX[name]) SFX[name](); } catch (e) {} }

  // ------------------------------------------------------------- thẻ chia sẻ (PNG)
  async function shareCard({ level, title, doi, accuracy, url }) {
    const c = document.createElement("canvas"); c.width = 1080; c.height = 1080;
    const x = c.getContext("2d");
    try { await document.fonts.ready; } catch (e) {}
    const g = x.createLinearGradient(0, 0, 0, 1080); g.addColorStop(0, "#8e2418"); g.addColorStop(1, "#4a120c");
    x.fillStyle = g; x.fillRect(0, 0, 1080, 1080);
    // hoa văn
    x.globalAlpha = 0.08; x.strokeStyle = "#f3d27a"; x.lineWidth = 3;
    for (let i = -1080; i < 1080; i += 60) { x.beginPath(); x.arc(540 + i, 1180, 520, Math.PI, 2 * Math.PI); x.stroke(); }
    x.globalAlpha = 1;
    x.strokeStyle = "#e8c063"; x.lineWidth = 10; x.strokeRect(40, 40, 1000, 1000); x.lineWidth = 3; x.strokeRect(62, 62, 956, 956);
    // mái nhà
    x.fillStyle = "#e8c063";
    x.beginPath(); x.moveTo(250, 330); x.quadraticCurveTo(320, 300, 360, 230); x.lineTo(720, 230); x.quadraticCurveTo(760, 300, 830, 330); x.quadraticCurveTo(760, 320, 700, 280); x.lineTo(380, 280); x.quadraticCurveTo(320, 320, 250, 330); x.fill();
    x.fillRect(420, 190, 240, 14); x.beginPath(); x.arc(540, 172, 20, 0, 7); x.fill();
    x.textAlign = "center"; x.fillStyle = "#fff4d6";
    x.font = "700 64px 'Noto Serif', Georgia, serif"; x.fillText("Tôi đã Lên Đời " + doi, 540, 440);
    x.fillStyle = "#f3d27a"; x.font = "700 92px 'Noto Serif', Georgia, serif"; x.fillText(title, 540, 570);
    x.fillStyle = "#fff4d6"; x.font = "500 44px 'Be Vietnam Pro', Arial, sans-serif"; x.fillText("Cấp " + level + (accuracy != null ? ` · ${Math.round(accuracy * 100)}% không nhầm vai vế` : ""), 540, 660);
    x.font = "400 36px 'Be Vietnam Pro', Arial, sans-serif"; x.globalAlpha = 0.85;
    x.fillText("Bạn có gọi đúng họ hàng không?", 540, 790);
    x.globalAlpha = 1; x.fillStyle = "#e8c063"; x.font = "700 40px 'Be Vietnam Pro', Arial, sans-serif"; x.fillText("Chơi “Lên Đời” ↗", 540, 860);
    // con dấu
    x.save(); x.translate(860, 930); x.rotate(-0.12); x.strokeStyle = "#f3d27a"; x.lineWidth = 6; x.strokeRect(-70, -70, 140, 140);
    x.fillStyle = "#f3d27a"; x.font = "700 46px 'Noto Serif', serif"; x.fillText("LÊN", 0, -8); x.fillText("ĐỜI", 0, 44); x.restore();
    const blob = await new Promise((r) => c.toBlob(r, "image/png"));
    const file = new File([blob], `len-doi-cap-${level}.png`, { type: "image/png" });
    const text = `Tôi đã Lên Đời ${doi} — ${title}. Thử xem bạn có gọi đúng họ hàng không!`;
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], text, url }); return "shared"; } catch (e) { if (e.name === "AbortError") return "cancel"; }
    }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return "downloaded";
  }

  root.LDFX = { temple, PARTS, burst, sfx, shareCard, reduced };
})(window);
