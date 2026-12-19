"""
Quality Control verifier for output/routewise-hackathon-demo.mp4.
Inspects stream specs, duration, loudness, and extracts 10 key PNG stills
across all 6 scenes for visual inspection.
"""

import json
import os
import re
import subprocess
import sys
import imageio_ffmpeg

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MP4_PATH = os.path.join(BASE_DIR, "output", "routewise-hackathon-demo.mp4")
QC_DIR = os.path.join(BASE_DIR, "tmp", "qc-frames")
TIMINGS_PATH = os.path.join(BASE_DIR, "src", "data", "timings.json")
os.makedirs(QC_DIR, exist_ok=True)

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()


def main():
    if not os.path.exists(MP4_PATH):
        print(f"ERROR: Missing {MP4_PATH}", file=sys.stderr)
        sys.exit(1)

    size_mb = os.path.getsize(MP4_PATH) / (1024 * 1024)
    print(f"File: {MP4_PATH}")
    print(f"Size: {size_mb:.2f} MB")

    # Probe via ffmpeg -i (stderr holds stream metadata)
    proc = subprocess.run([FFMPEG, "-i", MP4_PATH], capture_output=True, text=True)
    meta = proc.stderr
    for line in meta.splitlines():
        if any(k in line for k in ("Duration:", "Stream #")):
            print(line.strip())

    # Audio loudness check
    vol = subprocess.run(
        [FFMPEG, "-i", MP4_PATH, "-af", "volumedetect", "-f", "null", "-"],
        capture_output=True,
        text=True,
    )
    for line in vol.stderr.splitlines():
        if any(k in line for k in ("mean_volume", "max_volume")):
            print(line.strip())

    # Parse duration
    m = re.search(r"Duration:\s*(\d+):(\d+):(\d+\.\d+)", meta)
    dur = int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3)) if m else 81.5

    # Extract scene stills using timings.json if present
    if os.path.exists(TIMINGS_PATH):
        with open(TIMINGS_PATH, "r", encoding="utf-8") as f:
            t = json.load(f)
        ss = t["sceneStarts"]
        shots = [
            ("01_s1_hook_text", ss["s1"] + 2.2),
            ("02_s1_logo_reveal", ss["s1"] + 5.8),
            ("03_s2_problem", ss["s2"] + 4.8),
            ("04_s3_overview", ss["s3"] + 2.5),
            ("05_s3_planner_map", ss["s3"] + 10.5),
            ("06_s3_live_radar", ss["s3"] + t["sceneDurations"]["s3"] - 2.0),
            ("07_s4_bus_vs_cars_gfx", ss["s4"] + 4.8),
            ("08_s4_impact_page", ss["s4"] + t["sceneDurations"]["s4"] - 3.2),
            ("09_s5_matrix", ss["s5"] + 5.2),
            ("10_s5_priorities_live", ss["s5"] + t["sceneDurations"]["s5"] - 2.5),
            ("11_s6_closing", min(dur - 2.2, ss["s6"] + 5.8)),
        ]
    else:
        shots = [(f"shot_{i:02d}", dur * (i / 11.0)) for i in range(1, 11)]

    for name, sec in shots:
        sec_c = max(0.2, min(dur - 0.3, sec))
        out_png = os.path.join(QC_DIR, f"{name}.png")
        subprocess.run(
            [FFMPEG, "-y", "-ss", f"{sec_c:.2f}", "-i", MP4_PATH, "-frames:v", "1", out_png],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=True,
        )
        print(f"Extracted {out_png} @ {sec_c:.2f}s")

    print("QC extraction complete.")


if __name__ == "__main__":
    main()
