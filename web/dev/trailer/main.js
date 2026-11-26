// Trailer Studio controller + synced Web Audio preview + headless autorun exporter.
import { fetchAllData } from "../../js/world.js";
import { TrailerStage } from "./stage.js";
import { DURATION_SEC } from "./storyboard.js";
import { encodeWavPcm16, renderPentatonicScore } from "./score.js";
import { muxMp4Faststart } from "./mp4.js";

const canvas = document.getElementById("trailerCanvas");
const statusEl = document.getElementById("trailerStatus");
const previewBtn = document.getElementById("previewBtn");
const exportBtn = document.getElementById("exportBtn");
const audioBtn = document.getElementById("audioBtn");
const scrubSlider = document.getElementById("scrubSlider");
const scrubTime = document.getElementById("scrubTime");

let stage = null;
let playing = false;
let playStart = 0;
let playOffset = 0;
let cachedAudioBuf = null;
let activeAudioCtx = null;
let activeAudioSrc = null;

function stopPlaybackAudio() {
  try { activeAudioSrc?.stop(); } catch (_) {}
  activeAudioSrc = null;
}

async function getScoreBuffer() {
  if (!cachedAudioBuf) {
    cachedAudioBuf = await renderPentatonicScore(DURATION_SEC, 48000);
  }
  return cachedAudioBuf;
}

function updateScrubUi(t) {
  if (scrubSlider) scrubSlider.value = t.toFixed(2);
  if (scrubTime) scrubTime.textContent = `${t.toFixed(2).padStart(5, "0")}s / ${DURATION_SEC}s`;
}

function tick() {
  if (!playing || !stage) return;
  const elapsed = (playOffset + (performance.now() - playStart) / 1000) % DURATION_SEC;
  stage.renderAt(elapsed);
  updateScrubUi(elapsed);
  statusEl.textContent = `预览播放中：${elapsed.toFixed(2)}s / ${DURATION_SEC}s`;
  requestAnimationFrame(tick);
}

async function runHeadlessRender(params) {
  const fps = Math.max(24, Math.min(60, Number(params.get("fps")) || 60));
  const useUiShots = params.get("uiShots") === "1";

  try {
    statusEl.textContent = "Headless：加载数据与字体…";
    await document.fonts.ready;
    const data = await fetchAllData();
    stage = new TrailerStage(canvas, data);

    if (useUiShots) {
      await stage.loadUiShots({
        panels: "/__promo__/ui/panels.png",
        advisors: "/__promo__/ui/advisors.png",
        cityview: "/__promo__/ui/cityview.png",
      });
    }

    statusEl.textContent = "Headless：合成 48kHz D宫史诗音轨…";
    const audioBuf = await renderPentatonicScore(DURATION_SEC, 48000);
    const wavBuf = encodeWavPcm16(audioBuf);
    const audRes = await fetch("/__promo__/audio", {
      method: "POST",
      headers: { "Content-Type": "audio/wav" },
      body: wavBuf,
    });
    if (!audRes.ok) throw new Error(`audio upload failed: ${audRes.status}`);

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const totalFrames = Math.round(DURATION_SEC * fps);
    for (let f = 0; f < totalFrames; f++) {
      stage.renderAt(f / fps);
      const rgba = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const res = await fetch(`/__promo__/frame?idx=${f}`, {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream" },
        body: rgba,
      });
      if (!res.ok) throw new Error(`frame ${f} post failed: ${res.status}`);
      if (f % 60 === 0) statusEl.textContent = `Headless 渲染帧：${f}/${totalFrames}`;
    }

    await fetch("/__promo__/done", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ totalFrames, fps, duration: DURATION_SEC }),
    });
    statusEl.textContent = `Headless 导出完成 (${totalFrames} 帧)`;
  } catch (err) {
    await fetch("/__promo__/error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: err?.message || String(err), stack: err?.stack || "" }),
    }).catch(() => {});
    statusEl.textContent = `Headless 失败：${err.message}`;
  }
}

async function init() {
  const params = new URLSearchParams(location.search);
  if (params.get("autorun") === "1") {
    await runHeadlessRender(params);
    return;
  }

  statusEl.textContent = "正在加载九州舆图数据与字体…";
  await document.fonts.ready;
  const data = await fetchAllData();
  stage = new TrailerStage(canvas, data);
  stage.renderAt(4.6);
  updateScrubUi(4.6);
  playOffset = 0;
  statusEl.textContent = `准备就绪 · 1920×1080 · ${DURATION_SEC}秒 120BPM 史诗成片`;
}

previewBtn.addEventListener("click", async () => {
  if (!stage) return;
  playing = !playing;
  previewBtn.textContent = playing ? "暂停预览" : "播放预览 (含配乐)";
  if (playing) {
    stopPlaybackAudio();
    const buf = await getScoreBuffer();
    if (!activeAudioCtx) activeAudioCtx = new AudioContext();
    if (activeAudioCtx.state === "suspended") await activeAudioCtx.resume();
    activeAudioSrc = activeAudioCtx.createBufferSource();
    activeAudioSrc.buffer = buf;
    activeAudioSrc.loop = true;
    activeAudioSrc.connect(activeAudioCtx.destination);
    activeAudioSrc.start(0, playOffset % DURATION_SEC);
    playStart = performance.now();
    tick();
  } else {
    playOffset = (playOffset + (performance.now() - playStart) / 1000) % DURATION_SEC;
    stopPlaybackAudio();
  }
});

scrubSlider?.addEventListener("input", () => {
  if (!stage) return;
  const t = Math.max(0, Math.min(DURATION_SEC - 0.01, Number(scrubSlider.value) || 0));
  playing = false;
  previewBtn.textContent = "播放预览 (含配乐)";
  stopPlaybackAudio();
  playOffset = t;
  stage.renderAt(t);
  updateScrubUi(t);
  statusEl.textContent = `定格预览：${t.toFixed(2)}s / ${DURATION_SEC}s`;
});

audioBtn.addEventListener("click", async () => {
  statusEl.textContent = "正在合成 48kHz D宫五声战鼓配乐…";
  stopPlaybackAudio();
  const buf = await getScoreBuffer();
  if (!activeAudioCtx) activeAudioCtx = new AudioContext();
  if (activeAudioCtx.state === "suspended") await activeAudioCtx.resume();
  activeAudioSrc = activeAudioCtx.createBufferSource();
  activeAudioSrc.buffer = buf;
  activeAudioSrc.connect(activeAudioCtx.destination);
  activeAudioSrc.start();
  statusEl.textContent = "正在试听 D宫史诗配乐（编钟 / 古筝 / 战鼓 / Braam）…";
});

exportBtn.addEventListener("click", async () => {
  if (!stage) return;
  if (typeof VideoEncoder === "undefined") {
    statusEl.textContent = "当前浏览器未开放 WebCodecs VideoEncoder API（请使用新版 Chrome / Edge）。";
    return;
  }
  playing = false;
  stopPlaybackAudio();
  previewBtn.textContent = "播放预览 (含配乐)";
  exportBtn.disabled = true;

  const fps = 30;
  const totalFrames = DURATION_SEC * fps;
  const vSamples = [];
  let avcC = null;

  const enc = new VideoEncoder({
    output: (chunk, meta) => {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      if (meta?.decoderConfig?.description && !avcC) {
        avcC = new Uint8Array(meta.decoderConfig.description);
      }
      vSamples.push({ data, dur: 1000, key: chunk.type === "key" });
    },
    error: (err) => { statusEl.textContent = `编码失败：${err.message}`; },
  });

  enc.configure({
    codec: "avc1.420028",
    width: canvas.width,
    height: canvas.height,
    bitrate: 10_000_000,
    framerate: fps,
  });

  for (let f = 0; f < totalFrames; f++) {
    stage.renderAt(f / fps);
    const vf = new VideoFrame(canvas, { timestamp: Math.round((f * 1_000_000) / fps) });
    enc.encode(vf, { keyFrame: f % 60 === 0 });
    vf.close();
    if (f % 15 === 0) {
      statusEl.textContent = `正在逐帧渲染并编码 H.264：${f}/${totalFrames} 帧`;
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  await enc.flush();
  enc.close();

  statusEl.textContent = "正在封装 Faststart MP4 容器…";
  const mp4 = muxMp4Faststart({
    width: canvas.width,
    height: canvas.height,
    videoTimescale: fps * 1000,
    avcC,
    videoSamples: vSamples,
  });

  const url = URL.createObjectURL(new Blob([mp4], { type: "video/mp4" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "青绿九州-cnciv-trailer-1080p.mp4";
  document.body.appendChild(a);
  a.click();
  a.remove();
  exportBtn.disabled = false;
  statusEl.textContent = `导出完成：${(mp4.length / 1e6).toFixed(2)} MB Faststart MP4`;
});

init().catch((err) => { statusEl.textContent = `初始化失败：${err.message}`; });
