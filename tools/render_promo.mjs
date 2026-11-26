// Zero-dependency headless Chromium + FFmpeg 1080p 60fps promotional video renderer for 《青绿九州 (cnciv)》.
import http from "node:http";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import net from "node:net";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const WEB_DIR = path.join(ROOT, "web");
const OUT_MP4 = path.join(ROOT, "dist", "qinglv-jiuzhou-promo-1080p.mp4");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

function findBrowser() {
  const candidates = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error("Chrome/Edge binary not found");
}

function findFfmpeg() {
  const probe = spawnSync("where.exe", ["ffmpeg"], { encoding: "utf8" });
  if (probe.status === 0 && probe.stdout.trim()) {
    return probe.stdout.trim().split(/\r?\n/)[0];
  }
  const wingetPath = path.join(
    os.homedir(),
    "AppData", "Local", "Microsoft", "WinGet", "Packages",
    "Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe",
    "ffmpeg-7.1.1-full_build", "bin", "ffmpeg.exe"
  );
  if (fs.existsSync(wingetPath)) return wingetPath;
  throw new Error("ffmpeg binary not found");
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }

  async connect() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve, { once: true });
      this.ws.addEventListener("error", reject, { once: true });
    });
    this.ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id) {
        const p = this.pending.get(msg.id);
        if (p) {
          this.pending.delete(msg.id);
          if (msg.error) p.reject(new Error(`${msg.error.message} (${msg.error.code})`));
          else p.resolve(msg.result);
        }
      } else if (msg.method) {
        const set = this.listeners.get(msg.method);
        if (set) for (const fn of set) fn(msg.params);
      }
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, new Set());
    this.listeners.get(method).add(fn);
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evalAsync(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(`Browser eval exception: ${JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result?.value;
  }

  close() {
    try { this.ws.close(); } catch (_) {}
  }
}

async function waitForJson(url, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch (_) {}
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new Error(`Timeout waiting for ${url}`);
}

async function main() {
  const browserBin = findBrowser();
  const ffmpegBin = findFfmpeg();
  await fsp.mkdir(path.dirname(OUT_MP4), { recursive: true });

  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), "cnciv-promo-"));
  const uiDir = path.join(tmpDir, "ui");
  const profileDir = path.join(tmpDir, "profile");
  await fsp.mkdir(uiDir, { recursive: true });
  await fsp.mkdir(profileDir, { recursive: true });
  const wavPath = path.join(tmpDir, "score.wav");

  let ffmpegProc = null;
  let ffmpegDonePromise = null;
  let frameCount = 0;

  let resolveRenderDone;
  let rejectRenderDone;
  const renderDonePromise = new Promise((res, rej) => {
    resolveRenderDone = res;
    rejectRenderDone = rej;
  });

  const server = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, "http://127.0.0.1");
      if (u.pathname.startsWith("/__promo__/ui/")) {
        const name = path.basename(u.pathname);
        const fp = path.join(uiDir, name);
        if (!fs.existsSync(fp)) {
          res.writeHead(404).end("missing ui shot");
          return;
        }
        const buf = await fsp.readFile(fp);
        res.writeHead(200, { "Content-Type": "image/png", "Cache-Control": "no-store" }).end(buf);
        return;
      }

      if (u.pathname === "/__promo__/audio" && req.method === "POST") {
        const wavBuf = await readBody(req);
        await fsp.writeFile(wavPath, wavBuf);
        console.log(`[promo] received audio track (${(wavBuf.length / 1e6).toFixed(2)} MB WAV), launching ffmpeg...`);

        const ffArgs = [
          "-y",
          "-f", "rawvideo", "-pix_fmt", "rgba", "-s", "1920x1080", "-r", "60", "-i", "pipe:0",
          "-i", wavPath,
          "-map", "0:v:0", "-map", "1:a:0",
          "-c:v", "libx264", "-preset", "medium", "-crf", "17",
          "-profile:v", "high", "-level", "4.2", "-pix_fmt", "yuv420p",
          "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-ac", "2",
          "-movflags", "+faststart", "-shortest",
          OUT_MP4,
        ];
        ffmpegProc = spawn(ffmpegBin, ffArgs, { stdio: ["pipe", "ignore", "pipe"] });
        let ffErr = "";
        ffmpegProc.stderr.on("data", (chunk) => { ffErr += chunk.toString(); });
        ffmpegDonePromise = new Promise((resolve, reject) => {
          ffmpegProc.on("close", (code) => {
            if (code === 0) resolve();
            else reject(new Error(`ffmpeg exited ${code}: ${ffErr.slice(-800)}`));
          });
          ffmpegProc.on("error", reject);
        });
        res.writeHead(200).end("ok");
        return;
      }

      if (u.pathname === "/__promo__/frame" && req.method === "POST") {
        const buf = await readBody(req);
        if (!ffmpegProc) {
          res.writeHead(409).end("no ffmpeg");
          return;
        }
        if (!ffmpegProc.stdin.write(buf)) {
          await new Promise((resolve) => ffmpegProc.stdin.once("drain", resolve));
        }
        frameCount++;
        if (frameCount % 120 === 0) {
          console.log(`[promo] encoded frames: ${frameCount}/1920 (${(frameCount / 60).toFixed(1)}s)`);
        }
        res.writeHead(200).end("ok");
        return;
      }

      if (u.pathname === "/__promo__/done" && req.method === "POST") {
        const meta = JSON.parse((await readBody(req)).toString() || "{}");
        console.log(`[promo] browser finished rendering ${meta.totalFrames} frames @ ${meta.fps}fps`);
        if (ffmpegProc?.stdin) ffmpegProc.stdin.end();
        resolveRenderDone(meta);
        res.writeHead(200).end("ok");
        return;
      }

      if (u.pathname === "/__promo__/error" && req.method === "POST") {
        const err = JSON.parse((await readBody(req)).toString() || "{}");
        rejectRenderDone(new Error(`Browser error: ${err.message}\n${err.stack || ""}`));
        res.writeHead(200).end("ok");
        return;
      }

      // Static file serving from F:\Projects\Chats\cnciv\web
      let rel = decodeURIComponent(u.pathname);
      if (rel === "/") rel = "/index.html";
      const filePath = path.normalize(path.join(WEB_DIR, rel));
      if (!filePath.startsWith(WEB_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404).end("Not found");
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        "Content-Type": MIME[ext] || "application/octet-stream",
        "Cache-Control": "no-store",
      });
      fs.createReadStream(filePath).pipe(res);
    } catch (e) {
      res.writeHead(500).end(e.message);
    }
  });

  const httpPort = await new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve(server.address().port));
  });
  const cdpPort = await getFreePort();
  console.log(`[promo] HTTP http://127.0.0.1:${httpPort} | CDP port ${cdpPort}`);

  let browserProc = null;
  let cdp = null;

  try {
    browserProc = spawn(browserBin, [
      "--headless=new",
      "--disable-gpu-sandbox",
      "--autoplay-policy=no-user-gesture-required",
      "--no-first-run",
      "--no-default-browser-check",
      "--window-size=1920,1080",
      `--remote-debugging-port=${cdpPort}`,
      `--user-data-dir=${profileDir}`,
      "about:blank",
    ], { stdio: "ignore" });

    const targets = await waitForJson(`http://127.0.0.1:${cdpPort}/json/list`, 15000);
    const pageTarget = targets.find((t) => t.type === "page") || targets[0];
    if (!pageTarget?.webSocketDebuggerUrl) {
      throw new Error("Could not acquire CDP WebSocket URL");
    }

    cdp = new CdpClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false,
    });
    cdp.on("Runtime.exceptionThrown", (p) => {
      console.error("[promo browser exception]", p.exceptionDetails?.text || p.exceptionDetails);
    });

    // Step A: Capture 3 native 1920x1080 screenshots of the v3 Imperial Lacquer UI
    console.log("[promo] capturing 1920x1080 UI showcase frames from index.html...");
    await cdp.send("Page.navigate", { url: `http://127.0.0.1:${httpPort}/index.html` });
    await cdp.evalAsync(`(async () => {
      await document.fonts.ready;
      for (let i = 0; i < 60; i++) {
        const ov = document.getElementById('loadingOverlay');
        if (!ov || getComputedStyle(ov).display === 'none' || getComputedStyle(ov).opacity === '0') break;
        await new Promise(r => setTimeout(r, 150));
      }
      await new Promise(r => setTimeout(r, 250));
      return true;
    })()`);

    await cdp.evalAsync(`(async () => {
      document.getElementById('lensPillBtn')?.click();
      window.CNCIV?.setLens('gdp_per_capita');
      window.CNCIV?.selectProvince('510000');
      await new Promise(r => setTimeout(r, 480));
    })()`);
    const s1 = await cdp.send("Page.captureScreenshot", { format: "png" });
    await fsp.writeFile(path.join(uiDir, "panels.png"), Buffer.from(s1.data, "base64"));

    await cdp.evalAsync(`(async () => {
      window.CNCIV?.openAdvisors('hubu');
      await new Promise(r => setTimeout(r, 320));
    })()`);
    const s2 = await cdp.send("Page.captureScreenshot", { format: "png" });
    await fsp.writeFile(path.join(uiDir, "advisors.png"), Buffer.from(s2.data, "base64"));

    await cdp.evalAsync(`(async () => {
      document.getElementById('closeAdvisorsBtn')?.click();
      document.querySelector('#advisorsModal .modal-close')?.click();
      window.CNCIV?.openCityView('310000');
      await new Promise(r => setTimeout(r, 320));
    })()`);
    const s3 = await cdp.send("Page.captureScreenshot", { format: "png" });
    await fsp.writeFile(path.join(uiDir, "cityview.png"), Buffer.from(s3.data, "base64"));
    console.log("[promo] captured panels.png, advisors.png, cityview.png");

    // Step B: Navigate to trailer studio in headless autorun mode (1920x1080 @ 60fps)
    console.log("[promo] starting 1920x1080 60fps sequence render + H.264/AAC encode...");
    await cdp.send("Page.navigate", {
      url: `http://127.0.0.1:${httpPort}/dev/trailer.html?autorun=1&fps=60&uiShots=1`,
    });

    await renderDonePromise;
    await ffmpegDonePromise;
    const stat = await fsp.stat(OUT_MP4);
    console.log(`[promo] SUCCESS -> ${OUT_MP4} (${(stat.size / 1e6).toFixed(2)} MB)`);
  } finally {
    try { cdp?.close(); } catch (_) {}
    try { browserProc?.kill("SIGTERM"); } catch (_) {}
    try { server.close(); } catch (_) {}
    await new Promise((r) => setTimeout(r, 250));
    await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
