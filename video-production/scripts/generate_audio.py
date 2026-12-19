"""
Builds complete synchronized narration (via free edge-tts), music bed, SFX,
RMS-based audio ducking, master loudness normalization (-14 LUFS), and
exact frame-accurate timings + subtitle cues in src/data/timings.json.

Zero paid APIs. Graceful fallback to music + subtitles if TTS is unreachable.
"""

import asyncio
import json
import os
import subprocess
import sys
import wave
import numpy as np
import imageio_ffmpeg

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUDIO_DIR = os.path.join(BASE_DIR, "public", "audio")
SEG_DIR = os.path.join(AUDIO_DIR, "segments")
DATA_DIR = os.path.join(BASE_DIR, "src", "data")
os.makedirs(SEG_DIR, exist_ok=True)
os.makedirs(DATA_DIR, exist_ok=True)

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
SR = 48000
FPS = 30
VOICE = "en-US-AndrewNeural"  # Warm, confident, authentic founder voice (free via edge-tts)


def build_script(demo_data: dict) -> list[dict]:
    """Narration script grounded strictly in verified RouteWise product data."""
    total_sys = demo_data.get("health", {}).get("totalSystems", 73)
    live_sys = demo_data.get("health", {}).get("liveSystems", 16)
    corridor = demo_data.get("corridor", {})
    city = corridor.get("city", "Bengaluru")
    orig = corridor.get("from", "Majestic")
    dest = corridor.get("to", "Silk Board")
    bvc = demo_data.get("busVsCars", {})
    bus_pax = int(bvc.get("busPassengers", 30))
    eq_cars = float(bvc.get("equivalentCarJourneys", 20.0))
    co2_delta = float(bvc.get("co2DeltaKg", 33.0))
    dist_km = int(bvc.get("tripDistanceKm", 12))

    # Each line carefully timed for natural calm founder cadence (~2.2-2.5 words/sec)
    # Subtitle segments are concise and readable on screen.
    return [
        # SCENE 1 — HOOK (0s - 8.2s)
        {
            "id": "s1_a",
            "scene": "s1",
            "startSec": 0.9,
            "voiceText": "What if the smartest way home... wasn't driving? Meet RouteWise.",
            "subtitles": [
                {"frac": [0.0, 0.72], "text": "What if the smartest way home wasn't driving?"},
                {"frac": [0.72, 1.0], "text": "Meet RouteWise."},
            ],
        },
        # SCENE 2 — PROBLEM (8.2s - 17.5s)
        {
            "id": "s2_a",
            "scene": "s2",
            "startSec": 8.9,
            "voiceText": "Every day, commuters pick routes chasing speed alone, without comparing the full financial cost or carbon footprint of driving solo.",
            "subtitles": [
                {"frac": [0.0, 0.48], "text": "Every day, commuters pick routes chasing speed alone,"},
                {"frac": [0.48, 1.0], "text": "without comparing the full financial cost or carbon footprint of driving solo."},
            ],
        },
        # SCENE 3 — PRODUCT (17.5s - 37.5s)
        {
            "id": "s3_a",
            "scene": "s3",
            "startSec": 18.2,
            "voiceText": f"RouteWise brings public transit, active travel, and private vehicles into one view, across {total_sys} Indian networks, with {live_sys} live GPS feeds.",
            "subtitles": [
                {"frac": [0.0, 0.50], "text": "RouteWise brings public transit, active travel, and private vehicles into one view,"},
                {"frac": [0.50, 1.0], "text": f"across {total_sys} Indian networks, with {live_sys} live GPS feeds."},
            ],
        },
        {
            "id": "s3_b",
            "scene": "s3",
            "startSec": 27.6,
            "voiceText": f"Plan a real trip in {city}, from {orig} to {dest}. Compare bus, rail, and driving routes right on the interactive map, with clear step-by-step legs.",
            "subtitles": [
                {"frac": [0.0, 0.48], "text": f"Plan a real trip in {city}, from {orig} to {dest}."},
                {"frac": [0.48, 1.0], "text": "Compare bus, rail, and driving routes on the interactive map with step-by-step legs."},
            ],
        },
        # SCENE 4 — BUS VS CARS WOW MOMENT (37.5s - 53.5s)
        {
            "id": "s4_a",
            "scene": "s4",
            "startSec": 38.2,
            "voiceText": f"Now see why shared transit scales. One city bus carrying {bus_pax} riders equals about {eq_cars:.0f} typical car trips.",
            "subtitles": [
                {"frac": [0.0, 0.44], "text": "Now see why shared transit scales."},
                {"frac": [0.44, 1.0], "text": f"One city bus carrying {bus_pax} riders equals about {eq_cars:.0f} typical car trips."},
            ],
        },
        {
            "id": "s4_b",
            "scene": "s4",
            "startSec": 46.2,
            "voiceText": f"Over {dist_km} kilometers, our illustrative well-to-wheel model estimates around {co2_delta:.0f} kilograms less CO2 equivalent, with every assumption shown plainly.",
            "subtitles": [
                {"frac": [0.0, 0.56], "text": f"Over {dist_km} km, our illustrative WTW model estimates ~{co2_delta:.0f} kg less CO₂e,"},
                {"frac": [0.56, 1.0], "text": "with every assumption shown plainly."},
            ],
        },
        # SCENE 5 — INTELLIGENCE (53.5s - 69.5s)
        {
            "id": "s5_a",
            "scene": "s5",
            "startSec": 54.2,
            "voiceText": "Time, fares, emissions, transfers, and walking distance sit side by side. When a fare isn't in the feed, RouteWise says unavailable, never zero.",
            "subtitles": [
                {"frac": [0.0, 0.48], "text": "Time, fares, emissions, transfers, and walking distance sit side by side."},
                {"frac": [0.48, 1.0], "text": "When a fare isn't in the feed, RouteWise says unavailable — never zero."},
            ],
        },
        {
            "id": "s5_b",
            "scene": "s5",
            "startSec": 62.6,
            "voiceText": "Switch between Balanced, Fastest, Cheapest, or Greenest, and our deterministic engine recommends the best fit for your priorities.",
            "subtitles": [
                {"frac": [0.0, 0.52], "text": "Switch between Balanced, Fastest, Cheapest, or Greenest,"},
                {"frac": [0.52, 1.0], "text": "and our deterministic engine recommends the best fit for your priorities."},
            ],
        },
        # SCENE 6 — CLOSING (69.5s - 81.5s)
        {
            "id": "s6_a",
            "scene": "s6",
            "startSec": 71.2,
            "voiceText": "Every journey has a better way. RouteWise. Intelligence for a greener way to move.",
            "subtitles": [
                {"frac": [0.0, 0.42], "text": "Every journey has a better way."},
                {"frac": [0.42, 1.0], "text": "RouteWise — Intelligence for a greener way to move."},
            ],
        },
    ]


async def synth_segment(text: str, mp3_path: str, rate: str = "-3%") -> bool:
    import edge_tts
    try:
        comm = edge_tts.Communicate(text=text, voice=VOICE, rate=rate, volume="+0%")
        await comm.save(mp3_path)
        return os.path.exists(mp3_path) and os.path.getsize(mp3_path) > 500
    except Exception as e:
        print(f"TTS failed for segment: {e}", file=sys.stderr)
        return False


def mp3_to_wav_stereo_48k(mp3_path: str, wav_path: str) -> None:
    cmd = [
        FFMPEG, "-y", "-i", mp3_path,
        "-ac", "2", "-ar", str(SR), "-sample_fmt", "s16",
        "-af", "highpass=f=75,acompressor=threshold=-20dB:ratio=2.4:attack=10:release=120",
        wav_path,
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def read_wav_float(path: str) -> np.ndarray:
    with wave.open(path, "rb") as wf:
        ch = wf.getnchannels()
        frames = wf.getnframes()
        raw = wf.readframes(frames)
    arr = np.frombuffer(raw, dtype=np.int16).astype(np.float64) / 32768.0
    if ch == 1:
        arr = np.stack([arr, arr], axis=1)
    else:
        arr = arr.reshape(-1, ch)[:, :2]
    return arr


def write_wav_float(path: str, audio: np.ndarray) -> None:
    clipped = np.clip(audio, -0.99, 0.99)
    pcm = (clipped * 32767.0).astype(np.int16)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())


async def main():
    demo_path = os.path.join(DATA_DIR, "demo-data.json")
    if os.path.exists(demo_path):
        with open(demo_path, "r", encoding="utf-8") as f:
            demo_data = json.load(f)
    else:
        demo_data = {}

    segments = build_script(demo_data)
    scene_starts = {
        "s1": 0.0,
        "s2": 8.2,
        "s3": 17.5,
        "s4": 37.5,
        "s5": 53.5,
        "s6": 69.5,
    }
    total_dur = 81.5

    # Generate TTS for each segment
    voice_ok = True
    seg_arrays = []
    for seg in segments:
        mp3_p = os.path.join(SEG_DIR, f"{seg['id']}.mp3")
        wav_p = os.path.join(SEG_DIR, f"{seg['id']}.wav")
        ok = await synth_segment(seg["voiceText"], mp3_p, rate="-4%")
        if not ok:
            voice_ok = False
            break
        mp3_to_wav_stereo_48k(mp3_p, wav_p)
        arr = read_wav_float(wav_p)
        # Trim leading/trailing near-silence (> -45dB)
        mono = np.max(np.abs(arr), axis=1)
        idx = np.where(mono > 0.008)[0]
        if len(idx) > 100:
            i0 = max(0, idx[0] - int(0.03 * SR))
            i1 = min(len(arr), idx[-1] + int(0.08 * SR))
            arr = arr[i0:i1]
        seg_dur = len(arr) / SR
        print(f"Segment {seg['id']}: start={seg['startSec']:.2f}s dur={seg_dur:.2f}s end={seg['startSec']+seg_dur:.2f}s")
        seg_arrays.append((seg, arr, seg_dur))

    # Resolve any overlap cleanly by nudging subsequent starts slightly if needed
    subtitles = []
    if voice_ok and seg_arrays:
        placed = []
        cursor_end = 0.0
        for seg, arr, seg_dur in seg_arrays:
            t_start = max(seg["startSec"], cursor_end + 0.42)
            # Check gentle hard ceiling for closing scene so total stays <= 84s
            placed.append((seg, arr, t_start, seg_dur))
            cursor_end = t_start + seg_dur
            for sub in seg["subtitles"]:
                f0, f1 = sub["frac"]
                subtitles.append({
                    "id": f"{seg['id']}_{int(f0*100)}",
                    "startSec": round(t_start + f0 * seg_dur, 2),
                    "endSec": round(t_start + f1 * seg_dur, 2),
                    "text": sub["text"],
                })
        total_dur = max(81.5, min(84.5, round(cursor_end + 3.2, 1)))
        # Ensure scene boundaries encompass their narration segments cleanly
        for seg, _, t_start, seg_dur in placed:
            if seg["id"] == "s2_a":
                scene_starts["s2"] = round(max(7.6, t_start - 0.65), 2)
            elif seg["id"] == "s3_a":
                scene_starts["s3"] = round(max(scene_starts["s2"] + 7.8, t_start - 0.65), 2)
            elif seg["id"] == "s4_a":
                scene_starts["s4"] = round(max(scene_starts["s3"] + 16.5, t_start - 0.65), 2)
            elif seg["id"] == "s5_a":
                scene_starts["s5"] = round(max(scene_starts["s4"] + 13.5, t_start - 0.65), 2)
            elif seg["id"] == "s6_a":
                scene_starts["s6"] = round(max(scene_starts["s5"] + 13.5, t_start - 1.15), 2)

        # Build full narration stem
        n_total = int(total_dur * SR)
        voice_stem = np.zeros((n_total, 2), dtype=np.float64)
        for seg, arr, t_start, seg_dur in placed:
            i0 = int(t_start * SR)
            i1 = min(n_total, i0 + len(arr))
            if i0 < n_total:
                voice_stem[i0:i1] += arr[: i1 - i0]

        # Normalize narration comfortably (peak ~0.82)
        v_peak = np.max(np.abs(voice_stem)) + 1e-8
        voice_stem = voice_stem * (0.82 / v_peak)
        voice_wav = os.path.join(AUDIO_DIR, "voice-stem.wav")
        write_wav_float(voice_wav, voice_stem)
    else:
        print("WARN: TTS unavailable — producing music + timed subtitles fallback.", file=sys.stderr)
        n_total = int(total_dur * SR)
        voice_stem = np.zeros((n_total, 2), dtype=np.float64)
        for seg in segments:
            est_dur = min(7.2, max(3.6, len(seg["voiceText"].split()) / 2.35))
            for sub in seg["subtitles"]:
                f0, f1 = sub["frac"]
                subtitles.append({
                    "id": f"{seg['id']}_{int(f0*100)}",
                    "startSec": round(seg["startSec"] + f0 * est_dur, 2),
                    "endSec": round(seg["startSec"] + f1 * est_dur, 2),
                    "text": sub["text"],
                })

    # Save exact timings BEFORE generating music so music aligns to exact scene transitions!
    timings = {
        "totalDurationSec": round(total_dur, 2),
        "totalFrames": int(round(total_dur * FPS)),
        "fps": FPS,
        "sceneStarts": scene_starts,
        "sceneDurations": {
            "s1": round(scene_starts["s2"] - scene_starts["s1"], 2),
            "s2": round(scene_starts["s3"] - scene_starts["s2"], 2),
            "s3": round(scene_starts["s4"] - scene_starts["s3"], 2),
            "s4": round(scene_starts["s5"] - scene_starts["s4"], 2),
            "s5": round(scene_starts["s6"] - scene_starts["s5"], 2),
            "s6": round(total_dur - scene_starts["s6"], 2),
        },
        "subtitles": subtitles,
        "voiceReady": voice_ok,
    }
    timings_path = os.path.join(DATA_DIR, "timings.json")
    with open(timings_path, "w", encoding="utf-8") as f:
        json.dump(timings, f, indent=2)
    print("Wrote", timings_path)
    print("Scene starts:", scene_starts, "| Total:", total_dur, "s")

    # Generate original music bed & SFX using exact sceneStarts!
    from generate_music import generate_all
    generate_all(total_dur, scene_starts)

    music = read_wav_float(os.path.join(AUDIO_DIR, "music-bed.wav"))[:n_total]
    sfx = read_wav_float(os.path.join(AUDIO_DIR, "sfx-track.wav"))[:n_total]
    if len(music) < n_total:
        music = np.pad(music, ((0, n_total - len(music)), (0, 0)))
    if len(sfx) < n_total:
        sfx = np.pad(sfx, ((0, n_total - len(sfx)), (0, 0)))

    # Smooth RMS-based sidechain audio ducking for music bed under narration!
    if voice_ok:
        mono_v = np.mean(np.abs(voice_stem), axis=1)
        # Compute smoothed envelope via moving average window (~160 ms attack/release feel)
        win_n = int(0.28 * SR)
        kernel = np.hanning(win_n)
        kernel /= kernel.sum()
        # Downsample for fast convolution then interpolate
        ds = 200
        env_ds = np.convolve(mono_v[::ds], np.hanning(max(5, win_n // ds)) / np.hanning(max(5, win_n // ds)).sum(), mode="same")
        env = np.interp(np.arange(n_total), np.arange(len(env_ds)) * ds, env_ds)
        # Normalize activity 0..1
        activity = np.clip((env - 0.015) / 0.09, 0.0, 1.0)
        # Duck music from 0.42 down to 0.145 (~-9.2 dB duck) whenever founder speaks!
        music_gain = 0.40 - activity * 0.255
        mix = voice_stem * 1.02 + music * music_gain[:, None] + sfx * 0.48
    else:
        mix = music * 0.68 + sfx * 0.55

    raw_mix_path = os.path.join(AUDIO_DIR, "master-mix-raw.wav")
    final_mix_path = os.path.join(AUDIO_DIR, "master-mix.wav")
    write_wav_float(raw_mix_path, mix)

    # Broadcast loudness normalization (-14 LUFS, -1.5 dBTP) via FFmpeg
    cmd = [
        FFMPEG, "-y", "-i", raw_mix_path,
        "-af", "loudnorm=I=-14:TP=-1.5:LRA=11",
        "-ar", str(SR), "-ac", "2", "-sample_fmt", "s16",
        final_mix_path,
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(f"Mastered {final_mix_path} (voiceReady={voice_ok}, total={total_dur:.2f}s)")


if __name__ == "__main__":
    asyncio.run(main())
