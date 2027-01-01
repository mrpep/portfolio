---
layout: distill
title: "Universal Neural Amp Modeling: Packing 3,258 Guitar Amplifiers into One Real-Time WaveNet"
description: Learning a continuous map of thousands of guitar amplifiers inside a single real-time neural network
tags: dsp audio guitar-amps wavenet neural-amp-modeler hypernetworks
giscus_comments: false
date: 2026-12-31
toc:
  - name: Introduction
  - name: How It Works
  - name: What Actually Mattered
  - name: Explore the Learned Amp Galaxy
  - name: Code and Interactive Console
  - name: Acknowledgments
  - name: Citation
authors:
  - name: Leonardo Pepino
    url: "https://leonardopepino.latentsound.com"

_styles: >
    .nam3-explorer,
    .nam3-arch-widget,
    .nam3-training-curves,
    .nam3-diagram {
      grid-column: page;
    }
    .nam3-diagram {
      margin: 1.5rem 0;
      text-align: center;
    }
    .nam3-diagram img {
      width: 100%;
      height: auto;
      border-radius: 12px;
      display: block;
    }
    .nam3-diagram figcaption {
      margin-top: 0.6rem;
      font-size: 0.85rem;
      color: var(--global-text-color-light, #5a6578);
      line-height: 1.45;
    }
    .nam3-bullets li {
      margin-bottom: 0.75rem;
    }
    .link-btn {
      align-items: center;
      background: transparent;
      border: 1px solid var(--global-theme-color, #0076df);
      border-radius: 0.5rem;
      color: var(--global-theme-color, #0076df);
      display: inline-flex;
      font-weight: 600;
      gap: 0.5rem;
      padding: 0.45rem 1.1rem;
      text-decoration: none;
      transition: background-color 0.15s ease, color 0.15s ease;
    }
    .link-btn:hover {
      background: var(--global-theme-color, #0076df);
      color: var(--global-hover-text-color, #ffffff) !important;
    }
    .nam3-disclaimer {
      margin-top: 2rem;
      padding: 0.85rem 1rem;
      border-top: 1px solid var(--global-divider-color, #e1e6ef);
      font-size: 0.82rem;
      color: var(--global-text-color-light, #5a6578);
      line-height: 1.5;
    }
---

## Introduction

*This is what a Google Deepmind scientist builds in his free time over a weekend of vibe-coding :)*

[Neural Amp Modeler (NAM)](https://github.com/sdatkinson/neural-amp-modeler) captures real guitar gear into compact causal WaveNets that run in real time. To create a capture, you send a standard calibration signal through an amplifier or pedal, record the output, and train a lightweight WaveNet to approximate that input-to-output mapping. Each capture is saved as a `.nam` file with its own set of weights, and communities like [TONE3000](https://www.tone3000.com/) have shared thousands of them.

I wanted to explore what would happen if we brought all of those captures together into a single real-time WaveNet, giving them a shared continuous space where you can navigate and morph smoothly between amplifiers.

In this project, I packed **3,258 unique guitar amplifiers** from [TONE3000](https://www.tone3000.com/) into **one real-time WaveNet** controlled by a continuous amp embedding. We measure fidelity with **Error-to-Signal Ratio (ESR)** in decibels: the ratio of waveform error energy to target signal energy (allowing tiny sub-millisecond alignment shifts), where more negative means less error. On real electric guitar recordings, the single universal model matches the original individual `.nam` captures at a median **-14.7 dB** shift-invariant ESR (**-15.4 dB** on NAM's calibration probe, with **86.5%** of amps below -10 dB), while running at **6.3% single-core CPU** in C++.

## How It Works

A standard NAM model passes a mono guitar DI signal through a 23-layer dilated causal WaveNet. Each layer applies a dilated convolution, a `LeakyReLU` nonlinearity, a `1x1` residual projection, and a skip tap that sums into an output FIR head. Every weight in that stack is fixed to one specific amplifier.

To turn a single WaveNet into a universal model over 3,258 amps, we widen the network slightly (to 16 channels, 47K audio parameters) and **condition it on a learned amp embedding** $z \in \mathbb{R}^{192}$ that summarizes the tonal and nonlinear characteristics of a specific amp or pedal

<link rel="stylesheet" href="{{ '/assets/nam3_demo/umap_explorer.css' | relative_url }}?v=7">
<div class="nam3-arch-widget"></div>
<script src="{{ '/assets/nam3_demo/arch_explorer.js' | relative_url }}?v=7"></script>

A 2-layer MLP hypernetwork (`H = 1024`) takes the amp embedding $z$ and adapts the WaveNet in three ways:

1. **Input gain and rechannel FiLM:** Adjusts how hard the incoming guitar signal drives the first stage, covering everything from sparkling headroom to saturated metal preamps.
2. **Pre- and post-activation FiLM:** Applies per-channel scale and bias $(\gamma, \beta)$ right before and after every `LeakyReLU`, shaping asymmetric clipping and bias points.
3. **CondConv-64 weight blending:** Outputs 64 mixing weights $\alpha_{i,m}(z)$ per layer to linearly combine a learned bank of full-rank convolution weight templates for every dilated `Conv1d`, `1x1` projection, and output `Head FIR`:

$$W_{\text{eff}}^{(i)}(z) = W_{\text{base}}^{(i)} + c_{\text{cap}} \cdot \tanh\!\left(\frac{1}{c_{\text{cap}}} \sum_{m=1}^{64} \alpha_{i,m}(z)\, B_{i,m}\right)$$

A nice consequence of this design is that real-time audio stays completely lightweight. Because $z$ only changes when you select a new amp or morph across the map, the hypernetwork and weight blending run off the audio thread (~6 ms on CPU) and swap the resulting weights lock-free into the WaveNet. Once loaded, the audio callback runs a plain WaveNet with zero extra operations per sample, regardless of how expressive the hypernetwork is.

## What Actually Mattered

Building the architecture above was only half the problem. Training a single WaveNet on thousands of community `.nam` models exposed several failure modes that stalled early models around -3 to -4 dB ESR. Fixing them is what turned a muddy average-amp generator into a clean, diverse space:

<ul class="nam3-bullets">
  <li><strong>Hidden latency and polarity shifts in community captures:</strong> Community <code>.nam</code> files do not share a single sample delay, and many invert phase. Training directly against raw teacher outputs blurs pick transients because the model tries to average conflicting delays. Measuring and calibrating integer lag and polarity per amp before training was essential.</li>
  <li><strong>Loudness mismatch between test probes and real guitars:</strong> Normalizing amp loudness with NAM's synthetic sweep probe left an <strong>18.6 dB</strong> loudness gap between the quietest and loudest amps (roughly an 8.5x jump when switching from a compressed metal amp to a clean amp on real guitar chords). Recalibrating every amp on real electric guitar recordings cut that spread across 90% of all 3,258 amps down to <strong>3.7 dB</strong>.</li>
  <li><strong>FiLM alone hit a hard ceiling:</strong> Scaling and shifting activations could not synthesize distinct multi-stage preamp clipping and tone stacks across thousands of rigs, stalling near -4 dB ESR. Letting the hypernetwork modify full-rank temporal filters via CondConv templates delivered the largest jump in waveform accuracy.</li>
  <li><strong>Joint encoder-decoder training caused latent collapse:</strong> Training an audio encoder and WaveNet decoder together with an attractive consistency loss collapsed all amps into a tiny 3.4-dimensional subspace (tonal spread across 128 amps shrank to <strong>47%</strong> of real NAM amps). Moving across the map barely changed the sound.</li>
  <li><strong>Switching to decoder-only training restored full diversity:</strong> Removing the encoder in Stage 1 and optimizing a direct embedding table $Z^*$ with dB-scale Log-ESR, multi-resolution STFT, and a differentiable 16-band timbre diversity loss immediately recovered full tonal variety (<strong>99.5%</strong> of real amps' tonal spread, with smooth midpoint morphs).</li>
  <li><strong>High-gain tail amps and broken outliers:</strong> Extreme metal preamps needed looser weight-delta caps ($c_{\text{cap}}$) to reach high preamp gain, while naive hard-example oversampling broke training by focusing on a few un-fittable high-lag captures. Oversampling only the solvable medium-hard band stabilized training and pushed <strong>86.5%</strong> of amps below -10 dB ESR.</li>
</ul>

<div class="nam3-training-curves"></div>
<script src="{{ '/assets/nam3_demo/training_curves.js' | relative_url }}?v=2"></script>

<figure class="nam3-diagram">
  <img src="{{ '/assets/nam3_demo/diversity_loudness.svg' | relative_url }}?v=2" alt="Tonal variety across 128 real amps and loudness consistency when switching amps">
  <figcaption>Left: tonal spread of 128 amps on the same guitar riff (collapsed to 47% under joint training vs. 99.5% matching original NAM). Right: loudness gap from quietest to loudest amp (5th to 95th percentile) before and after real-guitar calibration.</figcaption>
</figure>

## Explore the Learned Amp Galaxy

When you project the 3,258 learned embeddings $Z^*$ down to 2D with cosine UMAP, amplifiers organize naturally from bright cleans (cyan) through edge-of-breakup (amber) and crunch (magenta) to saturated high-gain (red), with smooth transitions between neighbors.

Click any of the **64 highlighted amps** below to hear a power-chord riff (through a 4x12 Greenback cabinet IR) and switch live between `UNIVERSAL NAM` and `ORIGINAL A2 NAM`. Underneath, you can inspect both the full loop envelope and a zoomed 7.5 ms waveform overlay with residual error:

<div class="nam3-explorer" data-base-url="{{ '/assets/nam3_demo' | relative_url }}"></div>
<script src="{{ '/assets/nam3_demo/umap_explorer.js' | relative_url }}?v=9"></script>

## Code and Interactive Console

All training, export, and inference code, along with the real-time C++20 engine and UI firmware, is packaged in the [UniversalNAM GitHub repository](https://github.com/mrpep/universal-nam), and the trained model weights (`model_v6.nam3` and PyTorch checkpoint) are hosted on [Hugging Face](https://huggingface.co/lpepino/universal-nam):

<div class="row justify-content-center g-2 mt-3 mb-4">
  <div class="col-auto">
    <a href="https://github.com/mrpep/universal-nam" class="link-btn"><i class="fa-brands fa-github"></i> GitHub Repository</a>
  </div>
  <div class="col-auto">
    <a href="https://huggingface.co/lpepino/universal-nam" class="link-btn"><i class="fa-solid fa-download"></i> Model Weights (Hugging Face)</a>
  </div>
</div>

Beyond the universal WaveNet model itself, the repo already includes a full real-time guitar console running on desktop Linux and Raspberry Pi 4:

<ul class="nam3-bullets">
  <li><strong>Training, export, and tone cloning (Python / PyTorch):</strong> Batched fp16 NAM teacher distillation, Stage 1 <code>CondConv-64</code> decoder-only training, compact <code>.nam3</code> binary export with UMAP coordinates, and an experimental zero-shot amp and recording tone encoder.</li>
  <li><strong>Real-time C++20 audio engine and touchscreen UI:</strong> Bit-exact streaming WaveNet inference with lock-free amp morphing, an 800x480 software-rendered UI (<code>nam3_sim</code>) plus a phone/browser remote interface (<code>nam3_web</code>), 4-corner XY amp morph pad, interactive 3,258-amp UMAP selector, chromatic YIN tuner, tap tempo, MIDI routing, and 12 persistent rigs.</li>
  <li><strong>33-engine modular pedalboard:</strong> Native 4x-oversampled SPICE-WDF overdrive, distortion, and fuzz pedals, editable live circuit schematics via <a href="https://github.com/Yahiake/LiveWDF">LiveWDF</a>, 512-tap cabinet IRs, 23 convolution reverb IRs, and experimental physics DSP modules (N-body orbital gravity delay, 12-boid flocking chorus, chaotic ODE attractors, modal resonator, drawable 10-band RTA graphic EQ, wavefolder, and acoustic body resonator).</li>
</ul>

<figure class="nam3-diagram">
  <img src="{{ '/assets/nam3_demo/ui_preview.png' | relative_url }}" alt="UniversalNAM touchscreen UI showing 4-corner XY amp morph pad, modular rig editor, convolution reverb IR loader, chromatic tuner, rig manager, and 3,258-amp UMAP selector">
  <figcaption>Current 800x480 console UI: 4-corner XY amp morphing, 8-slot modular rig editor, convolution reverb IR loader, chromatic tuner, rig browser, and interactive 3,258-amp UMAP map.</figcaption>
</figure>

<figure class="nam3-diagram">
  <img src="{{ '/assets/nam3_demo/v4_creative_preview.png' | relative_url }}" alt="UniversalNAM 33-engine module picker and creative physics DSP modules including N-body orbital gravity delay, 12-boid flocking chorus, 10-band RTA graphic EQ, wavefolder, and acoustic body resonator">
  <figcaption>Categorized 33-engine module picker and creative DSP lab: N-body orbital gravity delay, 12-boid flocking chorus, drawable 10-band RTA graphic EQ, West-Coast wavefolder, and acoustic 12-string resonator.</figcaption>
</figure>

## Acknowledgments

This project was only possible because of the open-source audio, DSP, and ML community:

<ul class="nam3-bullets">
  <li><a href="https://github.com/sdatkinson/neural-amp-modeler"><strong>Neural Amp Modeler (NAM)</strong></a> by Steven Atkinson for the WaveNet architecture, official <code>v3_0_0.wav</code> calibration probe, and open <code>.nam</code> ecosystem.</li>
  <li><a href="https://www.tone3000.com/"><strong>TONE3000</strong></a> and its contributors for sharing thousands of <code>.nam</code> amp captures, guitar DI preview loops, cabinet IRs, and reverb IRs.</li>
  <li><a href="https://huggingface.co/datasets/Julian-br/GuitarJam"><strong>GuitarJam</strong></a> (<code>Julian-br/GuitarJam</code>) on Hugging Face for raw unprocessed electric guitar DI recordings used during training and evaluation.</li>
  <li><a href="https://github.com/Yahiake/LiveWDF"><strong>LiveWDF</strong></a> for real-time Wave Digital Filter circuit simulation and editable analog pedal schematics.</li>
  <li><a href="https://www.openair.hosted.york.ac.uk/"><strong>OpenAIR (University of York)</strong></a> for open-access acoustic space impulse responses used in the convolution reverb loader.</li>
  <li><a href="https://github.com/lmcinnes/umap"><strong>UMAP</strong></a> for projecting the 192D embedding manifold into an interactive 2D map, along with <a href="https://arxiv.org/abs/1709.07871"><strong>FiLM</strong></a> and <a href="https://arxiv.org/abs/1904.04971"><strong>CondConv</strong></a> for the conditioning building blocks.</li>
</ul>

## Citation

If you build on this work or find the code useful, please cite it as:

{% highlight bibtex %}
@misc{pepino2026universalnam,
  title  = {Universal Neural Amp Modeling: Packing 3,258 Guitar Amplifiers into One Real-Time WaveNet},
  author = {Pepino, Leonardo},
  year   = {2026},
  url    = {https://leonardopepino.latentsound.com/blog/2026/universal-nam/}
}
{% endhighlight %}

<div class="nam3-disclaimer">
  <strong>Disclaimer:</strong> All amplifier, speaker cabinet, pedal, and manufacturer names appearing in the UMAP labels, audio previews, and UI screenshots are trademarks of their respective owners. These names are inherited from community-submitted capture metadata on TONE3000 and are used solely for descriptive and research identification. This project is not affiliated with, endorsed by, or sponsored by any amplifier or musical equipment manufacturer, and no original third-party <code>.nam</code> capture files are redistributed. This is an independent personal project created in my free time and does not represent Google Deepmind.
</div>
