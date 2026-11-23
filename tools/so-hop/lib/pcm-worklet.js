// AudioWorklet: nhận âm thanh ở tần số gốc của thiết bị (44,1/48 kHz…), trộn về mono, đổi tần số lấy mẫu
// về 16 kHz bằng bộ lọc windowed-sinc (chống răng cưa), gửi khối 250 ms về luồng chính.
// Tự làm resample để chạy giống nhau trên Chrome, Edge, Safari/iOS.
const OUT_RATE = 16000, CHUNK = 4000;
class Resampler {
  constructor(inRate) {
    this.ratio = inRate / OUT_RATE;
    this.pass = Math.abs(this.ratio - 1) < 1e-6;
    const fc = 0.5 / Math.max(1, this.ratio) * 0.92;      // tần số cắt (chuẩn hoá theo tần số vào)
    this.half = Math.ceil(12 * Math.max(1, this.ratio));   // nửa độ rộng nhân lọc, tính theo mẫu vào
    this.res = 128;                                        // độ phân giải bảng tra
    const n = this.half * this.res;
    this.table = new Float32Array(n + 2);
    for (let i = 0; i <= n + 1; i++) {
      const d = i / this.res, w = d >= this.half ? 0 : 0.42 + 0.5 * Math.cos(Math.PI * d / this.half) + 0.08 * Math.cos(2 * Math.PI * d / this.half);
      this.table[i] = (d === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * d) / (Math.PI * d)) * w;
    }
    this.buf = new Float32Array(0); this.base = 0; this.t = 0; // t: vị trí mẫu ra kế tiếp (theo trục mẫu vào, tuyệt đối)
  }
  k(d) { d = Math.abs(d) * this.res; const i = d | 0, f = d - i; return i >= this.table.length - 1 ? 0 : this.table[i] + (this.table[i + 1] - this.table[i]) * f; }
  push(x, out) {
    if (this.pass) { for (let i = 0; i < x.length; i++) out(x[i]); return; }
    const nb = new Float32Array(this.buf.length + x.length); nb.set(this.buf); nb.set(x, this.buf.length); this.buf = nb;
    const end = this.base + this.buf.length;
    while (this.t + this.half < end) {
      const c = Math.floor(this.t); let s = 0;
      for (let j = c - this.half + 1; j <= c + this.half; j++) {
        const idx = j - this.base;
        if (idx >= 0) s += this.buf[idx] * this.k(this.t - j);
      }
      out(s); this.t += this.ratio;
    }
    const keep = Math.max(0, Math.floor(this.t) - this.half - this.base);
    if (keep > 0) { this.buf = this.buf.slice(keep); this.base += keep; }
  }
}
class PcmCapture extends AudioWorkletProcessor {
  constructor() {
    super(); this.rs = new Resampler(sampleRate); this.out = new Float32Array(CHUNK); this.n = 0; this.mono = null;
    this.emit = (v) => { this.out[this.n++] = v; if (this.n === CHUNK) { this.port.postMessage(this.out, [this.out.buffer]); this.out = new Float32Array(CHUNK); this.n = 0; } };
  }
  process(inputs) {
    const inp = inputs[0];
    if (inp && inp.length) {
      const a = inp[0], b = inp.length > 1 ? inp[1] : null;
      if (!this.mono || this.mono.length !== a.length) this.mono = new Float32Array(a.length);
      for (let i = 0; i < a.length; i++) this.mono[i] = b ? (a[i] + b[i]) * 0.5 : a[i];
      this.rs.push(this.mono, this.emit);
    }
    return true;
  }
}
if (typeof registerProcessor === "function") registerProcessor("pcm-capture", PcmCapture);
else if (typeof module !== "undefined") module.exports = { Resampler };
