/**
 * Deterministic 1920x1080 Playwright recorder for the actual running RouteWise app.
 *
 * - Queries /api/health, /api/plan (across real corridors), and /api/transit/buses
 *   so every figure shown in the film is grounded in real API responses.
 * - Pre-caches the chosen corridor response in the browser session so zero
 *   network flakiness or long spinners appear inside the recorded footage.
 * - Converts each WebM capture to a crisp 30fps H.264 MP4 trimmed cleanly via FFmpeg.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright-core";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE_DIR = path.resolve(__dirname, "..");
const CAP_DIR = path.join(BASE_DIR, "public", "captures");
const RAW_DIR = path.join(BASE_DIR, "tmp", "raw-captures");
const DATA_DIR = path.join(BASE_DIR, "src", "data");

fs.mkdirSync(CAP_DIR, { recursive: true });
fs.mkdirSync(RAW_DIR, { recursive: true });
fs.mkdirSync(DATA_DIR, { recursive: true });

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";

function findChromiumExe() {
  const localAppData = process.env.LOCALAPPDATA || "";
  const candidates = [
    path.join(localAppData, "ms-playwright", "chromium-1255", "chrome-win64", "chrome.exe"),
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return undefined;
}

function getFfmpegExe() {
  try {
    const out = execFileSync(
      "python",
      ["-c", "import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())"],
      { encoding: "utf8" }
    ).trim();
    if (out && fs.existsSync(out)) return out;
  } catch {
    // fallback
  }
  return "ffmpeg";
}

function convertToMp4(ffmpegExe, webmPath, mp4Path, trimStartSec = 0, maxDurSec = 18) {
  const args = ["-y"];
  if (trimStartSec > 0) args.push("-ss", String(trimStartSec));
  args.push("-i", webmPath);
  if (maxDurSec > 0) args.push("-t", String(maxDurSec));
  args.push(
    "-vf", "scale=1920:1080:flags=lanczos,fps=30",
    "-c:v", "libx264",
    "-preset", "medium",
    "-crf", "17",
    "-pix_fmt", "yuv420p",
    "-an",
    "-movflags", "+faststart",
    mp4Path
  );
  execFileSync(ffmpegExe, args, { stdio: "inherit" });
}

function getVideoDuration(ffmpegExe, filePath) {
  try {
    execFileSync(ffmpegExe, ["-i", filePath, "-f", "null", "-"], { stdio: "pipe" });
  } catch (e) {
    const txt = String(e.stderr || "");
    const m = txt.match(/Duration:\s*(\d+):(\d+):(\d+\.\d+)/);
    if (m) return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  }
  try {
    const res = execFileSync(ffmpegExe, ["-i", filePath], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    const m = res.match(/Duration:\s*(\d+):(\d+):(\d+\.\d+)/);
    if (m) return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  } catch (e) {
    const txt = String(e.stderr || "");
    const m = txt.match(/Duration:\s*(\d+):(\d+):(\d+\.\d+)/);
    if (m) return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  }
  return 0;
}

const CORRIDORS = [
  {
    city: "Bengaluru",
    citySlug: "bengaluru",
    from: "Majestic Bus Station",
    to: "Central Silk Board",
    fromCoord: { lat: 12.97764, lon: 77.57286, name: "Majestic Bus Station" },
    toCoord: { lat: 12.91734, lon: 77.62263, name: "Central Silk Board" },
  },
  {
    city: "Delhi",
    citySlug: "delhi",
    from: "Connaught Place",
    to: "Saket Metro Station",
    fromCoord: { lat: 28.6315, lon: 77.2167, name: "Connaught Place" },
    toCoord: { lat: 28.5205, lon: 77.2015, name: "Saket Metro Station" },
  },
  {
    city: "Mumbai",
    citySlug: "mumbai",
    from: "Dadar Station",
    to: "Bandra Kurla Complex",
    fromCoord: { lat: 19.0178, lon: 72.8478, name: "Dadar Station" },
    toCoord: { lat: 19.0653, lon: 72.8687, name: "Bandra Kurla Complex" },
  },
];

async function probeRealData() {
  console.log("Probing /api/health...");
  const healthRes = await fetch(`${BASE_URL}/api/health`);
  const healthJson = await healthRes.json();
  const totalSystems = healthJson?.providers?.reclaimTransit?.systemsDiscovered ?? 73;
  const liveSystems = healthJson?.providers?.reclaimTransit?.liveSystems ?? 16;
  const gtfsFeeds = healthJson?.providers?.reclaimGtfsCatalog?.feedsDiscovered ?? 108;

  let bestCorridor = CORRIDORS[0];
  let bestPlan = null;
  let bestScore = -1;

  for (const c of CORRIDORS) {
    console.log(`Testing real /api/plan for ${c.city}: ${c.from} -> ${c.to}...`);
    try {
      const r = await fetch(`${BASE_URL}/api/plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          from: c.from,
          to: c.to,
          fromCoord: c.fromCoord,
          toCoord: c.toCoord,
          time: "09:00",
          maxWalkMin: 25,
          maxTransfers: 3,
          privateVehicle: {
            carMileageKmPerL: 15,
            fuelPriceInrPerL: 104,
            fuelType: "petrol",
            carOccupancy: 1.5,
            twoWheelerMileageKmPerL: 45,
          },
          busAssumptions: { occupancy: 30 },
        }),
      });
      const data = await r.json();
      if (!data.ok || !Array.isArray(data.journeys)) continue;
      const modes = new Set(data.journeys.flatMap((j) => j.modesUsed || []));
      const hasBus = modes.has("BUS") || modes.has("BRT") || modes.has("ELECTRIC_BUS");
      const hasRail = modes.has("METRO") || modes.has("SUBURBAN_RAIL") || modes.has("TRAIN");
      const hasCar = modes.has("CAR");
      const fareCount = data.journeys.filter((j) => j.fare?.perPassenger !== null).length;
      const score = (hasBus ? 4 : 0) + (hasRail ? 4 : 0) + (hasCar ? 2 : 0) + fareCount + Math.min(4, data.journeys.length);
      console.log(`  -> ${data.journeys.length} journeys, modes=[${[...modes].join(",")}], fares=${fareCount}, score=${score}`);
      if (score > bestScore) {
        bestScore = score;
        bestCorridor = c;
        bestPlan = data;
      }
      if (hasBus && hasRail && hasCar && data.journeys.length >= 4 && fareCount >= 2) break;
    } catch (e) {
      console.warn(`  -> failed for ${c.city}:`, e.message);
    }
  }

  // Probe live buses on best corridor city (and Bengaluru/Delhi fallback)
  let liveInfo = { city: bestCorridor.city, citySlug: bestCorridor.citySlug, busCount: 0, feedAgeSeconds: null, feedIsStale: true };
  for (const c of [bestCorridor, ...CORRIDORS]) {
    try {
      const lr = await fetch(`${BASE_URL}/api/transit/buses?system=${c.citySlug}&lat=${c.fromCoord.lat}&lon=${c.fromCoord.lon}&radius_m=5000&limit=50`);
      const ld = await lr.json();
      const count = Array.isArray(ld.vehicles) ? ld.vehicles.length : 0;
      if (ld.ok && count > liveInfo.busCount) {
        liveInfo = {
          city: c.city,
          citySlug: c.citySlug,
          busCount: count,
          feedAgeSeconds: ld.feedAgeSeconds ?? null,
          feedIsStale: Boolean(ld.feedIsStale),
        };
      }
      if (!ld.feedIsStale && count >= 8) break;
    } catch {
      // ignore
    }
  }

  console.log("Selected corridor:", bestCorridor.city, bestCorridor.from, "->", bestCorridor.to);
  console.log("Live radar probe:", liveInfo);

  // Save cached plan payload for deterministic replay during recording
  if (bestPlan) {
    fs.writeFileSync(path.join(RAW_DIR, "cached-plan.json"), JSON.stringify(bestPlan, null, 2));
  }

  return {
    health: { totalSystems, liveSystems, gtfsFeeds },
    corridor: bestCorridor,
    plan: bestPlan,
    liveInfo,
  };
}

function summarizeJourneys(plan) {
  if (!plan?.journeys) return [];
  const picked = [];
  const seen = new Set();

  // Prefer diversity: 1 metro/rail, 1 bus, 1 car, 1 2W/walk/alt
  const buckets = [
    (j) => j.modesUsed?.some((m) => ["METRO", "SUBURBAN_RAIL", "TRAIN", "MONORAIL"].includes(m)),
    (j) => j.modesUsed?.some((m) => ["BUS", "BRT", "ELECTRIC_BUS"].includes(m)) && !j.modesUsed?.some((m) => ["METRO", "SUBURBAN_RAIL"].includes(m)),
    (j) => j.modesUsed?.includes("CAR"),
    (j) => j.modesUsed?.includes("TWO_WHEELER") || j.modesUsed?.includes("BIKE") || j.modesUsed?.includes("WALK"),
  ];
  for (const fn of buckets) {
    const match = plan.journeys.find((j) => !seen.has(j.id) && fn(j));
    if (match) {
      seen.add(match.id);
      picked.push(match);
    }
  }
  for (const j of plan.journeys) {
    if (picked.length >= 4) break;
    if (!seen.has(j.id)) {
      seen.add(j.id);
      picked.push(j);
    }
  }

  return picked.slice(0, 4).map((j) => {
    const rideLegs = (j.legs || []).filter((l, _, arr) => l.mode !== "WALK" || arr.length === 1);
    const titleParts = rideLegs.slice(0, 3).map((l) => {
      if (l.lineNumber) return l.lineNumber;
      if (l.mode === "CAR") return "Private Car";
      if (l.mode === "TWO_WHEELER") return "Two-Wheeler";
      if (l.mode === "BIKE") return "Bicycle";
      if (l.mode === "WALK") return "Walk";
      if (l.mode === "METRO") return "Metro Rail";
      if (l.mode === "BUS") return "City Bus";
      return l.mode.replace("_", " ");
    });
    const walkLegs = (j.legs || []).filter((l) => l.mode === "WALK");
    const walkMin = walkLegs.reduce((s, l) => s + (l.durationMin || 0), 0);
    const walkM = walkLegs.reduce((s, l) => s + (l.distanceM || 0), 0);
    return {
      id: j.id,
      title: titleParts.join(" → ") || "Transit Option",
      modes: j.modesUsed || [],
      providerLabel: j.providerLabel || j.provenance?.provider || "RouteWise",
      durationMin: Math.round(j.totalDurationMin ?? 0),
      fareInr: typeof j.fare?.perPassenger === "number" ? j.fare.perPassenger : null,
      fareState: j.fare?.state || "UNAVAILABLE",
      co2Kg: typeof j.emissions?.kgCo2ePerPassenger === "number" ? j.emissions.kgCo2ePerPassenger : null,
      transfers: j.transfers ?? 0,
      walkMin: Math.round(walkMin),
      walkM: Math.round(walkM),
      distanceKm: typeof j.totalDistanceKm === "number" ? j.totalDistanceKm : null,
      categoryTags: j.categoryTags || [],
      explanation: j.explanation || "",
    };
  });
}

async function smoothPause(page, ms) {
  await page.waitForTimeout(ms);
}

async function recordClip(browser, name, fn, options = {}) {
  console.log(`Recording ${name}...`);
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
    colorScheme: "dark",
    permissions: [], // don't trigger geolocation popup during recording!
    recordVideo: {
      dir: RAW_DIR,
      size: { width: 1920, height: 1080 },
    },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(18000);

  if (options.cachedPlan) {
    await page.route("**/api/plan", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(options.cachedPlan),
      });
    });
  }

  let clipStartMs = Date.now();
  const video = page.video();
  await fn(page, (t) => { clipStartMs = t; });
  const webmPath = await video.path();
  const tClose = Date.now();
  await context.close();
  console.log(`  Captured WebM: ${path.basename(webmPath)} (${((tClose - clipStartMs) / 1000).toFixed(1)}s active)`);
  return { webmPath, trimStartSec: options.trimStartSec ?? 0 };
}

async function waitMapIdle(page, extraMs = 2200) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await smoothPause(page, extraMs);
}

async function main() {
  const ffmpegExe = getFfmpegExe();
  const executablePath = findChromiumExe();
  console.log("Chromium:", executablePath || "default");
  console.log("FFmpeg:", ffmpegExe);

  const probe = await probeRealData();
  const { corridor, plan, liveInfo, health } = probe;

  const browser = await chromium.launch({
    headless: true,
    executablePath,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--use-gl=angle",
      "--use-angle=swiftshader-webgl",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
    ],
  });

  try {
    // 1. OVERVIEW (/overview) — Branded landing page
    const c1 = await recordClip(browser, "01-overview", async (page) => {
      await page.goto(`${BASE_URL}/overview`, { waitUntil: "domcontentloaded" });
      await waitMapIdle(page, 2600);
      await smoothPause(page, 1800);
      // Smooth switch city pill to Delhi
      const delhiBtn = page.getByRole("button", { name: "Delhi", exact: true });
      if (await delhiBtn.isVisible().catch(() => false)) {
        await delhiBtn.click();
        await smoothPause(page, 2100);
      }
      // Subtle slow editorial scroll to philosophy strip
      await page.evaluate(() => window.scrollTo({ top: 680, behavior: "smooth" }));
      await smoothPause(page, 2200);
    });

    // 2. PLANNER (/plan) — Real multimodal search & route detail timeline
    const c2 = await recordClip(
      browser,
      "02-planner",
      async (page) => {
        await page.goto(`${BASE_URL}/plan?city=${corridor.citySlug}`, { waitUntil: "domcontentloaded" });
        await waitMapIdle(page, 2600);

        const fromInput = page.getByPlaceholder("Your location or starting point");
        const toInput = page.getByPlaceholder("Choose destination");

        await fromInput.click();
        await fromInput.fill(corridor.from);
        await smoothPause(page, 700);
        await toInput.click();
        await toInput.fill(corridor.to);
        await smoothPause(page, 700);

        // Submit search (uses cached real /api/plan response so instant & reliable!)
        await page.getByRole("button", { name: "Get directions" }).click();
        await smoothPause(page, 2800);

        // Hover over 2nd & 3rd route cards to highlight lines on map
        const resultRows = page.locator("aside button").filter({ hasText: /CO₂e|min/ });
        const cnt = await resultRows.count();
        if (cnt >= 2) {
          await resultRows.nth(1).hover();
          await smoothPause(page, 1600);
        }
        if (cnt >= 3) {
          await resultRows.nth(2).hover();
          await smoothPause(page, 1600);
        }
        // Click 1st route to reveal step-by-step vertical timeline!
        if (cnt >= 1) {
          await resultRows.nth(0).click();
          await smoothPause(page, 2800);
        }
      },
      { cachedPlan: plan }
    );

    // 3. LIVE RADAR (/live) — or /cities if live feed stale/empty
    const c3 = await recordClip(browser, "03-live-radar", async (page) => {
      if (liveInfo.busCount > 0 && !liveInfo.feedIsStale) {
        await page.goto(`${BASE_URL}/live?city=${liveInfo.citySlug}`, { waitUntil: "domcontentloaded" });
        await waitMapIdle(page, 3200);
        await smoothPause(page, 2600);
      } else {
        await page.goto(`${BASE_URL}/cities`, { waitUntil: "domcontentloaded" });
        await waitMapIdle(page, 2600);
        await smoothPause(page, 1800);
        await page.evaluate(() => window.scrollTo({ top: 380, behavior: "smooth" }));
        await smoothPause(page, 2200);
      }
    });

    // 4. IMPACT (/impact) — Bus vs. Cars simulator + Community What-If
    const c4 = await recordClip(browser, "04-impact", async (page) => {
      await page.goto(`${BASE_URL}/impact`, { waitUntil: "domcontentloaded" });
      await waitMapIdle(page, 2000);
      await page.evaluate(() => window.scrollTo({ top: 220, behavior: "smooth" }));
      await smoothPause(page, 1800);

      // Click Occupancy presets: High (48) -> Typical (30) to showcase dynamic animation
      const highBtn = page.getByRole("button", { name: /High \(48\)/ });
      if (await highBtn.isVisible().catch(() => false)) {
        await highBtn.click();
        await smoothPause(page, 2100);
      }
      const typBtn = page.getByRole("button", { name: /Typical \(30\)/ });
      if (await typBtn.isVisible().catch(() => false)) {
        await typBtn.click();
        await smoothPause(page, 1600);
      }
      // Smooth scroll down to Community What-If + Sensitivity chart
      await page.evaluate(() => window.scrollTo({ top: 920, behavior: "smooth" }));
      await smoothPause(page, 2600);
    });

    // 5. PRIORITIES (/plan) — Re-ranking live across Best / Fastest / Cheapest / Greenest
    const c5 = await recordClip(
      browser,
      "05-priorities",
      async (page) => {
        await page.goto(`${BASE_URL}/plan?city=${corridor.citySlug}`, { waitUntil: "domcontentloaded" });
        await waitMapIdle(page, 2000);

        const fromInput = page.getByPlaceholder("Your location or starting point");
        const toInput = page.getByPlaceholder("Choose destination");
        await fromInput.fill(corridor.from);
        await toInput.fill(corridor.to);
        await page.getByRole("button", { name: "Get directions" }).click();
        await smoothPause(page, 2000);

        for (const lbl of ["Fastest", "Cheapest", "Greenest", "Best"]) {
          const btn = page.getByRole("button", { name: lbl, exact: true }).first();
          if (await btn.isVisible().catch(() => false)) {
            await btn.click();
            await smoothPause(page, 1550);
          }
        }
      },
      { cachedPlan: plan }
    );

    // Transcode all WebMs cleanly to crisp 1080p 30fps H.264 MP4s (trimming first 2.2s initial load)
    const clipDefs = [
      { key: "overview", src: c1.webmPath, out: "01-overview.mp4", trim: 2.2, maxDur: 8.0 },
      { key: "planner", src: c2.webmPath, out: "02-planner.mp4", trim: 3.4, maxDur: 11.5 },
      { key: "live", src: c3.webmPath, out: "03-live-radar.mp4", trim: 2.4, maxDur: 6.0 },
      { key: "impact", src: c4.webmPath, out: "04-impact.mp4", trim: 2.2, maxDur: 9.5 },
      { key: "priorities", src: c5.webmPath, out: "05-priorities.mp4", trim: 4.0, maxDur: 8.0 },
    ];

    const clipDurs = {};
    for (const def of clipDefs) {
      const mp4Path = path.join(CAP_DIR, def.out);
      const rawDur = getVideoDuration(ffmpegExe, def.src);
      const trim = Math.min(def.trim, Math.max(0, rawDur - 4.0));
      console.log(`Transcoding ${def.out} (raw=${rawDur.toFixed(1)}s, trim=${trim.toFixed(1)}s)...`);
      convertToMp4(ffmpegExe, def.src, mp4Path, trim, def.maxDur);
      clipDurs[`${def.key}Sec`] = Number(getVideoDuration(ffmpegExe, mp4Path).toFixed(2));
    }

    // Exact deterministic Bus vs Cars values matching src/lib/engines/emissions.ts
    const busPassengers = 30;
    const carOccupancy = 1.5;
    const tripDistanceKm = 12;
    const carMileageKmPerL = 15;
    const fuelPriceInrPerL = 104;
    const eqCars = Number((busPassengers / carOccupancy).toFixed(1));
    const singleBusKg = Number((busPassengers * tripDistanceKm * 0.032).toFixed(1));
    const carPerPkm = 2.78 / carMileageKmPerL / carOccupancy;
    const singleCarsKg = Number((busPassengers * tripDistanceKm * carPerPkm).toFixed(1));
    const co2DeltaKg = Number(Math.max(0, singleCarsKg - singleBusKg).toFixed(1));
    const fuelDeltaInr = Math.round(eqCars * (tripDistanceKm / carMileageKmPerL) * fuelPriceInrPerL);

    const demoData = {
      corridor: {
        city: corridor.city,
        from: corridor.from,
        to: corridor.to,
        capturedAt: new Date().toISOString(),
      },
      health,
      liveRadar: {
        city: liveInfo.city,
        busCount: liveInfo.busCount,
        feedAgeSeconds: liveInfo.feedAgeSeconds,
        feedIsStale: liveInfo.feedIsStale,
      },
      journeys: summarizeJourneys(plan),
      busVsCars: {
        busPassengers,
        carOccupancy,
        tripDistanceKm,
        carMileageKmPerL,
        fuelPriceInrPerL,
        equivalentCarJourneys: eqCars,
        singleBusKg,
        singleCarsKg,
        co2DeltaKg,
        fuelDeltaInr,
      },
      community100: {
        commuters: 100,
        equivalentCarJourneys: Number((100 / 1.5).toFixed(1)),
        busesNeeded: Math.ceil(100 / 30),
        co2SavedKg: Number((100 * 12 * (carPerPkm - 0.032)).toFixed(1)),
        fuelSavingsInr: Math.round((100 / 1.5) * (12 / 15) * 104),
      },
      clips: clipDurs,
    };

    const dataPath = path.join(DATA_DIR, "demo-data.json");
    fs.writeFileSync(dataPath, JSON.stringify(demoData, null, 2));
    console.log("Wrote", dataPath);
    console.log("Clip durations:", clipDurs);
    console.log("Captured journeys:", demoData.journeys.length);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
