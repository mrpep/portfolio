(function () {
  "use strict";

  function gainColor(g, alpha) {
    // Cyan (clean) -> Amber (edge) -> Magenta (crunch) -> Red (high-gain)
    let r, gr, b;
    if (g < 0.35) {
      const t = g / 0.35;
      r = Math.round(38 + t * (255 - 38));
      gr = Math.round(212 + t * (176 - 212));
      b = Math.round(255 + t * (46 - 255));
    } else if (g < 0.70) {
      const t = (g - 0.35) / 0.35;
      r = Math.round(255 + t * (245 - 255));
      gr = Math.round(176 + t * (72 - 176));
      b = Math.round(46 + t * (168 - 46));
    } else {
      const t = Math.min(1, (g - 0.70) / 0.30);
      r = Math.round(245 + t * (255 - 245));
      gr = Math.round(72 + t * (68 - 72));
      b = Math.round(168 + t * (82 - 168));
    }
    return `rgba(${r},${gr},${b},${alpha})`;
  }

  function gainLabel(g) {
    if (g < 0.28) return "CLEAN";
    if (g < 0.52) return "EDGE / BLUES";
    if (g < 0.76) return "CRUNCH / ROCK";
    return "HIGH-GAIN / METAL";
  }

  class Nam3UmapExplorer {
    constructor(root) {
      this.root = root;
      this.baseUrl = (root.getAttribute("data-base-url") || "assets/nam3_demo").replace(/\/+$/, "");
      this.data = null;
      this.activeIdx = 0;
      this.hoverFeatIdx = -1;
      this.hoverAny = null;
      this.abMode = "univ"; // "univ" | "orig"
      this.showResidual = true;

      // View transform (zoom + pan)
      this.zoom = 1.0;
      this.panX = 0.5;
      this.panY = 0.5;
      this.dragging = false;
      this.dragMoved = false;
      this.dragStart = { x: 0, y: 0, panX: 0.5, panY: 0.5 };

      // Web Audio state (phase-locked dual-track looping!)
      this.audioCtx = null;
      this.bufferCache = new Map();
      this.playing = false;
      this.srcUniv = null;
      this.srcOrig = null;
      this.gainUniv = null;
      this.gainOrig = null;
      this.loopStartCtxTime = 0;
      this.loopOffset = 0;
      this.loopDur = 4.0;
      this.loadToken = 0;

      this.buildDOM();
      this.loadData();
    }

    buildDOM() {
      this.root.innerHTML = `
        <div class="nam3-card">
          <div class="nam3-header">
            <div class="nam3-title-block">
              <div class="nam3-amp-name" data-el="ampName">Loading 3,258-amp UMAP Galaxy...</div>
              <div class="nam3-meta">
                <span class="nam3-pill cyan" data-el="gainTag">—</span>
                <span class="nam3-pill" data-el="esrTag">shESR: —</span>
                <span class="nam3-pill" data-el="stftTag">MR-STFT: —</span>
                <span class="nam3-pill" data-el="statusTag">Click any bright dot to audition</span>
              </div>
            </div>
            <div class="nam3-controls">
              <button class="nam3-btn" data-el="playBtn">▶ Play Loop</button>
              <div class="nam3-ab-group">
                <button class="nam3-ab-btn active-univ" data-el="btnUniv">UNIVERSAL NAM</button>
                <button class="nam3-ab-btn" data-el="btnOrig">ORIGINAL A2 NAM</button>
              </div>
            </div>
          </div>

          <div class="nam3-map-wrap" data-el="mapWrap">
            <canvas class="nam3-map-canvas" data-el="mapCanvas"></canvas>
            <div class="nam3-tooltip" data-el="tooltip"></div>
            <div class="nam3-map-toolbar">
              <button class="nam3-mini-btn" data-el="zoomIn">+</button>
              <button class="nam3-mini-btn" data-el="zoomOut">−</button>
              <button class="nam3-mini-btn" data-el="zoomFit">Fit</button>
              <button class="nam3-mini-btn" data-el="randBtn">Random Amp</button>
            </div>
            <div class="nam3-legend">
              <span><i class="nam3-dot" style="background:#26d4ff"></i>Clean</span>
              <span><i class="nam3-dot" style="background:#ffb02e"></i>Edge</span>
              <span><i class="nam3-dot" style="background:#f548a8"></i>Crunch</span>
              <span><i class="nam3-dot" style="background:#ff4452"></i>High-Gain</span>
              <span style="border-left:1px solid #2b3a54;padding-left:8px;color:#fff">● Playable (64)</span>
            </div>
          </div>

          <div class="nam3-wave-grid">
            <div class="nam3-wave-panel">
              <div class="nam3-wave-hdr">
                <span data-el="macroTitle">Power-Chord Loop Envelope (click to seek)</span>
                <span><b style="color:#ffb02e">■ Orig</b> &nbsp;<b style="color:#26d4ff">■ Univ</b></span>
              </div>
              <canvas class="nam3-wave-canvas" data-el="macroCanvas"></canvas>
            </div>
            <div class="nam3-wave-panel">
              <div class="nam3-wave-hdr">
                <span>7.5 ms Zoomed Waveform Overlay (48 kHz)</span>
                <label class="nam3-check">
                  <input type="checkbox" checked data-el="resToggle" />
                  <span style="color:#ff5d73">Residual</span>
                </label>
              </div>
              <canvas class="nam3-wave-canvas" data-el="microCanvas"></canvas>
            </div>
          </div>

          <div class="nam3-footer">
            <span data-el="footerInfo">All 3,258 TONE3000 amps mapped by cosine UMAP • Phase-locked mid-riff A/B switching</span>
            <span>Scroll to zoom • Drag to pan • Space = Play/Pause • A/B = Toggle engine</span>
          </div>
        </div>
      `;

      const q = (name) => this.root.querySelector(`[data-el="${name}"]`);
      this.els = {
        ampName: q("ampName"),
        gainTag: q("gainTag"),
        esrTag: q("esrTag"),
        stftTag: q("stftTag"),
        statusTag: q("statusTag"),
        playBtn: q("playBtn"),
        btnUniv: q("btnUniv"),
        btnOrig: q("btnOrig"),
        mapWrap: q("mapWrap"),
        mapCanvas: q("mapCanvas"),
        tooltip: q("tooltip"),
        zoomIn: q("zoomIn"),
        zoomOut: q("zoomOut"),
        zoomFit: q("zoomFit"),
        randBtn: q("randBtn"),
        macroCanvas: q("macroCanvas"),
        macroTitle: q("macroTitle"),
        microCanvas: q("microCanvas"),
        resToggle: q("resToggle"),
        footerInfo: q("footerInfo"),
      };

      this.bindEvents();
      this.startAnimLoop();
    }

    async loadData() {
      try {
        const res = await fetch(`${this.baseUrl}/umap_data.json?v=2`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        this.data = await res.json();
        this.loopDur = this.data.clip_sec || 3.376;
        if (this.els.macroTitle) {
          this.els.macroTitle.textContent = `${this.loopDur.toFixed(2)}s 4/4 Loop Envelope (click to seek)`;
        }
        this.els.footerInfo.textContent =
          `${this.data.total_amps.toLocaleString()} amps • ${this.data.num_featured} playable A/B clips (${this.data.di_name} → ${this.data.cab_ir}) • ${this.data.model_label}`;
        // Start focused on a classic mid/high-gain crunch amp
        const startIdx = Math.floor(this.data.featured.length * 0.62);
        this.selectAmp(startIdx, false);
        this.resizeCanvases();
      } catch (err) {
        this.els.ampName.textContent = `Failed to load UMAP data (${err.message})`;
      }
    }

    resizeCanvases() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      for (const c of [this.els.mapCanvas, this.els.macroCanvas, this.els.microCanvas]) {
        const rect = c.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          c.width = Math.round(rect.width * dpr);
          c.height = Math.round(rect.height * dpr);
        }
      }
      this.drawAll();
    }

    bindEvents() {
      window.addEventListener("resize", () => this.resizeCanvases());

      this.els.playBtn.addEventListener("click", () => {
        if (this.playing) this.stopAudio();
        else this.selectAmp(this.activeIdx, true);
      });

      this.els.btnUniv.addEventListener("click", () => this.setAbMode("univ"));
      this.els.btnOrig.addEventListener("click", () => this.setAbMode("orig"));
      this.els.resToggle.addEventListener("change", (e) => {
        this.showResidual = !!e.target.checked;
        this.drawMicroWave();
      });

      this.els.zoomIn.addEventListener("click", () => { this.zoom = Math.min(10, this.zoom * 1.45); this.drawMap(); });
      this.els.zoomOut.addEventListener("click", () => { this.zoom = Math.max(1, this.zoom / 1.45); this.clampPan(); this.drawMap(); });
      this.els.zoomFit.addEventListener("click", () => { this.zoom = 1; this.panX = 0.5; this.panY = 0.5; this.drawMap(); });
      this.els.randBtn.addEventListener("click", () => {
        if (!this.data) return;
        const r = Math.floor(Math.random() * this.data.featured.length);
        this.selectAmp(r, true);
      });

      const mc = this.els.mapCanvas;
      mc.addEventListener("wheel", (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.22 : 1 / 1.22;
        this.zoom = Math.max(1, Math.min(12, this.zoom * factor));
        this.clampPan();
        this.drawMap();
      }, { passive: false });

      mc.addEventListener("mousedown", (e) => {
        this.dragging = true;
        this.dragMoved = false;
        this.dragStart = { x: e.clientX, y: e.clientY, panX: this.panX, panY: this.panY };
      });

      window.addEventListener("mouseup", () => { this.dragging = false; });

      mc.addEventListener("mousemove", (e) => {
        const rect = mc.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;

        if (this.dragging) {
          const dx = e.clientX - this.dragStart.x;
          const dy = e.clientY - this.dragStart.y;
          if (Math.hypot(dx, dy) > 4) this.dragMoved = true;
          if (this.dragMoved && this.zoom > 1.01) {
            this.panX = this.dragStart.panX - (dx / rect.width) / this.zoom;
            this.panY = this.dragStart.panY + (dy / rect.height) / this.zoom;
            this.clampPan();
            this.drawMap();
            return;
          }
        }
        this.updateHover(mx, my, rect.width, rect.height);
      });

      mc.addEventListener("mouseleave", () => {
        this.hoverFeatIdx = -1;
        this.hoverAny = null;
        this.els.tooltip.style.display = "none";
        this.drawMap();
      });

      mc.addEventListener("click", (e) => {
        if (this.dragMoved || !this.data) return;
        const rect = mc.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const nearest = this.findNearestFeatured(mx, my, rect.width, rect.height);
        if (nearest >= 0) this.selectAmp(nearest, true);
      });

      this.els.macroCanvas.addEventListener("click", (e) => {
        if (!this.data) return;
        const rect = this.els.macroCanvas.getBoundingClientRect();
        const frac = Math.max(0, Math.min(0.99, (e.clientX - rect.left) / rect.width));
        this.loopOffset = frac * this.loopDur;
        if (this.playing) this.selectAmp(this.activeIdx, true);
        else this.drawMacroWave();
      });

      window.addEventListener("keydown", (e) => {
        if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
        if (e.code === "Space") {
          e.preventDefault();
          if (this.playing) this.stopAudio();
          else this.selectAmp(this.activeIdx, true);
        } else if (e.key === "a" || e.key === "A") {
          this.setAbMode("univ");
        } else if (e.key === "b" || e.key === "B") {
          this.setAbMode("orig");
        }
      });
    }

    clampPan() {
      const half = 0.5 / this.zoom;
      this.panX = Math.max(half, Math.min(1 - half, this.panX));
      this.panY = Math.max(half, Math.min(1 - half, this.panY));
    }

    worldToScreen(u, v, w, h) {
      const pad = 22;
      const sx = pad + ((u - this.panX) * this.zoom + 0.5) * (w - 2 * pad);
      const sy = pad + (0.5 - (v - this.panY) * this.zoom) * (h - 2 * pad);
      return [sx, sy];
    }

    findNearestFeatured(mx, my, w, h) {
      if (!this.data) return -1;
      let best = -1, bestD2 = Infinity;
      const feats = this.data.featured;
      for (let i = 0; i < feats.length; i++) {
        const [sx, sy] = this.worldToScreen(feats[i].x, feats[i].y, w, h);
        const d2 = (sx - mx) ** 2 + (sy - my) ** 2;
        if (d2 < bestD2) { bestD2 = d2; best = i; }
      }
      return best;
    }

    updateHover(mx, my, w, h) {
      if (!this.data) return;
      let bestF = -1, bestFD2 = 20 * 20;
      const feats = this.data.featured;
      for (let i = 0; i < feats.length; i++) {
        const [sx, sy] = this.worldToScreen(feats[i].x, feats[i].y, w, h);
        const d2 = (sx - mx) ** 2 + (sy - my) ** 2;
        if (d2 < bestFD2) { bestFD2 = d2; bestF = i; }
      }
      this.hoverFeatIdx = bestF;

      const tip = this.els.tooltip;
      if (bestF >= 0) {
        const f = feats[bestF];
        tip.innerHTML = `<b>${f.name}</b> <span style="color:#4ae0ff">● Click to play</span><br><span style="color:#d6e3f5">shESR: ${f.shesr_db.toFixed(1)} dB | STFT: ${f.mrstft.toFixed(2)}</span>`;
        tip.style.display = "block";
        tip.style.left = Math.min(w - 220, Math.max(8, mx + 14)) + "px";
        tip.style.top = Math.max(8, my - 42) + "px";
      } else {
        // Show nearest background star name if close
        let bestA = null, bestAD2 = 10 * 10;
        for (const a of this.data.all_amps) {
          const [sx, sy] = this.worldToScreen(a[0], a[1], w, h);
          const d2 = (sx - mx) ** 2 + (sy - my) ** 2;
          if (d2 < bestAD2) { bestAD2 = d2; bestA = a; }
        }
        if (bestA) {
          tip.innerHTML = `<b>${bestA[3]}</b> <span style="color:#d6e3f5">(click to snap nearest playable)</span>`;
          tip.style.display = "block";
          tip.style.left = Math.min(w - 240, Math.max(8, mx + 14)) + "px";
          tip.style.top = Math.max(8, my - 28) + "px";
        } else {
          tip.style.display = "none";
        }
      }
      this.drawMap();
    }

    setAbMode(mode) {
      this.abMode = mode;
      this.els.btnUniv.className = "nam3-ab-btn" + (mode === "univ" ? " active-univ" : "");
      this.els.btnOrig.className = "nam3-ab-btn" + (mode === "orig" ? " active-orig" : "");
      if (this.audioCtx && this.gainUniv && this.gainOrig) {
        const now = this.audioCtx.currentTime;
        const gU = mode === "univ" ? 1.0 : 0.0;
        const gO = mode === "orig" ? 1.0 : 0.0;
        this.gainUniv.gain.cancelScheduledValues(now);
        this.gainOrig.gain.cancelScheduledValues(now);
        this.gainUniv.gain.setTargetAtTime(gU, now, 0.008);
        this.gainOrig.gain.setTargetAtTime(gO, now, 0.008);
      }
      this.drawMacroWave();
      this.drawMicroWave();
    }

    async fetchBuffer(relUrl) {
      const fullUrl = `${this.baseUrl}/${relUrl}?v=2`;
      if (this.bufferCache.has(fullUrl)) return this.bufferCache.get(fullUrl);
      const res = await fetch(fullUrl);
      const arr = await res.arrayBuffer();
      const buf = await this.audioCtx.decodeAudioData(arr);
      this.bufferCache.set(fullUrl, buf);
      return buf;
    }

    getCurrentLoopPos() {
      if (!this.playing || !this.audioCtx) return this.loopOffset;
      const dt = this.audioCtx.currentTime - this.loopStartCtxTime;
      return (this.loopOffset + dt) % this.loopDur;
    }

    stopAudio() {
      if (this.playing) this.loopOffset = this.getCurrentLoopPos();
      for (const s of [this.srcUniv, this.srcOrig]) {
        if (s) { try { s.stop(); s.disconnect(); } catch (_) {} }
      }
      this.srcUniv = this.srcOrig = null;
      this.playing = false;
      this.els.playBtn.textContent = "▶ Play Loop";
      this.els.playBtn.classList.remove("play-active");
    }

    async selectAmp(featIdx, autoPlay) {
      if (!this.data || featIdx < 0 || featIdx >= this.data.featured.length) return;
      const prevPos = this.playing ? this.getCurrentLoopPos() : this.loopOffset;
      this.activeIdx = featIdx;
      const f = this.data.featured[featIdx];

      this.els.ampName.textContent = f.name;
      this.els.gainTag.textContent = `${gainLabel(f.gain)} (${Math.round(f.gain * 100)}%)`;
      this.els.esrTag.textContent = `shESR: ${f.shesr_db >= 0 ? "+" : ""}${f.shesr_db.toFixed(1)} dB`;
      this.els.esrTag.className = "nam3-pill " + (f.shesr_db <= -10 ? "good" : "mid");
      this.els.stftTag.textContent = `MR-STFT: ${f.mrstft.toFixed(2)}`;
      this.drawAll();

      if (!autoPlay) return;
      const myToken = ++this.loadToken;
      this.els.statusTag.textContent = "Loading A/B audio...";

      try {
        if (!this.audioCtx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          this.audioCtx = new AC();
        }
        if (this.audioCtx.state === "suspended") await this.audioCtx.resume();

        const [bufU, bufO] = await Promise.all([
          this.fetchBuffer(f.audio_univ),
          this.fetchBuffer(f.audio_orig),
        ]);
        if (myToken !== this.loadToken) return;

        this.stopAudio();
        const targetDur = this.data.clip_sec || Math.min(bufU.duration, bufO.duration);
        this.loopDur = Math.min(targetDur, bufU.duration, bufO.duration);
        this.loopOffset = prevPos % this.loopDur;

        const gU = this.audioCtx.createGain();
        const gO = this.audioCtx.createGain();
        gU.gain.value = this.abMode === "univ" ? 1.0 : 0.0;
        gO.gain.value = this.abMode === "orig" ? 1.0 : 0.0;
        gU.connect(this.audioCtx.destination);
        gO.connect(this.audioCtx.destination);

        const sU = this.audioCtx.createBufferSource();
        const sO = this.audioCtx.createBufferSource();
        sU.buffer = bufU; sU.loop = true; sU.loopStart = 0; sU.loopEnd = this.loopDur;
        sO.buffer = bufO; sO.loop = true; sO.loopStart = 0; sO.loopEnd = this.loopDur;
        sU.connect(gU);
        sO.connect(gO);

        const startAt = this.audioCtx.currentTime + 0.015;
        sU.start(startAt, this.loopOffset);
        sO.start(startAt, this.loopOffset);

        this.srcUniv = sU; this.srcOrig = sO;
        this.gainUniv = gU; this.gainOrig = gO;
        this.loopStartCtxTime = startAt;
        this.playing = true;
        this.els.playBtn.textContent = "⏸ Pause";
        this.els.playBtn.classList.add("play-active");
        this.els.statusTag.textContent = "Playing (click A/B to compare live!)";
      } catch (err) {
        this.els.statusTag.textContent = `Audio error: ${err.message}`;
      }
    }

    drawAll() {
      this.drawMap();
      this.drawMacroWave();
      this.drawMicroWave();
    }

    drawMap() {
      const c = this.els.mapCanvas;
      const ctx = c.getContext("2d");
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = c.width / dpr, h = c.height / dpr;
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      // Subtle background grid
      ctx.strokeStyle = "rgba(64, 84, 118, 0.16)";
      ctx.lineWidth = 1;
      for (let g = 0.2; g <= 0.81; g += 0.2) {
        const [gx, gy] = this.worldToScreen(g, g, w, h);
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
      }

      if (!this.data) { ctx.restore(); return; }

      // 1. All 3,258 amps as translucent background stars
      for (const a of this.data.all_amps) {
        const [sx, sy] = this.worldToScreen(a[0], a[1], w, h);
        if (sx < -4 || sx > w + 4 || sy < -4 || sy > h + 4) continue;
        ctx.fillStyle = gainColor(a[2], 0.34);
        ctx.fillRect(sx - 1.1, sy - 1.1, 2.2, 2.2);
      }

      // 2. 64 Playable featured amps as glowing rings
      const feats = this.data.featured;
      for (let i = 0; i < feats.length; i++) {
        const f = feats[i];
        const [sx, sy] = this.worldToScreen(f.x, f.y, w, h);
        if (sx < -16 || sx > w + 16 || sy < -16 || sy > h + 16) continue;
        const isAct = i === this.activeIdx;
        const isHov = i === this.hoverFeatIdx;
        const rad = isAct ? 7.0 : (isHov ? 6.0 : 4.2);

        if (isAct || isHov) {
          ctx.beginPath();
          ctx.arc(sx, sy, rad + 6, 0, Math.PI * 2);
          ctx.fillStyle = isAct ? "rgba(38, 212, 255, 0.22)" : "rgba(255, 255, 255, 0.14)";
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(sx, sy, rad, 0, Math.PI * 2);
        ctx.fillStyle = gainColor(f.gain, 0.95);
        ctx.fill();
        ctx.lineWidth = isAct ? 2.2 : 1.1;
        ctx.strokeStyle = isAct ? "#ffffff" : "rgba(255,255,255,0.65)";
        ctx.stroke();
      }
      ctx.restore();
    }

    drawMacroWave() {
      const c = this.els.macroCanvas;
      const ctx = c.getContext("2d");
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = c.width / dpr, h = c.height / dpr;
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      const mid = h / 2;
      ctx.strokeStyle = "rgba(80, 102, 140, 0.35)";
      ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(w, mid); ctx.stroke();

      if (!this.data) { ctx.restore(); return; }
      const f = this.data.featured[this.activeIdx];
      const oArr = f.macro_orig, uArr = f.macro_univ;
      const n = oArr.length;
      const ampScale = (h * 0.44);

      const drawEnv = (arr, fill, stroke) => {
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const x = (i / (n - 1)) * w;
          const y = mid - arr[i] * ampScale;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        for (let i = n - 1; i >= 0; i--) {
          const x = (i / (n - 1)) * w;
          const y = mid + arr[i] * ampScale;
          ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      };

      drawEnv(oArr, this.abMode === "orig" ? "rgba(255,176,46,0.34)" : "rgba(255,176,46,0.18)", "rgba(255,176,46,0.88)");
      drawEnv(uArr, this.abMode === "univ" ? "rgba(38,212,255,0.30)" : "rgba(38,212,255,0.14)", "rgba(38,212,255,0.92)");

      // Live playhead
      const frac = this.getCurrentLoopPos() / Math.max(0.01, this.loopDur);
      const px = frac * w;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, h); ctx.stroke();
      ctx.restore();
    }

    drawMicroWave() {
      const c = this.els.microCanvas;
      const ctx = c.getContext("2d");
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = c.width / dpr, h = c.height / dpr;
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      const mid = h / 2;
      ctx.strokeStyle = "rgba(80, 102, 140, 0.30)";
      ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(w, mid); ctx.stroke();

      if (!this.data) { ctx.restore(); return; }
      const f = this.data.featured[this.activeIdx];
      const oArr = f.micro_orig, uArr = f.micro_univ;
      const n = oArr.length;
      const ampScale = h * 0.43;

      const plotLine = (arr, color, lw, dash) => {
        ctx.beginPath();
        ctx.setLineDash(dash || []);
        for (let i = 0; i < n; i++) {
          const x = (i / (n - 1)) * w;
          const y = mid - arr[i] * ampScale;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = lw;
        ctx.stroke();
        ctx.setLineDash([]);
      };

      if (this.showResidual) {
        const res = new Array(n);
        for (let i = 0; i < n; i++) res[i] = oArr[i] - uArr[i];
        plotLine(res, "rgba(255, 93, 115, 0.42)", 1.1, []);
      }
      plotLine(oArr, "#ffb02e", 2.0, []);
      plotLine(uArr, "#26d4ff", 1.7, []);
      ctx.restore();
    }

    startAnimLoop() {
      const tick = () => {
        if (this.playing) this.drawMacroWave();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  }

  function initAll() {
    document.querySelectorAll(".nam3-explorer").forEach((el) => {
      if (!el.__nam3Init) {
        el.__nam3Init = new Nam3UmapExplorer(el);
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAll);
  } else {
    initAll();
  }
})();
