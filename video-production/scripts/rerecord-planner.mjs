import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE_DIR = path.resolve(__dirname, "..");
const CAP_DIR = path.join(BASE_DIR, "public", "captures");
const RAW_DIR = path.join(BASE_DIR, "tmp", "raw-captures");
const cachedPlan = JSON.parse(fs.readFileSync(path.join(RAW_DIR, "cached-plan.json"), "utf8"));

const exe = path.join(process.env.LOCALAPPDATA || "", "ms-playwright", "chromium-1255", "chrome-win64", "chrome.exe");
const ff = execFileSync("python", ["-c", "import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())"], { encoding: "utf8" }).trim();

const browser = await chromium.launch({
  headless: true,
  executablePath: exe,
  args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage", "--use-gl=angle", "--use-angle=swiftshader-webgl", "--enable-webgl", "--ignore-gpu-blocklist"],
});

const ctx = await browser.newContext({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 1,
  colorScheme: "dark",
  permissions: [],
  recordVideo: { dir: RAW_DIR, size: { width: 1920, height: 1080 } },
});

const page = await ctx.newPage();
await page.route("**/api/plan", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(cachedPlan) }));

const t0 = Date.now();
await page.goto("http://localhost:3005/plan?city=bengaluru", { waitUntil: "domcontentloaded" });
await page.waitForLoadState("networkidle").catch(() => {});
await page.waitForTimeout(2200);

const fromInput = page.getByPlaceholder("Your location or starting point");
const toInput = page.getByPlaceholder("Choose destination");
await fromInput.fill("Majestic Bus Station");
await page.waitForTimeout(300);
await toInput.fill("Central Silk Board");
await page.waitForTimeout(350);
// Click neutral panel heading/area or Escape so autocomplete closes completely!
await page.keyboard.press("Escape");
await page.waitForTimeout(250);

// Mark exact moment routes are requested -> we'll trim cleanly to ~0.4s before results appear
const searchMarkSec = (Date.now() - t0) / 1000;
await page.getByRole("button", { name: "Get directions" }).click();
await page.waitForTimeout(2600);

// Hover bus route, then hover metro route, then click metro route for vertical timeline!
const metroCard = page.locator("aside button").filter({ hasText: "Green Line" }).first();
const directBusCard = page.locator("aside button").filter({ hasText: "348-C" }).first();
if (await directBusCard.isVisible().catch(() => false)) {
  await directBusCard.hover();
  await page.waitForTimeout(1800);
}
if (await metroCard.isVisible().catch(() => false)) {
  await metroCard.hover();
  await page.waitForTimeout(1800);
  await metroCard.click();
  await page.waitForTimeout(3200);
}

const webmPath = await page.video().path();
await ctx.close();
await browser.close();

const trimStart = Math.max(0.5, searchMarkSec + 0.35);
const outMp4 = path.join(CAP_DIR, "02-planner.mp4");
console.log(`Re-captured ${webmPath}, trimStart=${trimStart.toFixed(2)}s`);
execFileSync(ff, [
  "-y", "-ss", trimStart.toFixed(2), "-i", webmPath, "-t", "10.5",
  "-vf", "scale=1920:1080:flags=lanczos,fps=30",
  "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-an", "-movflags", "+faststart",
  outMp4,
], { stdio: "ignore" });

// Extract 2 verification frames
const checkDir = path.join(BASE_DIR, "tmp", "cap-check");
for (const [tag, sec] of [["02-planner-list.png", 3.5], ["02-planner-detail.png", 8.0]]) {
  execFileSync(ff, ["-y", "-ss", String(sec), "-i", outMp4, "-frames:v", "1", path.join(checkDir, tag)], { stdio: "ignore" });
}
console.log("DONE re-recording 02-planner.mp4");
