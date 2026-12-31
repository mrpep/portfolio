(function () {
  "use strict";

  const BASE_K = [0.14, -0.22, 0.68, 0.28, -0.14, 0.06];
  const TEMPLATES = [
    { name: "B1 (bright)", color: "#26d4ff", k: [-0.35, 0.58, -0.58, 0.45, -0.22, 0.12] },
    { name: "B2 (warm)", color: "#ffb02e", k: [0.24, 0.44, 0.54, 0.38, 0.22, 0.10] },
    { name: "B3 (tight)", color: "#f548a8", k: [-0.14, -0.42, 0.88, -0.46, 0.16, -0.06] },
  ];
  const TONE_PRESETS = {
    clean: { label: "Clean Combo", alphas: [0.80, 0.55, -0.35], desc: "High bright & warm scales, negative tight scale for open clean headroom." },
    crunch: { label: "British Crunch", alphas: [0.25, 0.70, 0.55], desc: "Balanced warm midrange with moderate tight attack." },
    metal: { label: "High-Gain Metal", alphas: [-0.65, -0.20, 0.95], desc: "Strong positive tight scale and negative bright scale before heavy clipping." },
  };

  const CRUMBS = {
    nam: [{ id: "nam", label: "NAM WaveNet" }],
    cond: [{ id: "cond", label: "Conditioning" }],
    film: [
      { id: "cond", label: "Conditioning" },
      { id: "film", label: "FiLM (Activations)" },
    ],
    condconv: [
      { id: "cond", label: "Conditioning" },
      { id: "condconv", label: "CondConv-64 (Weights)" },
    ],
  };

  const DEPTH = { nam: 0, cond: 0, film: 1, condconv: 1 };

  class MasterDetailArchExplorer {
    constructor(root) {
      this.root = root;
      this.view = "cond";
      this.gamma = 1.4;
      this.beta = 0.25;
      this.tone = "crunch";
      this.alphas = TONE_PRESETS.crunch.alphas.slice();
      this.animId = null;
      this.buildShell();
      this.renderDetail("cond", "none");
    }

    buildShell() {
      this.root.innerHTML = `
        <div class="nam3-card nam3-arch-card">
          <!-- ALWAYS-VISIBLE COMPACT OVERVIEW MAP ON TOP -->
          <div class="nam3-minimap">
            <div class="nam3-mm-hdr">
              <span class="nam3-mm-title">Overall Architecture</span>
              <span class="nam3-mm-hint">Click <b>Conditioning</b> or <b>NAM</b> to inspect below</span>
            </div>

            <div class="nam3-mm-grid">
              <!-- Row 1: Amp Model -> Conditioning -->
              <div class="nam3-mm-cell mm-r1c1">
                <div class="nam3-mm-io io-amp">
                  <small>INPUT</small>
                  <b>Amp Model</b>
                </div>
              </div>
              <div class="nam3-mm-arrow mm-r1a1">&rarr;</div>
              <div class="nam3-mm-cell mm-r1c2">
                <button class="nam3-mm-block mm-cond" data-mm="cond">
                  <b>Conditioning</b>
                  <small data-el="mmCondSub">z &rarr; MLP &rarr; FiLM &amp; CondConv</small>
                </button>
              </div>

              <!-- Vertical arrow Conditioning -> NAM -->
              <div class="nam3-mm-vbridge mm-v1">
                <svg width="24" height="34" viewBox="0 0 24 34" aria-hidden="true">
                  <defs>
                    <linearGradient id="mm-vgrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stop-color="#ffb02e"/>
                      <stop offset="100%" stop-color="#26d4ff"/>
                    </linearGradient>
                  </defs>
                  <line x1="12" y1="2" x2="12" y2="24" stroke="url(#mm-vgrad)" stroke-width="2.6" stroke-linecap="round"/>
                  <polygon points="5,22 19,22 12,32" fill="#26d4ff"/>
                </svg>
                <span class="nam3-mm-vlabel">modulates</span>
              </div>

              <!-- Row 2: Guitar DI -> NAM -> Amp Audio -->
              <div class="nam3-mm-cell mm-r2c1">
                <div class="nam3-mm-io io-in">
                  <small>AUDIO IN</small>
                  <b>Guitar DI</b>
                </div>
              </div>
              <div class="nam3-mm-arrow mm-r2a1">&rarr;</div>
              <div class="nam3-mm-cell mm-r2c2">
                <button class="nam3-mm-block mm-nam" data-mm="nam">
                  <b>NAM</b>
                  <small>23-layer WaveNet</small>
                </button>
              </div>
              <div class="nam3-mm-arrow mm-r2a2">&rarr;</div>
              <div class="nam3-mm-cell mm-r2c3">
                <div class="nam3-mm-io io-out">
                  <small>AUDIO OUT</small>
                  <b>Amp Audio</b>
                </div>
              </div>
            </div>
          </div>

          <!-- DETAIL PANEL BELOW -->
          <div class="nam3-detail-wrap">
            <div class="nam3-detail-bar">
              <div class="nam3-crumbs" data-el="crumbs"></div>
              <button class="nam3-arch-tab" data-el="backBtn" style="display:none">&larr; Zoom Out</button>
            </div>
            <div class="nam3-stage-viewport">
              <div class="nam3-stage" data-el="stage"></div>
            </div>
          </div>
        </div>
      `;

      this.els = {
        mmCond: this.root.querySelector('[data-mm="cond"]'),
        mmNam: this.root.querySelector('[data-mm="nam"]'),
        mmCondSub: this.root.querySelector('[data-el="mmCondSub"]'),
        crumbs: this.root.querySelector('[data-el="crumbs"]'),
        backBtn: this.root.querySelector('[data-el="backBtn"]'),
        stage: this.root.querySelector('[data-el="stage"]'),
      };

      this.els.mmCond.addEventListener("click", () => this.goTo("cond"));
      this.els.mmNam.addEventListener("click", () => this.goTo("nam"));
      this.els.backBtn.addEventListener("click", () => {
        const trail = CRUMBS[this.view];
        if (trail.length > 1) this.goTo(trail[trail.length - 2].id);
      });
    }

    goTo(nextView) {
      if (nextView === this.view) return;
      const dir = DEPTH[nextView] > DEPTH[this.view] ? "in" : "out";
      const stage = this.els.stage;
      stage.classList.remove("zoom-in-enter", "zoom-out-enter", "zoom-in-leave", "zoom-out-leave");
      stage.classList.add(dir === "in" ? "zoom-in-leave" : "zoom-out-leave");

      setTimeout(() => {
        this.renderDetail(nextView, dir);
      }, 150);
    }

    renderDetail(viewId, dir) {
      this.view = viewId;
      this.syncMinimap();
      this.renderCrumbs();

      const stage = this.els.stage;
      stage.classList.remove("zoom-in-leave", "zoom-out-leave", "zoom-in-enter", "zoom-out-enter");

      if (viewId === "nam") stage.innerHTML = this.tplNam();
      else if (viewId === "cond") stage.innerHTML = this.tplCond();
      else if (viewId === "film") stage.innerHTML = this.tplFilm();
      else if (viewId === "condconv") stage.innerHTML = this.tplCondConv();

      this.bindStageEvents();

      if (dir === "in" || dir === "out") {
        void stage.offsetWidth;
        stage.classList.add(dir === "in" ? "zoom-in-enter" : "zoom-out-enter");
      }
    }

    syncMinimap() {
      const inCond = this.view === "cond" || this.view === "film" || this.view === "condconv";
      this.els.mmCond.classList.toggle("active", inCond);
      this.els.mmNam.classList.toggle("active", this.view === "nam");
      if (this.view === "film") {
        this.els.mmCondSub.innerHTML = `Inspecting: <b style="color:#f548a8">FiLM (Activations)</b>`;
      } else if (this.view === "condconv") {
        this.els.mmCondSub.innerHTML = `Inspecting: <b style="color:#ffb02e">CondConv-64 (Weights)</b>`;
      } else {
        this.els.mmCondSub.innerHTML = `z &rarr; MLP &rarr; FiLM &amp; CondConv`;
      }
    }

    renderCrumbs() {
      const trail = CRUMBS[this.view];
      this.els.backBtn.style.display = trail.length > 1 ? "inline-block" : "none";
      this.els.crumbs.innerHTML = trail
        .map((c, idx) => {
          const isLast = idx === trail.length - 1;
          const sep = idx > 0 ? `<span class="nam3-crumb-sep">&rsaquo;</span>` : "";
          return isLast
            ? `${sep}<span class="nam3-crumb active">${c.label}</span>`
            : `${sep}<button class="nam3-crumb link" data-goto="${c.id}">${c.label}</button>`;
        })
        .join("");

      this.els.crumbs.querySelectorAll("[data-goto]").forEach((b) => {
        b.addEventListener("click", () => this.goTo(b.getAttribute("data-goto")));
      });
    }

    tplNam() {
      return `
        <div class="nam3-z-view">
          <div class="nam3-z-view-hdr">
            <span>Audio flows strictly left &rarr; right through the 23-layer WaveNet. Colored dots show where <b style="color:#f548a8">FiLM</b> and <b style="color:#ffb02e">CondConv-64</b> act.</span>
          </div>

          <div class="nam3-wn-stage">
            <div class="nam3-io-pill io-in sm"><b>Guitar DI</b><small>1 ch</small></div>
            <div class="nam3-wn-right">&rarr;</div>

            <div class="nam3-wn-step target-film">
              <span class="nam3-wn-dot dot-film"></span>
              <div>
                <b>Input + Rechannel</b>
                <small>1 &rarr; 16 ch <em class="tag-f">(FiLM)</em></small>
              </div>
            </div>

            <div class="nam3-wn-right">&rarr;</div>

            <div class="nam3-wn-block">
              <div class="nam3-wn-block-hdr">REPEAT 23 LAYERS (dilations 1, 3, 7 ... 239)</div>
              <div class="nam3-wn-inner-h">
                <div class="nam3-wn-step target-cc">
                  <span class="nam3-wn-dot dot-cc"></span>
                  <div>
                    <b>Dilated Conv1d</b>
                    <small><em class="tag-w">CondConv-64</em></small>
                  </div>
                </div>
                <div class="nam3-wn-right">&rarr;</div>
                <div class="nam3-wn-step target-film">
                  <span class="nam3-wn-dot dot-film"></span>
                  <div>
                    <b>FiLM &rarr; LeakyReLU &rarr; FiLM</b>
                    <small><em class="tag-f">Activations</em></small>
                  </div>
                </div>
                <div class="nam3-wn-right">&rarr;</div>
                <div class="nam3-wn-step target-cc">
                  <span class="nam3-wn-dot dot-cc"></span>
                  <div>
                    <b>1&times;1 Conv + Resid</b>
                    <small><em class="tag-w">CondConv-64</em></small>
                  </div>
                </div>
              </div>
              <div class="nam3-skip-bar">+ residual loop to next layer &middot; skip taps summed into Head FIR &rarr;</div>
            </div>

            <div class="nam3-wn-right">&rarr;</div>

            <div class="nam3-wn-step target-cc">
              <span class="nam3-wn-dot dot-cc"></span>
              <div>
                <b>Head FIR</b>
                <small>16 &rarr; 1 <em class="tag-w">(CondConv-64)</em></small>
              </div>
            </div>

            <div class="nam3-wn-right">&rarr;</div>
            <div class="nam3-io-pill io-out sm"><b>Amp Out</b><small>1 ch</small></div>
          </div>
        </div>
      `;
    }

    tplCond() {
      return `
        <div class="nam3-z-view">
          <div class="nam3-z-view-hdr">
            <span>A learned embedding <code>z</code> passes through an MLP hypernetwork. Click <b>FiLM</b> or <b>CondConv-64</b> to zoom in.</span>
          </div>

          <div class="nam3-cond-hflow">
            <div class="nam3-mini-box box-mag">
              <b>Amp Embedding z</b>
              <small>192D learned vector</small>
              <div class="nam3-zbars">
                <i style="height:55%;background:#f548a8"></i>
                <i style="height:95%;background:#26d4ff"></i>
                <i style="height:40%;background:#ffb02e"></i>
                <i style="height:78%;background:#f548a8"></i>
                <i style="height:100%;background:#26d4ff"></i>
                <i style="height:48%;background:#34e084"></i>
                <i style="height:82%;background:#ffb02e"></i>
                <i style="height:64%;background:#f548a8"></i>
              </div>
            </div>

            <div class="nam3-arrow-h">&rarr;</div>

            <div class="nam3-mini-box box-amb">
              <b>MLP Hypernetwork</b>
              <small>2 layers (H = 1024)</small>
              <small style="color:#c8d6eb;margin-top:3px">Predicts FiLM scales &amp; template weights</small>
            </div>

            <div class="nam3-arrow-h">&rarr;</div>

            <div class="nam3-cond-targets">
              <button class="nam3-z-card z-film" data-goto="film">
                <div class="nam3-z-card-top">
                  <span class="nam3-node-badge badge-mag">FiLM</span>
                  <span class="nam3-zoom-cue">Zoom in &#x2922;</span>
                </div>
                <div class="nam3-z-card-desc"><b>Activation space:</b> scales &amp; shifts (<code>y = &gamma;x + &beta;</code>) at input and around <code>LeakyReLU</code>.</div>
              </button>

              <button class="nam3-z-card z-cc" data-goto="condconv">
                <div class="nam3-z-card-top">
                  <span class="nam3-node-badge badge-amb">CondConv-64</span>
                  <span class="nam3-zoom-cue">Zoom in &#x2922;</span>
                </div>
                <div class="nam3-z-card-desc"><b>Weight space:</b> predicts 64 scales <code>&alpha;<sub>m</sub>(z)</code> to blend filter templates into <code>W_eff</code>.</div>
              </button>
            </div>
          </div>
        </div>
      `;
    }

    tplFilm() {
      return `
        <div class="nam3-z-view">
          <div class="nam3-z-view-hdr">
            <span>Modulates intermediate activations <code>y = &gamma; &middot; x + &beta;</code> before &amp; after <code>LeakyReLU</code></span>
          </div>

          <div class="nam3-demo-split">
            <div class="nam3-demo-controls">
              <p class="nam3-demo-p">Scale <b>&gamma;</b> controls drive into the nonlinearity, while bias <b>&beta;</b> shifts the signal up or down to create asymmetric clipping.</p>
              <div class="nam3-slider-row">
                <label>Scale &gamma;: <b data-el="gVal">${this.gamma.toFixed(2)}</b></label>
                <input type="range" min="0.4" max="2.5" step="0.05" value="${this.gamma}" data-el="gSlider" />
              </div>
              <div class="nam3-slider-row">
                <label>Bias &beta;: <b data-el="bVal">${this.beta >= 0 ? "+" : ""}${this.beta.toFixed(2)}</b></label>
                <input type="range" min="-1.0" max="1.0" step="0.05" value="${this.beta}" data-el="bSlider" />
              </div>
              <div class="nam3-where-pill">Applied at: <b>Input/Rechannel</b> and <b>Pre/Post LeakyReLU</b> in all 23 layers</div>
            </div>
            <div class="nam3-demo-canvas-wrap">
              <canvas class="nam3-mini-canvas" data-el="filmCanvas" width="440" height="175"></canvas>
              <div class="nam3-mini-legend">
                <span><b style="color:#8fa3c0">---</b> Input x</span>
                <span><b style="color:#f548a8">&mdash;</b> After FiLM (&gamma;x + &beta;)</span>
                <span><b style="color:#26d4ff">&mdash;</b> After LeakyReLU</span>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    tplCondConv() {
      const presetBtns = Object.entries(TONE_PRESETS)
        .map(
          ([k, p]) =>
            `<button class="nam3-mini-btn ${this.tone === k ? "tone-active" : ""}" data-tone="${k}">${p.label}</button>`
        )
        .join("");

      const alphaRows = TEMPLATES.map((t, i) => {
        const a = this.alphas[i];
        return `
          <div class="nam3-alpha-row">
            <span class="nam3-alpha-name" style="color:${t.color}">&alpha;<sub>${i + 1}</sub>(z)</span>
            <input type="range" min="-1.0" max="1.0" step="0.05" value="${a.toFixed(2)}" data-alpha-idx="${i}" style="accent-color:${t.color}" />
            <span class="nam3-alpha-val" data-alpha-val="${i}" style="color:${t.color}">${a >= 0 ? "+" : ""}${a.toFixed(2)}</span>
          </div>
        `;
      }).join("");

      return `
        <div class="nam3-z-view">
          <div class="nam3-z-view-hdr">
            <span>The 64 templates <code>B<sub>m</sub></code> stay fixed; only the mixing scales <code>&alpha;<sub>m</sub>(z)</code> change per amp</span>
          </div>

          <div class="nam3-demo-split cc-split">
            <div class="nam3-demo-controls">
              <div class="nam3-tone-btns">${presetBtns}</div>
              <div class="nam3-arch-demo-note" data-el="toneDesc">${TONE_PRESETS[this.tone].desc}</div>
              <div class="nam3-alpha-box">
                <div class="nam3-alpha-hdr">Hypernetwork Mixing Scales &alpha;<sub>m</sub>(z)</div>
                ${alphaRows}
              </div>
              <div class="nam3-where-pill">Applied to weights of: <b>Dilated Conv1d</b>, <b>1&times;1 Conv</b>, and <b>Head FIR</b></div>
            </div>
            <div class="nam3-demo-canvas-wrap">
              <canvas class="nam3-mini-canvas" data-el="ccCanvas" width="460" height="205"></canvas>
              <div class="nam3-mini-legend">
                <span>Fixed templates B<sub>m</sub> &times; <b style="color:#ffffff">varying scales &alpha;<sub>m</sub>(z)</b> &rarr; <b style="color:#34e084">Effective kernel W<sub>eff</sub></b></span>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    bindStageEvents() {
      const stage = this.els.stage;
      stage.querySelectorAll("[data-goto]").forEach((el) => {
        el.addEventListener("click", () => this.goTo(el.getAttribute("data-goto")));
      });

      if (this.view === "film") {
        const gs = stage.querySelector('[data-el="gSlider"]');
        const bs = stage.querySelector('[data-el="bSlider"]');
        const gv = stage.querySelector('[data-el="gVal"]');
        const bv = stage.querySelector('[data-el="bVal"]');
        const redraw = () => {
          this.gamma = parseFloat(gs.value);
          this.beta = parseFloat(bs.value);
          gv.textContent = this.gamma.toFixed(2);
          bv.textContent = (this.beta >= 0 ? "+" : "") + this.beta.toFixed(2);
          this.drawFilmCanvas();
        };
        gs.addEventListener("input", redraw);
        bs.addEventListener("input", redraw);
        this.drawFilmCanvas();
      } else if (this.view === "condconv") {
        stage.querySelectorAll("[data-tone]").forEach((b) => {
          b.addEventListener("click", () => {
            const k = b.getAttribute("data-tone");
            this.tone = k;
            stage.querySelectorAll("[data-tone]").forEach((btn) =>
              btn.classList.toggle("tone-active", btn.getAttribute("data-tone") === k)
            );
            const td = stage.querySelector('[data-el="toneDesc"]');
            if (td) td.textContent = TONE_PRESETS[k].desc;
            this.animateAlphasTo(TONE_PRESETS[k].alphas);
          });
        });
        stage.querySelectorAll("[data-alpha-idx]").forEach((sl) => {
          sl.addEventListener("input", () => {
            if (this.animId) { cancelAnimationFrame(this.animId); this.animId = null; }
            const idx = parseInt(sl.getAttribute("data-alpha-idx"), 10);
            this.alphas[idx] = parseFloat(sl.value);
            this.syncAlphaUI();
            this.drawCondConvCanvas();
          });
        });
        this.drawCondConvCanvas();
      }
    }

    animateAlphasTo(target) {
      if (this.animId) cancelAnimationFrame(this.animId);
      const start = this.alphas.slice();
      const t0 = performance.now();
      const dur = 360;
      const step = (now) => {
        const u = Math.min(1, (now - t0) / dur);
        const e = 1 - Math.pow(1 - u, 3);
        for (let i = 0; i < 3; i++) this.alphas[i] = start[i] + (target[i] - start[i]) * e;
        this.syncAlphaUI();
        this.drawCondConvCanvas();
        if (u < 1) this.animId = requestAnimationFrame(step);
        else this.animId = null;
      };
      this.animId = requestAnimationFrame(step);
    }

    syncAlphaUI() {
      const stage = this.els.stage;
      for (let i = 0; i < 3; i++) {
        const a = this.alphas[i];
        const sl = stage.querySelector(`[data-alpha-idx="${i}"]`);
        const vl = stage.querySelector(`[data-alpha-val="${i}"]`);
        if (sl) sl.value = a.toFixed(2);
        if (vl) vl.textContent = (a >= 0 ? "+" : "") + a.toFixed(2);
      }
    }

    drawFilmCanvas() {
      const canvas = this.els.stage.querySelector('[data-el="filmCanvas"]');
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      const w = canvas.width, h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const mid = h * 0.56;
      const scale = h * 0.23;

      ctx.strokeStyle = "rgba(120,145,180,0.28)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(w, mid); ctx.stroke();

      const plot = (fn, color, lw, dash) => {
        ctx.beginPath();
        ctx.setLineDash(dash || []);
        for (let i = 0; i <= 200; i++) {
          const x = (i / 200) * w;
          const t = (i / 200) * Math.PI * 4;
          const y = mid - fn(Math.sin(t)) * scale;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = lw;
        ctx.stroke();
        ctx.setLineDash([]);
      };

      const g = this.gamma, b = this.beta;
      plot((v) => v, "rgba(143,163,192,0.55)", 1.4, [4, 3]);
      plot((v) => g * v + b, "rgba(245,72,168,0.68)", 1.8, []);
      plot((v) => {
        const z = g * v + b;
        return z >= 0 ? z : 0.08 * z;
      }, "#26d4ff", 2.6, []);
    }

    drawCondConvCanvas() {
      const canvas = this.els.stage.querySelector('[data-el="ccCanvas"]');
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      const w = canvas.width, h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const drawKernel = (vals, x0, y0, kw, kh, color, alphaFade) => {
        const mid = y0 + kh * 0.54;
        ctx.strokeStyle = "rgba(120,145,180,0.22)";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x0, mid); ctx.lineTo(x0 + kw, mid); ctx.stroke();

        const bw = kw / vals.length;
        ctx.save();
        ctx.globalAlpha = alphaFade;
        vals.forEach((v, i) => {
          const bh = Math.max(-kh * 0.44, Math.min(kh * 0.44, v * kh * 0.44));
          ctx.fillStyle = color;
          ctx.fillRect(x0 + i * bw + 2, bh >= 0 ? mid - bh : mid, bw - 4, Math.abs(bh));
        });
        ctx.restore();
      };

      ctx.font = "700 10px ui-monospace, Menlo, monospace";
      ctx.fillStyle = "#c8d8f0";
      ctx.fillText("FIXED TEMPLATES", 10, 14);
      ctx.fillStyle = "#ffffff";
      ctx.fillText("SCALE α_m(z)", 128, 14);
      ctx.fillStyle = "#4af096";
      ctx.fillText("EFFECTIVE WEIGHT W_eff", 292, 14);

      TEMPLATES.forEach((t, idx) => {
        const y0 = 26 + idx * 58;
        const a = this.alphas[idx];
        const aStr = (a >= 0 ? "+" : "") + a.toFixed(2);

        ctx.fillStyle = "#111929";
        ctx.strokeStyle = "#263650";
        ctx.lineWidth = 1;
        ctx.fillRect(8, y0, 104, 48);
        ctx.strokeRect(8, y0, 104, 48);
        ctx.fillStyle = "#dce6f5";
        ctx.font = "600 9.5px ui-monospace, Menlo, monospace";
        ctx.fillText(t.name, 14, y0 + 12);
        drawKernel(t.k, 14, y0 + 14, 92, 30, t.color, 0.92);

        ctx.fillStyle = "#dce6f5";
        ctx.font = "700 13px sans-serif";
        ctx.fillText("×", 116, y0 + 29);

        const bx = 132, by = y0 + 4, bw = 114, bh = 40;
        ctx.fillStyle = "#101726";
        ctx.strokeStyle = t.color;
        ctx.lineWidth = 1.4;
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeRect(bx, by, bw, bh);

        const cx = bx + bw / 2;
        ctx.strokeStyle = "rgba(255,255,255,0.22)";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(cx, by + 18); ctx.lineTo(cx, by + bh - 5); ctx.stroke();

        const barW = a * (bw * 0.44);
        ctx.fillStyle = t.color;
        ctx.fillRect(barW >= 0 ? cx : cx + barW, by + 20, Math.abs(barW), 14);

        ctx.fillStyle = "#ffffff";
        ctx.font = "700 11.5px ui-monospace, Menlo, monospace";
        ctx.fillText(`α${idx + 1} = ${aStr}`, bx + 18, by + 14);

        ctx.strokeStyle = t.color;
        ctx.lineWidth = 1.2 + Math.abs(a) * 1.8;
        ctx.beginPath();
        ctx.moveTo(bx + bw, y0 + 24);
        ctx.lineTo(266, 112);
        ctx.stroke();
      });

      ctx.fillStyle = "#182235";
      ctx.strokeStyle = "#34e084";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(266, 112, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 14px sans-serif";
      ctx.fillText("Σ", 261, 117);

      const weff = BASE_K.map((b, i) => {
        let s = 0;
        for (let m = 0; m < TEMPLATES.length; m++) s += this.alphas[m] * TEMPLATES[m].k[i];
        return b + 1.2 * Math.tanh(s / 1.2);
      });

      ctx.fillStyle = "rgba(16,41,31,0.62)";
      ctx.strokeStyle = "#34e084";
      ctx.lineWidth = 1.5;
      ctx.fillRect(290, 26, 162, 164);
      ctx.strokeRect(290, 26, 162, 164);
      drawKernel(weff, 302, 42, 138, 126, "#34e084", 1.0);
      ctx.fillStyle = "#a7f3cc";
      ctx.font = "600 10px ui-monospace, Menlo, monospace";
      ctx.fillText("W_base + cap(Σ α_m B_m)", 300, 181);
    }
  }

  function initAll() {
    document.querySelectorAll(".nam3-arch-widget").forEach((el) => {
      if (!el.__nam3ArchInit) {
        el.__nam3ArchInit = true;
        new MasterDetailArchExplorer(el);
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAll);
  } else {
    initAll();
  }
})();
