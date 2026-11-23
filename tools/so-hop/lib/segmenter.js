// Cắt luồng audio 16 kHz thành các đoạn lời nói theo năng lượng (VAD nhẹ, 0 MB). Port từ server/meetscribe/segmenter.py
(function () {
  const SR = 16000, FRAME = 480; // 30 ms
  class Segmenter {
    constructor(cfg = {}) {
      this.cfg = Object.assign({ minSilenceMs: 700, maxSegmentS: 20, minSpeechMs: 300, thresholdDb: -45, preRollMs: 300 }, cfg);
      this.pending = new Float32Array(0); this.consumed = 0; this.noiseDb = -60;
      this.preRoll = []; this.seg = []; this.segStart = 0; this.inSpeech = false; this.silence = 0; this.speech = 0;
    }
    isSpeech(fr) {
      let s = 0; for (let i = 0; i < fr.length; i++) s += fr[i] * fr[i];
      const db = 20 * Math.log10(Math.sqrt(s / fr.length) + 1e-10);
      const sp = db > Math.max(this.cfg.thresholdDb, this.noiseDb + 10);
      if (!sp) this.noiseDb = 0.95 * this.noiseDb + 0.05 * db;
      return sp;
    }
    close(out) {
      if (this.seg.length && this.speech * 30 >= this.cfg.minSpeechMs) {
        const n = this.seg.reduce((a, f) => a + f.length, 0), audio = new Float32Array(n);
        let o = 0; for (const f of this.seg) { audio.set(f, o); o += f.length; }
        out.push({ start: this.segStart / SR, audio });
      }
      this.seg = []; this.inSpeech = false; this.silence = 0; this.speech = 0;
    }
    /** x: Float32Array mono 16 kHz → [{start (giây), audio}] */
    feed(x) {
      const out = [];
      const buf = new Float32Array(this.pending.length + x.length); buf.set(this.pending); buf.set(x, this.pending.length);
      const n = Math.floor(buf.length / FRAME) * FRAME;
      this.pending = buf.slice(n);
      const maxFrames = Math.floor((this.cfg.maxSegmentS * 1000) / 30), silNeeded = Math.max(1, Math.floor(this.cfg.minSilenceMs / 30));
      const maxPre = Math.max(1, Math.floor(this.cfg.preRollMs / 30));
      for (let i = 0; i < n; i += FRAME) {
        const fr = buf.slice(i, i + FRAME), pos = this.consumed; this.consumed += FRAME;
        const sp = this.isSpeech(fr);
        if (!this.inSpeech) {
          if (sp) { this.inSpeech = true; this.seg = this.preRoll.concat([fr]); this.segStart = pos - FRAME * this.preRoll.length; this.preRoll = []; this.speech = 1; this.silence = 0; }
          else { this.preRoll.push(fr); if (this.preRoll.length > maxPre) this.preRoll.shift(); }
          continue;
        }
        this.seg.push(fr);
        if (sp) { this.speech++; this.silence = 0; } else this.silence++;
        if (this.silence >= silNeeded) {
          const drop = this.silence - Math.min(this.silence, 7);
          if (drop) this.seg.length -= drop;
          this.close(out);
        } else if (this.seg.length >= maxFrames) {
          this.close(out);
          this.inSpeech = true; this.seg = []; this.segStart = this.consumed; this.speech = 0;
        }
      }
      return out;
    }
    flush() {
      const out = [];
      if (this.inSpeech) { if (this.pending.length) this.seg.push(this.pending); this.close(out); }
      this.pending = new Float32Array(0);
      return out;
    }
  }
  window.MSSegmenter = Segmenter;
})();
