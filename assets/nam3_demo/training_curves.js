(function () {
  "use strict";

  const STAGES = [
    {
      id: "film",
      short: "1. FiLM",
      title: "Stage 1: FiLM only (activation modulation)",
      badge: "Best: -4.1 dB",
      color: "#ffb02e",
      pts: [[1,2.77],[5,-0.41],[9,1.22],[14,-1.09],[18,-0.46],[22,-1.11],[26,-1.52],[30,-1.71],[34,-2.2],[38,-2.42],[42,-0.49],[46,1.83],[50,-0.06],[54,-1.44],[58,-1.81],[62,-2.76],[66,-2.64],[70,-2.42],[74,-2.06],[78,-2.05],[82,-2.28],[86,-2.64],[90,-2.42],[94,-3.16],[98,-2.57],[102,-1.77],[106,-1.27],[110,-1.83],[114,-2.17],[118,-3.08],[122,-3.54],[126,-3.08],[130,-3.27],[134,-2.22],[138,-3.97],[142,-3.65],[146,-4.12],[150,-4.11],[154,-3.88],[158,-3.8],[162,-4.12],[166,-3.95],[170,-4.24],[174,-3.94],[178,-4.37],[180,-4.13]],
      note: "Scaling and shifting layer activations (plus input gain) stalled around -4 dB. Rescaling activations alone cannot reshape distinct multi-stage preamp filters and tone stacks.",
    },
    {
      id: "lora",
      short: "2. Joint LoRA",
      title: "Stage 2: Joint encoder + rank-8 LoRA (collapsed)",
      badge: "Best: -3.0 dB (<5% below -10)",
      color: "#ff5d73",
      pts: [[1,-0.68],[4,0.16],[7,-1.16],[10,-0.05],[13,-0.57],[16,-0.62],[19,-0.98],[22,-1.58],[25,-1.17],[28,-1.53],[31,-1.79],[34,-1.4],[37,-1.77],[40,-1.76],[43,-1.44],[46,-1.82],[49,-1.43],[52,-1.65],[55,-2.1],[58,-1.85],[61,-1.66],[64,-1.72],[67,-1.6],[70,-1.71],[73,-1.97],[76,-1.79],[79,-2.16],[82,-2.3],[85,-2.45],[88,-2.52],[91,-2.37],[94,-2.54],[97,-2.49],[100,-2.6],[103,-2.67],[106,-2.59],[109,-2.65],[112,-2.74],[115,-2.91],[118,-2.83],[120,-2.89]],
      note: "Scaling to thousands of amps with joint encoder-decoder training and an attractive consistency loss collapsed the latent space into 3.4 effective dimensions: every amp sounded nearly identical.",
    },
    {
      id: "cc48",
      short: "3. CondConv-48",
      title: "Stage 3: Decoder-only + CondConv-48 + timbre diversity loss",
      badge: "Best: -11.9 dB (63% < -10)",
      color: "#26d4ff",
      pts: [[1,-0.12],[2,-0.83],[3,-2.05],[4,-3.04],[5,-2.93],[10,-3.49],[15,-4.38],[20,-4.81],[25,-6.24],[30,-5.96],[35,-6.34],[40,-5.93],[45,-6.8],[50,-7.22],[55,-7.58],[60,-7.65],[65,-7.8],[70,-7.65],[75,-8.52],[80,-8.65],[85,-8.81],[90,-9.44],[95,-9.37],[100,-9.88],[105,-9.91],[110,-10.03],[115,-10.17],[120,-10.2],[125,-10.45],[130,-10.79],[135,-11.18],[140,-10.99],[145,-11.1],[150,-11.16],[155,-11.4],[160,-11.42],[165,-11.53],[170,-11.43],[175,-11.64],[180,-11.85],[185,-11.85],[190,-11.94],[195,-11.87],[200,-11.78]],
      note: "Removing the encoder in Stage 1, letting a hypernetwork blend 48 full-rank convolution templates, and adding a 16-band timbre diversity loss broke straight past -10 dB and restored 99% tonal variety.",
    },
    {
      id: "guitar",
      short: "4. Guitar Calib",
      title: "Stage 4: Real-guitar loudness calibration + tail hard-amp fixes",
      badge: "Best: -14.4 dB (78.1% < -10)",
      color: "#c084fc",
      dashedJoin: [190, -11.94],
      pts: [[191,-11.14],[192,-11.31],[193,-11.44],[194,-11.38],[195,-11.51],[200,-11.77],[205,-12.27],[210,-12.43],[215,-11.93],[220,-12.2],[225,-12.52],[230,-12.39],[235,-12.61],[240,-12.47],[245,-12.52],[250,-12.23],[255,-12.89],[260,-13.02],[265,-13.07],[270,-12.91],[275,-12.84],[280,-13.04],[285,-12.9],[290,-13.33],[295,-13.63],[300,-13.74],[305,-13.78],[310,-13.89],[315,-13.9],[320,-13.87],[325,-13.97],[330,-14.12],[335,-14.23],[340,-14.18],[345,-14.36],[350,-14.26],[355,-14.27],[360,-14.28],[365,-14.26],[370,-14.44]],
      note: "Fine-tuned from Stage 3 after recalibrating amp loudness on real guitar chords (cutting loudness swing from 18.6 to 3.8 dB), relaxing weight caps for metal preamps, and filtering broken high-lag outliers.",
    },
    {
      id: "cc64",
      short: "5. CondConv-64",
      title: "Stage 5: Scaled conditioning (192D z, CondConv-64, H=1024)",
      badge: "Best: -15.4 dB (86.5% < -10)",
      color: "#34e084",
      pts: [[1,-0.55],[3,-3.05],[5,-4.89],[15,-7.69],[25,-9.35],[35,-8.95],[45,-9.58],[55,-9.7],[65,-10.43],[75,-10.58],[85,-10.91],[95,-11.19],[105,-10.96],[115,-11.56],[125,-12.11],[135,-12.17],[145,-12.71],[155,-12.99],[165,-12.82],[175,-13.64],[185,-13.65],[195,-13.79],[205,-13.83],[215,-13.96],[225,-14.19],[235,-14.02],[245,-14.36],[255,-14.36],[265,-14.17],[275,-14.27],[285,-14.53],[295,-14.51],[305,-14.76],[315,-14.81],[325,-14.9],[335,-14.9],[345,-14.9],[355,-15.04],[365,-15.18],[375,-15.25],[385,-15.36],[395,-15.11],[405,-15.25],[415,-15.37],[425,-15.26],[435,-15.38],[440,-15.44]],
      note: "Trained from scratch with a wider embedding (192D) and 64 convolution templates while keeping the exact same 47K audio WaveNet. Crosses -10 dB twice as fast and reaches -15.4 dB (-14.7 dB on real guitar riffs).",
    },
  ];

  class TrainingCurveStory {
    constructor(root) {
      this.root = root;
      this.stageIdx = 0;
      this.progress = 0; // 0..1 draw progress of active curve
      this.autoPlay = true;
      this.started = false;
      this.holdTimer = null;
      this.rafId = null;
      this.drawStart = 0;
      this.hoverX = null;

      this.buildDOM();
      this.setupObserver();
    }

    buildDOM() {
      const pills = STAGES.map(
        (s, i) => `<button class="nam3-tc-pill" data-stage="${i}" style="--sc:${s.color}">${s.short}</button>`
      ).join("");

      this.root.innerHTML = `
        <div class="nam3-card nam3-tc-card">
          <div class="nam3-tc-top">
            <div>
              <div class="nam3-amp-name">Validation ESR Training Curves</div>
              <div class="nam3-tc-sub">Watch each design change stack onto the previous runs (lower dB = closer to original NAM)</div>
            </div>
            <div class="nam3-tc-controls">
              <button class="nam3-mini-btn" data-act="prev">&larr; Prev</button>
              <button class="nam3-mini-btn tc-play" data-act="toggle">&#9208; Pause</button>
              <button class="nam3-mini-btn" data-act="next">Next &rarr;</button>
            </div>
          </div>

          <div class="nam3-tc-pills">${pills}</div>

          <div class="nam3-tc-canvas-wrap">
            <canvas class="nam3-tc-canvas" data-el="canvas"></canvas>
          </div>

          <div class="nam3-tc-callout" data-el="callout"></div>
        </div>
      `;

      this.els = {
        canvas: this.root.querySelector('[data-el="canvas"]'),
        callout: this.root.querySelector('[data-el="callout"]'),
        toggleBtn: this.root.querySelector('[data-act="toggle"]'),
        pills: Array.from(this.root.querySelectorAll(".nam3-tc-pill")),
      };

      this.root.querySelector('[data-act="prev"]').addEventListener("click", () => {
        this.setAuto(false);
        this.jumpTo(Math.max(0, this.stageIdx - 1));
      });
      this.root.querySelector('[data-act="next"]').addEventListener("click", () => {
        this.setAuto(false);
        this.jumpTo((this.stageIdx + 1) % STAGES.length);
      });
      this.els.toggleBtn.addEventListener("click", () => {
        if (this.autoPlay) {
          this.setAuto(false);
        } else {
          this.setAuto(true);
          if (this.stageIdx === STAGES.length - 1 && this.progress >= 1) {
            this.jumpTo(0);
          } else {
            this.scheduleNextAuto();
          }
        }
      });
      this.els.pills.forEach((p) => {
        p.addEventListener("click", () => {
          this.setAuto(false);
          this.jumpTo(parseInt(p.getAttribute("data-stage"), 10));
        });
      });

      const cv = this.els.canvas;
      cv.addEventListener("mousemove", (e) => {
        const rect = cv.getBoundingClientRect();
        this.hoverX = e.clientX - rect.left;
        this.draw();
      });
      cv.addEventListener("mouseleave", () => {
        this.hoverX = null;
        this.draw();
      });
      window.addEventListener("resize", () => this.resize());

      this.resize();
      this.updateCallout();
    }

    setupObserver() {
      if ("IntersectionObserver" in window) {
        const io = new IntersectionObserver(
          (entries) => {
            if (entries.some((e) => e.isIntersecting) && !this.started) {
              this.started = true;
              this.jumpTo(0);
            }
          },
          { threshold: 0.25 }
        );
        io.observe(this.root);
      } else {
        this.started = true;
        this.jumpTo(0);
      }
    }

    setAuto(on) {
      this.autoPlay = on;
      if (!on && this.holdTimer) {
        clearTimeout(this.holdTimer);
        this.holdTimer = null;
      }
      this.syncToggleBtn();
    }

    syncToggleBtn() {
      if (this.autoPlay) {
        this.els.toggleBtn.innerHTML = "&#9208; Pause";
      } else if (this.stageIdx === STAGES.length - 1 && this.progress >= 1) {
        this.els.toggleBtn.innerHTML = "&#9654; Replay";
      } else {
        this.els.toggleBtn.innerHTML = "&#9654; Play";
      }
    }

    resize() {
      const cv = this.els.canvas;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = cv.getBoundingClientRect();
      const w = Math.max(300, rect.width || 860);
      const h = 300;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      this.draw();
    }

    jumpTo(idx) {
      if (this.holdTimer) { clearTimeout(this.holdTimer); this.holdTimer = null; }
      if (this.rafId) { cancelAnimationFrame(this.rafId); this.rafId = null; }
      this.stageIdx = idx;
      this.progress = 0;
      this.drawStart = performance.now();
      this.updateCallout();
      this.syncToggleBtn();

      const dur = 1250;
      const tick = (now) => {
        const u = Math.min(1, (now - this.drawStart) / dur);
        this.progress = 1 - Math.pow(1 - u, 2.2);
        this.draw();
        if (u < 1) {
          this.rafId = requestAnimationFrame(tick);
        } else {
          this.rafId = null;
          this.progress = 1;
          this.draw();
          if (this.autoPlay) this.scheduleNextAuto();
          else this.syncToggleBtn();
        }
      };
      this.rafId = requestAnimationFrame(tick);
    }

    scheduleNextAuto() {
      if (this.holdTimer) clearTimeout(this.holdTimer);
      if (this.stageIdx >= STAGES.length - 1) {
        this.autoPlay = false;
        this.syncToggleBtn();
        return;
      }
      this.holdTimer = setTimeout(() => {
        if (this.autoPlay) this.jumpTo(this.stageIdx + 1);
      }, 3400);
    }

    updateCallout() {
      const s = STAGES[this.stageIdx];
      this.els.pills.forEach((p, i) => {
        p.classList.toggle("active", i === this.stageIdx);
        p.classList.toggle("seen", i < this.stageIdx);
      });
      this.els.callout.style.borderLeftColor = s.color;
      this.els.callout.innerHTML = `
        <div class="nam3-tc-chdr">
          <strong style="color:${s.color}">${s.title}</strong>
          <span class="nam3-tc-badge" style="border-color:${s.color};color:${s.color}">${s.badge}</span>
        </div>
        <p class="nam3-tc-note">${s.note}</p>
      `;
    }

    draw() {
      const cv = this.els.canvas;
      const ctx = cv.getContext("2d");
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = cv.width / dpr;
      const h = cv.height / dpr;
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      const pad = { l: 58, r: 24, t: 20, b: 36 };
      const pw = w - pad.l - pad.r;
      const ph = h - pad.t - pad.b;

      const xMin = 0, xMax = 450;
      const yMax = 3.5, yMin = -17.0; // top = +3.5 dB, bottom = -17 dB (lower is better!)
      const toX = (ep) => pad.l + ((ep - xMin) / (xMax - xMin)) * pw;
      const toY = (db) => pad.t + ((yMax - db) / (yMax - yMin)) * ph;

      // Grid & Y labels
      const yTicks = [0, -4, -8, -10, -12, -16];
      ctx.font = "600 10.5px ui-monospace, Menlo, monospace";
      yTicks.forEach((db) => {
        const y = toY(db);
        const isThresh = db === -10;
        ctx.save();
        ctx.strokeStyle = isThresh ? "rgba(52, 224, 132, 0.55)" : "rgba(120, 148, 190, 0.16)";
        ctx.lineWidth = isThresh ? 1.4 : 1;
        if (isThresh) ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
        ctx.restore();

        ctx.fillStyle = isThresh ? "#4af096" : "#a8bddb";
        ctx.textAlign = "right";
        ctx.fillText(`${db} dB`, pad.l - 8, y + 3.5);
      });

      // Threshold pill on right of -10 dB line
      const y10 = toY(-10);
      ctx.fillStyle = "rgba(15, 41, 30, 0.92)";
      ctx.fillRect(w - pad.r - 134, y10 - 18, 130, 16);
      ctx.fillStyle = "#4af096";
      ctx.textAlign = "right";
      ctx.font = "700 10px ui-monospace, Menlo, monospace";
      ctx.fillText("close match (-10 dB)", w - pad.r - 8, y10 - 6);

      // X grid & epoch labels
      const xTicks = [0, 100, 200, 300, 400];
      ctx.textAlign = "center";
      ctx.font = "600 10.5px ui-monospace, Menlo, monospace";
      xTicks.forEach((ep) => {
        const x = toX(ep);
        ctx.strokeStyle = "rgba(120, 148, 190, 0.12)";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, pad.t); ctx.lineTo(x, h - pad.b); ctx.stroke();
        ctx.fillStyle = "#a8bddb";
        ctx.fillText(`Ep ${ep}`, x, h - pad.b + 16);
      });

      ctx.fillStyle = "#8fa6c7";
      ctx.font = "600 10px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("lower = closer waveform match ↓", pad.l + 6, pad.t + 12);

      // Draw previous stages (translucent ghosts!) + current animated stage!
      const drawCurve = (stage, frac, isActive) => {
        const pts = stage.pts;
        if (!pts.length) return;
        const maxSeg = (pts.length - 1) * frac;
        const fullIdx = Math.floor(maxSeg);
        const rem = maxSeg - fullIdx;

        ctx.save();
        ctx.globalAlpha = isActive ? 1.0 : 0.28;

        // Optional dashed warm-start connector for Stage 4
        if (stage.dashedJoin && frac > 0) {
          ctx.save();
          ctx.setLineDash([4, 3]);
          ctx.strokeStyle = stage.color;
          ctx.lineWidth = isActive ? 1.8 : 1.2;
          ctx.beginPath();
          ctx.moveTo(toX(stage.dashedJoin[0]), toY(stage.dashedJoin[1]));
          ctx.lineTo(toX(pts[0][0]), toY(pts[0][1]));
          ctx.stroke();
          ctx.restore();
        }

        // Glow under active curve
        if (isActive) {
          ctx.shadowColor = stage.color;
          ctx.shadowBlur = 10;
        }
        ctx.strokeStyle = stage.color;
        ctx.lineWidth = isActive ? 2.8 : 1.9;
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.beginPath();

        let lastX = toX(pts[0][0]), lastY = toY(pts[0][1]);
        ctx.moveTo(lastX, lastY);
        for (let i = 1; i <= fullIdx; i++) {
          lastX = toX(pts[i][0]);
          lastY = toY(pts[i][1]);
          ctx.lineTo(lastX, lastY);
        }
        if (fullIdx < pts.length - 1 && rem > 0) {
          const p0 = pts[fullIdx], p1 = pts[fullIdx + 1];
          lastX = toX(p0[0] + (p1[0] - p0[0]) * rem);
          lastY = toY(p0[1] + (p1[1] - p0[1]) * rem);
          ctx.lineTo(lastX, lastY);
        }
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Leading dot on active curve or small endpoint label on ghost curves
        if (isActive) {
          ctx.fillStyle = "#ffffff";
          ctx.beginPath(); ctx.arc(lastX, lastY, 4.5, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = stage.color;
          ctx.lineWidth = 2;
          ctx.stroke();
        } else {
          ctx.fillStyle = stage.color;
          ctx.globalAlpha = 0.65;
          ctx.font = "700 10px ui-monospace, Menlo, monospace";
          const endPt = pts[pts.length - 1];
          const lx = Math.min(w - pad.r - 6, toX(endPt[0]) + 6);
          const ly = toY(endPt[1]) + 3;
          ctx.textAlign = lx > w - pad.r - 70 ? "right" : "left";
          ctx.fillText(stage.short, lx > w - pad.r - 70 ? toX(endPt[0]) - 6 : lx, ly);
        }
        ctx.restore();
      };

      for (let i = 0; i < this.stageIdx; i++) {
        drawCurve(STAGES[i], 1.0, false);
      }
      drawCurve(STAGES[this.stageIdx], this.progress, true);

      // Interactive hover readout on active curve
      if (this.hoverX !== null && this.hoverX >= pad.l && this.hoverX <= w - pad.r) {
        const epHover = xMin + ((this.hoverX - pad.l) / pw) * (xMax - xMin);
        const s = STAGES[this.stageIdx];
        let best = null, bestD = Infinity;
        for (const p of s.pts) {
          const d = Math.abs(p[0] - epHover);
          if (d < bestD) { bestD = d; best = p; }
        }
        if (best && bestD < 25) {
          const hx = toX(best[0]), hy = toY(best[1]);
          ctx.strokeStyle = "rgba(255,255,255,0.22)";
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(hx, pad.t); ctx.lineTo(hx, h - pad.b); ctx.stroke();

          ctx.fillStyle = s.color;
          ctx.beginPath(); ctx.arc(hx, hy, 5, 0, Math.PI * 2); ctx.fill();

          const txt = `Ep ${best[0]}: ${best[1].toFixed(2)} dB`;
          ctx.font = "700 11px ui-monospace, Menlo, monospace";
          const tw = ctx.measureText(txt).width + 14;
          const bx = Math.min(w - pad.r - tw, Math.max(pad.l, hx - tw / 2));
          const by = Math.max(pad.t + 4, hy - 28);
          ctx.fillStyle = "rgba(11,15,24,0.95)";
          ctx.strokeStyle = s.color;
          ctx.lineWidth = 1.2;
          ctx.fillRect(bx, by, tw, 20);
          ctx.strokeRect(bx, by, tw, 20);
          ctx.fillStyle = "#ffffff";
          ctx.textAlign = "left";
          ctx.fillText(txt, bx + 7, by + 14);
        }
      }

      ctx.restore();
    }
  }

  function initAll() {
    document.querySelectorAll(".nam3-training-curves").forEach((el) => {
      if (!el.__nam3TcInit) {
        el.__nam3TcInit = true;
        new TrainingCurveStory(el);
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAll);
  } else {
    initAll();
  }
})();
