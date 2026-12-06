/**
 * MediNav AI — Real Headless Chrome Responsive Audit Across 11 Viewports & All Routes
 * Uses Chrome DevTools Protocol over Node 24's built-in WebSocket + HTTP server.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT_PREVIEW = 4183;
const PORT_CDP = 9235;
const USER_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "medinav-cdp-"));

const VIEWPORTS = [320, 360, 375, 390, 430, 768, 1024, 1280, 1366, 1440, 1920];
const ROUTES = [
  "/",
  "/auth",
  "/scan",
  "/home",
  "/navigate",
  "/departments",
  "/doctors",
  "/services",
  "/assistant",
  "/emergency",
  "/ar",
  "/profile",
  "/settings",
  "/notifications",
  "/accessibility",
  "/feedback",
  "/history",
  "/help",
];

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function getJson(url) {
  return new Promise((resolve, reject) => {
    http
      .get(url, (res) => {
        let body = "";
        res.on("data", (d) => (body += d));
        res.on("end", () => {
          try {
            resolve(JSON.parse(body));
          } catch (e) {
            reject(e);
          }
        });
      })
      .on("error", reject);
  });
}

async function waitForUrl(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      await new Promise((resolve, reject) => {
        http
          .get(url, (res) => {
            res.resume();
            resolve();
          })
          .on("error", reject);
      });
      return;
    } catch {
      await sleep(250);
    }
  }
  throw new Error(`Timeout waiting for ${url}`);
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.openPromise = new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve);
      this.ws.addEventListener("error", reject);
    });
    this.ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    });
  }

  async connect() {
    await this.openPromise;
  }

  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    try {
      this.ws.close();
    } catch {}
  }
}

async function run() {
  const serverProc = spawn(
    "cmd",
    ["/c", "npx", "vite", "preview", "--host", "127.0.0.1", "--port", String(PORT_PREVIEW), "--strictPort"],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  let serverLog = "";
  serverProc.stdout.on("data", (d) => (serverLog += d.toString()));
  serverProc.stderr.on("data", (d) => (serverLog += d.toString()));

  const chromeProc = spawn(
    CHROME_PATH,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      `--remote-debugging-port=${PORT_CDP}`,
      `--user-data-dir=${USER_DATA_DIR}`,
      "about:blank",
    ],
    { stdio: "ignore" },
  );

  let cdp;
  try {
    await waitForUrl(`http://127.0.0.1:${PORT_PREVIEW}/home`, 20000).catch((e) => {
      throw new Error(`${e.message}\nServer output:\n${serverLog}`);
    });
    await waitForUrl(`http://127.0.0.1:${PORT_CDP}/json/version`, 15000);

    const targets = await getJson(`http://127.0.0.1:${PORT_CDP}/json/list`);
    const pageTarget = targets.find((t) => t.type === "page") ?? targets[0];
    if (!pageTarget?.webSocketDebuggerUrl) {
      throw new Error("No Chrome DevTools page target available");
    }

    cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1366,
      height: 820,
      deviceScaleFactor: 1,
      mobile: false,
    });

    // Seed verified session in localStorage once on origin so /navigate displays map + controls
    await cdp.send("Page.navigate", { url: `http://127.0.0.1:${PORT_PREVIEW}/home` });
    await sleep(1200);
    await cdp.send("Runtime.evaluate", {
      expression: `localStorage.setItem('medinav.session.v3', JSON.stringify({
        user: { name: 'QA Presenter', email: 'qa@medinav.ai', guest: true },
        currentLocation: { hospital: 'Apollo Metro Institute', floor: 'Ground Floor', floorId: 'G', location: 'Main Atrium', anchorId: 'G-ATR-014', locationSource: 'qr' },
        a11y: { largeText: false, highContrast: false, voiceGuidance: false, wheelchair: false, haptics: false },
        routePreferences: { preferLifts: true, preferRamps: false, avoidStairs: false }
      }));`,
    });

    const issues = [];
    let checks = 0;

    // 1. Test ALL 18 routes at critical widths (320, 375, 768, 1366, 1920)
    const coreWidths = [320, 375, 768, 1366, 1920];
    for (const route of ROUTES) {
      await cdp.send("Page.navigate", { url: `http://127.0.0.1:${PORT_PREVIEW}${route}` });
      await sleep(750);

      for (const width of coreWidths) {
        await cdp.send("Emulation.setDeviceMetricsOverride", {
          width,
          height: width < 768 ? 720 : 900,
          deviceScaleFactor: 1,
          mobile: width < 768,
        });
        await sleep(120);

        const res = await cdp.send("Runtime.evaluate", {
          returnByValue: true,
          expression: `(() => {
            const docW = document.documentElement.scrollWidth;
            const winW = window.innerWidth;
            const navLinks = Array.from(document.querySelectorAll('nav[aria-label="Primary"] a')).map(a => {
              const r = a.getBoundingClientRect();
              return { left: r.left, right: r.right, width: r.width };
            });
            const navOverflow = navLinks.some(n => n.right > winW + 1 || n.left < -1);
            return { docW, winW, overflowX: docW > winW + 1, navOverflow };
          })()`,
        });

        const v = res.result.value;
        checks++;
        if (v.overflowX || v.navOverflow) {
          issues.push({ route, width, ...v });
        }
      }
    }

    // 2. Test ALL 11 viewports specifically on /home, /navigate (with active destination + FloorMap), and /scan
    const keyRoutes = ["/home", "/navigate", "/scan"];
    for (const route of keyRoutes) {
      await cdp.send("Page.navigate", { url: `http://127.0.0.1:${PORT_PREVIEW}${route}` });
      await sleep(900);

      // Select Cardiology on /navigate so FloorMap + Demo Mode + Metric bar + Stepper are all active!
      if (route === "/navigate") {
        await cdp.send("Runtime.evaluate", {
          expression: `(() => {
            const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('Cardiology'));
            if (btn) btn.click();
          })()`,
        });
        await sleep(500);
      }

      for (const width of VIEWPORTS) {
        await cdp.send("Emulation.setDeviceMetricsOverride", {
          width,
          height: width < 768 ? 720 : 900,
          deviceScaleFactor: 1,
          mobile: width < 768,
        });
        await sleep(120);

        const res = await cdp.send("Runtime.evaluate", {
          returnByValue: true,
          expression: `(() => {
            const docW = document.documentElement.scrollWidth;
            const winW = window.innerWidth;
            const svg = document.querySelector('svg[role="img"]');
            const svgRect = svg ? svg.getBoundingClientRect() : null;
            const zoomBtn = document.querySelector('button[aria-label="Zoom in floor map"]');
            return {
              docW,
              winW,
              overflowX: docW > winW + 1,
              svgW: svgRect ? Math.round(svgRect.width) : null,
              svgH: svgRect ? Math.round(svgRect.height) : null,
              hasZoomControl: Boolean(zoomBtn),
            };
          })()`,
        });
        const v = res.result.value;
        checks++;
        if (v.overflowX || (route === "/navigate" && (!v.svgW || v.svgW > width || !v.hasZoomControl))) {
          issues.push({ route, width, ...v });
        }
      }
    }

    console.log("====================================================================");
    console.log(`   BROWSER RESPONSIVE CHECKS: ${checks} RUN / ${issues.length} ISSUES`);
    console.log("====================================================================");
    if (issues.length > 0) {
      console.log(JSON.stringify(issues, null, 2));
      process.exitCode = 1;
    }
  } finally {
    if (cdp) cdp.close();
    try {
      if (chromeProc.pid) spawn("taskkill", ["/pid", String(chromeProc.pid), "/f", "/t"]);
    } catch {}
    try {
      if (serverProc.pid) spawn("taskkill", ["/pid", String(serverProc.pid), "/f", "/t"]);
    } catch {}
    await sleep(300);
    try {
      fs.rmSync(USER_DATA_DIR, { recursive: true, force: true });
    } catch {}
  }
}

run().catch((err) => {
  console.error("Responsive browser check error:", err);
  process.exit(1);
});
