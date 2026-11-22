/* Lên Đời — âm lịch Việt Nam (múi giờ +7) và các sự kiện theo mùa (GAME_PLAN §5.3.8).
 * Thuật toán đổi dương ↔ âm lịch của Hồ Ngọc Đức (thiên văn, Jean Meeus). Dùng được ở trình duyệt và Node.
 */
(function (root) {
  "use strict";
  const INT = Math.floor, PI = Math.PI, TZ = 7;
  function jdFromDate(dd, mm, yy) {
    const a = INT((14 - mm) / 12), y = yy + 4800 - a, m = mm + 12 * a - 3;
    let jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - INT(y / 100) + INT(y / 400) - 32045;
    if (jd < 2299161) jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - 32083;
    return jd;
  }
  function jdToDate(jd) {
    let b, c;
    if (jd > 2299160) { const a = jd + 32044; b = INT((4 * a + 3) / 146097); c = a - INT((b * 146097) / 4); } else { b = 0; c = jd + 32082; }
    const d = INT((4 * c + 3) / 1461), e = c - INT((1461 * d) / 4), m = INT((5 * e + 2) / 153);
    return [e - INT((153 * m + 2) / 5) + 1, m + 3 - 12 * INT(m / 10), b * 100 + d - 4800 + INT(m / 10)];
  }
  function newMoon(k) {
    const T = k / 1236.85, T2 = T * T, T3 = T2 * T, dr = PI / 180;
    let jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
    jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
    const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
    const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
    const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
    let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
    C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr) - 0.0004 * Math.sin(dr * 3 * Mpr);
    C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr)) - 0.0074 * Math.sin(dr * (M - Mpr));
    C1 = C1 + 0.0004 * Math.sin(dr * (2 * F + M)) - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
    C1 = C1 + 0.0010 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
    const deltat = T < -11 ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3 : -0.000278 + 0.000265 * T + 0.000262 * T2;
    return jd1 + C1 - deltat;
  }
  function sunLongitude(jdn) { // radian
    const T = (jdn - 2451545.0) / 36525, T2 = T * T, dr = PI / 180;
    const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
    const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
    const DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M) + (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M);
    let L = (L0 + DL) * dr;
    return L - PI * 2 * INT(L / (PI * 2));
  }
  const sunSector = (dayNumber) => INT((sunLongitude(dayNumber - 0.5 - TZ / 24) / PI) * 6);
  const newMoonDay = (k) => INT(newMoon(k) + 0.5 + TZ / 24);
  function lunarMonth11(yy) {
    const k = INT((jdFromDate(31, 12, yy) - 2415021) / 29.530588853);
    const nm = newMoonDay(k);
    return sunSector(nm) >= 9 ? newMoonDay(k - 1) : nm;
  }
  function leapMonthOffset(a11) {
    const k = INT((a11 - 2415021.076998695) / 29.530588853 + 0.5);
    let last, i = 1, arc = sunSector(newMoonDay(k + i));
    do { last = arc; i++; arc = sunSector(newMoonDay(k + i)); } while (arc !== last && i < 14);
    return i - 1;
  }
  /** dương → âm: {day, month, year, leap} */
  function toLunar(dd, mm, yy) {
    const dn = jdFromDate(dd, mm, yy), k = INT((dn - 2415021.076998695) / 29.530588853);
    let monthStart = newMoonDay(k + 1);
    if (monthStart > dn) monthStart = newMoonDay(k);
    let a11 = lunarMonth11(yy), b11 = a11, year;
    if (a11 >= monthStart) { year = yy; a11 = lunarMonth11(yy - 1); } else { year = yy + 1; b11 = lunarMonth11(yy + 1); }
    const day = dn - monthStart + 1, diff = INT((monthStart - a11) / 29);
    let leap = 0, month = diff + 11;
    if (b11 - a11 > 365) { const lm = leapMonthOffset(a11); if (diff >= lm) { month = diff + 10; if (diff === lm) leap = 1; } }
    if (month > 12) month -= 12;
    if (month >= 11 && diff < 4) year -= 1;
    return { day, month, year, leap };
  }
  const CAN = ["Giáp", "Ất", "Bính", "Đinh", "Mậu", "Kỷ", "Canh", "Tân", "Nhâm", "Quý"];
  const CHI = ["Tý", "Sửu", "Dần", "Mão", "Thìn", "Tỵ", "Ngọ", "Mùi", "Thân", "Dậu", "Tuất", "Hợi"];
  const canChi = (y) => `${CAN[(y + 6) % 10]} ${CHI[(y + 8) % 12]}`;
  /** ngày bắt đầu tiết Thanh minh (kinh độ Mặt Trời 15°) trong năm dương yy */
  function thanhMinh(yy) {
    for (let d = 1; d <= 10; d++) {
      const dn = jdFromDate(d, 4, yy), L = sunLongitude(dn + 0.5 - TZ / 24) * 180 / PI;
      if (L >= 15 && L < 30) return d;
    }
    return 5;
  }

  // ---------------------------------------------------------------- sự kiện
  // survey/gold: khái niệm theo chủ đề (bộ chọn câu dùng trước, thiếu thì lấy các khái niệm đã mở)
  const EVENTS = {
    tet: { name: "Tết Nguyên đán", icon: "🧧", desc: "Đi chúc Tết họ hàng: gọi ai là gì cho đúng?", color: "#c0392b",
      survey: ["grand_uncle_paternal", "grand_uncle_maternal", "cousin_age_trap", "cousin_maternal", "affine_aunt_husband", "in_law_siblings", "co_parent_in_law", "maternal_elder_sister"],
      gold: ["uncle_paternal_senior", "uncle_paternal_junior", "aunt_paternal_junior", "maternal_younger_brother", "maternal_younger_sister", "affine_uncle_wife_paternal", "affine_maternal_uncle_wife", "cousin_no_trap", "in_law_parents"] },
    thanh_minh: { name: "Tiết Thanh minh", icon: "🌿", desc: "Tảo mộ, nhớ các cụ các kỵ.", color: "#2f7d5b",
      survey: ["lineal_up_3", "lineal_up_4", "grand_uncle_paternal", "grand_uncle_maternal", "hv_lineal"],
      gold: ["lineal_gp_paternal", "lineal_gp_maternal", "lineal_parent"] },
    gio_to: { name: "Giỗ Tổ Hùng Vương", icon: "🥁", desc: "Mùng 10 tháng 3 — uống nước nhớ nguồn.", color: "#a8741a",
      survey: ["lineal_up_3", "lineal_up_4", "lineal_down_3", "lineal_down_4", "lineal_down_5", "hv_lineal", "hv_uncle_aunt"],
      gold: ["lineal_gp_paternal", "lineal_gp_maternal", "uncle_paternal_senior", "nephew_niece"] },
    vu_lan: { name: "Lễ Vu Lan", icon: "🪷", desc: "Rằm tháng 7 — báo hiếu cha mẹ, ông bà.", color: "#8e44ad",
      survey: ["step_relations", "co_parent_in_law", "in_law_siblings", "sibling_half"],
      gold: ["lineal_parent", "in_law_parents", "lineal_gp_paternal", "lineal_gp_maternal", "sibling_in_law"] },
  };
  /** Sự kiện đang diễn ra vào ngày dương (y, m, d), hoặc null. id gắn với năm âm lịch để mỗi năm có thẻ riêng. */
  function eventOn(yy, mm, dd) {
    const L = toLunar(dd, mm, yy);
    const mk = (key, lunarYear, extra) => ({ key, id: `${key}-${lunarYear}`, year: lunarYear, canChi: canChi(lunarYear), ...EVENTS[key], ...extra });
    if (!L.leap && ((L.month === 12 && L.day >= 23) || (L.month === 1 && L.day <= 10))) {
      const y = L.month === 12 ? L.year + 1 : L.year;
      return mk("tet", y, { title: `Tết ${canChi(y)}` });
    }
    if (!L.leap && L.month === 3 && L.day >= 6 && L.day <= 12) return mk("gio_to", L.year, { title: `Giỗ Tổ Hùng Vương ${canChi(L.year)}` });
    const tm = thanhMinh(yy);
    if (mm === 4 && dd >= tm && dd < tm + 10) return mk("thanh_minh", yy, { title: `Thanh minh ${yy}` });
    if (!L.leap && L.month === 7 && L.day >= 8 && L.day <= 15) return mk("vu_lan", L.year, { title: `Vu Lan ${canChi(L.year)}` });
    return null;
  }
  const api = { toLunar, jdFromDate, jdToDate, canChi, thanhMinh, eventOn, EVENTS };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.LDLunar = api;
})(typeof window !== "undefined" ? window : globalThis);
