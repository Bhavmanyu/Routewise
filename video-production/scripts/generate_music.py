"""
Synthesizes an original, cinematic 82-second ambient electronic soundtrack
and aligned subtle UI/transition SFX in pure Python + NumPy (zero paid assets).
Style: modern product launch film (warm, precise, minimal, hopeful).
Output: 48 kHz stereo 16-bit WAV files in video-production/public/audio/
"""

import json
import math
import os
import wave
import numpy as np

SR = 48000
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(BASE_DIR, "public", "audio")
os.makedirs(OUT_DIR, exist_ok=True)


def write_wav(path: str, audio: np.ndarray) -> None:
    """audio: float32/float64 array of shape (N, 2) in [-1, 1]."""
    clipped = np.clip(audio, -0.99, 0.99)
    pcm = (clipped * 32767.0).astype(np.int16)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())


def midi_to_hz(m: float) -> float:
    return 440.0 * (2.0 ** ((m - 69.0) / 12.0))


def one_pole_lowpass(x: np.ndarray, cutoff_hz: np.ndarray | float) -> np.ndarray:
    """Fast vectorized-ish block lowpass filter (stereo or mono)."""
    if np.isscalar(cutoff_hz):
        # FFT-based smooth lowpass for constant cutoff (super fast & clean)
        freqs = np.fft.rfftfreq(len(x), d=1.0 / SR)
        # Butterworth-like 2nd order magnitude response
        fc = float(cutoff_hz)
        h = 1.0 / (1.0 + (freqs / max(fc, 20.0)) ** 4)
        if x.ndim == 2:
            out = np.empty_like(x)
            for ch in range(x.shape[1]):
                out[:, ch] = np.fft.irfft(np.fft.rfft(x[:, ch]) * h, n=len(x))
            return out
        return np.fft.irfft(np.fft.rfft(x) * h, n=len(x))
    # Time-varying: chunked crossfaded FFT lowpass (1024-sample smooth blocks)
    n = len(x)
    block = 2048
    hop = 1024
    win = np.hanning(block)
    out = np.zeros_like(x, dtype=np.float64)
    norm = np.zeros(n, dtype=np.float64)
    freqs = np.fft.rfftfreq(block, d=1.0 / SR)
    for start in range(0, n, hop):
        end = min(start + block, n)
        seg_len = end - start
        mid = min(n - 1, start + seg_len // 2)
        fc = float(np.clip(cutoff_hz[mid], 80.0, 18000.0))
        h = 1.0 / (1.0 + (freqs / fc) ** 3)
        w = win[:seg_len]
        if x.ndim == 2:
            for ch in range(x.shape[1]):
                buf = np.zeros(block)
                buf[:seg_len] = x[start:end, ch] * w
                y = np.fft.irfft(np.fft.rfft(buf) * h, n=block)[:seg_len]
                out[start:end, ch] += y * w
        else:
            buf = np.zeros(block)
            buf[:seg_len] = x[start:end] * w
            y = np.fft.irfft(np.fft.rfft(buf) * h, n=block)[:seg_len]
            out[start:end] += y * w
        norm[start:end] += w * w
    norm = np.maximum(norm, 1e-6)
    if x.ndim == 2:
        out /= norm[:, None]
    else:
        out /= norm
    return out


def simple_reverb(x: np.ndarray, mix: float = 0.28, decay: float = 0.46) -> np.ndarray:
    """Lush Schroeder-style stereo feedback delay network approximated via impulse."""
    n = len(x)
    out = np.zeros_like(x, dtype=np.float64)
    # Multi-tap early reflections + exponential diffused tail
    rng = np.random.default_rng(42)
    ir_len = int(SR * 2.4)
    t = np.arange(ir_len) / SR
    env = np.exp(-t / max(0.18, decay * 1.45)) * (1.0 - np.exp(-t / 0.015))
    for ch in range(2):
        noise = rng.standard_normal(ir_len)
        ir = noise * env
        # Darken reverb tail warmly
        freqs = np.fft.rfftfreq(ir_len, d=1.0 / SR)
        ir = np.fft.irfft(np.fft.rfft(ir) * (1.0 / (1.0 + (freqs / 3400.0) ** 2)), n=ir_len)
        # Normalize IR energy
        ir /= (np.sqrt(np.sum(ir * ir)) + 1e-8)
        # Convolve via FFT
        fft_len = 1 << (n + ir_len - 1).bit_length()
        conv = np.fft.irfft(np.fft.rfft(x[:, ch], fft_len) * np.fft.rfft(ir, fft_len), fft_len)
        out[:, ch] = conv[:n]
    return x * (1.0 - mix) + out * mix


def add_note_pad(buf: np.ndarray, t0: float, dur: float, midi_notes: list[float], amp: float, detune_cents: float = 7.0) -> None:
    i0 = int(t0 * SR)
    i1 = min(len(buf), int((t0 + dur) * SR))
    if i0 >= i1 or i1 <= 0:
        return
    i0c = max(0, i0)
    n = i1 - i0c
    t = np.arange(n, dtype=np.float64) / SR
    # Smooth slow envelope
    att = min(0.95, dur * 0.28)
    rel = min(1.35, dur * 0.36)
    env = np.ones(n, dtype=np.float64)
    att_n = max(1, int(att * SR))
    rel_n = max(1, int(rel * SR))
    if att_n < n:
        env[:att_n] = 0.5 - 0.5 * np.cos(np.pi * np.linspace(0, 1, att_n))
    if rel_n < n:
        env[-rel_n:] *= 0.5 + 0.5 * np.cos(np.pi * np.linspace(0, 1, rel_n))

    lfo_l = 1.0 + 0.0022 * np.sin(2.0 * np.pi * 0.37 * t)
    lfo_r = 1.0 + 0.0022 * np.sin(2.0 * np.pi * 0.43 * t + 1.1)

    sig_l = np.zeros(n, dtype=np.float64)
    sig_r = np.zeros(n, dtype=np.float64)
    det_ratio = 2.0 ** (detune_cents / 1200.0)

    for idx, m in enumerate(midi_notes):
        f = midi_to_hz(m)
        # Warm soft saw-ish harmonic blend (fundamental + soft 2nd + whisper 3rd)
        p_off = idx * 0.7
        for side, ratio, lfo, target in [
            (0, 1.0 / det_ratio, lfo_l, sig_l),
            (1, det_ratio, lfo_r, sig_r),
        ]:
            ph = 2.0 * np.pi * np.cumsum(np.full(n, f * ratio) * lfo) / SR + p_off
            wave_v = (
                0.72 * np.sin(ph)
                + 0.20 * np.sin(2.0 * ph + 0.3)
                + 0.08 * np.sin(3.0 * ph + 0.9)
            )
            pan = 0.42 + 0.16 * ((idx % 3) - 1) if side == 0 else 0.42 - 0.16 * ((idx % 3) - 1)
            target += wave_v * pan

    gain = amp / max(1.0, len(midi_notes) * 0.72)
    buf[i0c:i1, 0] += sig_l * env * gain
    buf[i0c:i1, 1] += sig_r * env * gain


def add_pluck(buf: np.ndarray, t0: float, midi: float, amp: float, pan: float = 0.0, decay: float = 0.42) -> None:
    i0 = int(t0 * SR)
    dur = decay * 4.5
    i1 = min(len(buf), int((t0 + dur) * SR))
    if i0 < 0 or i0 >= i1:
        return
    n = i1 - i0
    t = np.arange(n, dtype=np.float64) / SR
    f = midi_to_hz(midi)
    env = np.exp(-t / decay) * (1.0 - np.exp(-t / 0.004))
    # Glassy marimba/rhodes pluck
    overtone_env = np.exp(-t / (decay * 0.32))
    sig = (
        0.78 * np.sin(2.0 * np.pi * f * t)
        + 0.28 * overtone_env * np.sin(2.0 * np.pi * f * 2.0 * t)
        + 0.11 * overtone_env * np.sin(2.0 * np.pi * f * 3.0 * t)
        + 0.05 * np.exp(-t / 0.04) * np.sin(2.0 * np.pi * f * 4.0 * t)
    ) * env * amp
    l_gain = math.cos((pan + 1.0) * math.pi / 4.0)
    r_gain = math.sin((pan + 1.0) * math.pi / 4.0)
    buf[i0:i1, 0] += sig * l_gain
    buf[i0:i1, 1] += sig * r_gain


def add_sub_bass(buf: np.ndarray, t0: float, dur: float, midi: float, amp: float) -> None:
    i0 = int(t0 * SR)
    i1 = min(len(buf), int((t0 + dur) * SR))
    if i0 < 0 or i0 >= i1:
        return
    n = i1 - i0
    t = np.arange(n, dtype=np.float64) / SR
    f = midi_to_hz(midi)
    att = min(0.06, dur * 0.15)
    rel = min(0.28, dur * 0.35)
    env = np.ones(n)
    an = max(1, int(att * SR))
    rn = max(1, int(rel * SR))
    env[:an] = np.linspace(0, 1, an)
    env[-rn:] *= np.linspace(1, 0, rn)
    sig = (0.85 * np.sin(2.0 * np.pi * f * t) + 0.15 * np.sin(2.0 * np.pi * 2.0 * f * t)) * env * amp
    buf[i0:i1, 0] += sig
    buf[i0:i1, 1] += sig


def add_soft_kick(buf: np.ndarray, t0: float, amp: float = 0.24) -> None:
    i0 = int(t0 * SR)
    dur = 0.26
    i1 = min(len(buf), int((t0 + dur) * SR))
    if i0 < 0 or i0 >= i1:
        return
    n = i1 - i0
    t = np.arange(n, dtype=np.float64) / SR
    # Warm muted pitch drop 108 Hz -> 46 Hz
    f = 46.0 + 62.0 * np.exp(-t / 0.032)
    ph = 2.0 * np.pi * np.cumsum(f) / SR
    env = np.exp(-t / 0.095) * (1.0 - np.exp(-t / 0.003))
    sig = np.sin(ph) * env * amp
    buf[i0:i1, 0] += sig
    buf[i0:i1, 1] += sig


def add_shaker(buf: np.ndarray, t0: float, amp: float = 0.03, rng: np.random.Generator | None = None) -> None:
    if rng is None:
        rng = np.random.default_rng(7)
    i0 = int(t0 * SR)
    dur = 0.055
    i1 = min(len(buf), int((t0 + dur) * SR))
    if i0 < 0 or i0 >= i1:
        return
    n = i1 - i0
    t = np.arange(n, dtype=np.float64) / SR
    noise = rng.standard_normal(n)
    # Highpass crisp texture
    noise = noise - one_pole_lowpass(noise, 4200.0)
    env = np.exp(-t / 0.014) * (1.0 - np.exp(-t / 0.002))
    sig = noise * env * amp
    buf[i0:i1, 0] += sig * 0.72
    buf[i0:i1, 1] += sig * 0.92


def add_whoosh(buf: np.ndarray, t_center: float, dur: float = 0.85, amp: float = 0.14, rng: np.random.Generator | None = None) -> None:
    if rng is None:
        rng = np.random.default_rng(99)
    i0 = int((t_center - dur * 0.55) * SR)
    i1 = int((t_center + dur * 0.45) * SR)
    if i0 < 0:
        i0 = 0
    if i1 > len(buf):
        i1 = len(buf)
    if i0 >= i1:
        return
    n = i1 - i0
    u = np.linspace(0.0, 1.0, n)
    noise_l = rng.standard_normal(n)
    noise_r = rng.standard_normal(n)
    stereo = np.stack([noise_l, noise_r], axis=1)
    cutoff = 240.0 + 2600.0 * (np.sin(np.pi * u) ** 1.8)
    filtered = one_pole_lowpass(stereo, cutoff)
    env = (np.sin(np.pi * u) ** 2.2) * amp
    buf[i0:i1] += filtered * env[:, None]


def add_chime(buf: np.ndarray, t0: float, midi_notes: list[float], amp: float = 0.12) -> None:
    for idx, m in enumerate(midi_notes):
        add_pluck(buf, t0 + idx * 0.065, m, amp=amp * (0.85 ** idx), pan=-0.25 + 0.5 * (idx / max(1, len(midi_notes) - 1)), decay=0.95)


def add_ui_tick(buf: np.ndarray, t0: float, freq: float = 1180.0, amp: float = 0.055) -> None:
    i0 = int(t0 * SR)
    dur = 0.06
    i1 = min(len(buf), int((t0 + dur) * SR))
    if i0 < 0 or i0 >= i1:
        return
    n = i1 - i0
    t = np.arange(n) / SR
    env = np.exp(-t / 0.011) * (1.0 - np.exp(-t / 0.0012))
    sig = (np.sin(2 * np.pi * freq * t) + 0.35 * np.sin(2 * np.pi * freq * 1.5 * t)) * env * amp
    buf[i0:i1, 0] += sig
    buf[i0:i1, 1] += sig * 0.95


def generate_all(duration_s: float = 82.0, scene_times: dict | None = None) -> None:
    n = int(duration_s * SR)
    music = np.zeros((n, 2), dtype=np.float64)
    pads = np.zeros((n, 2), dtype=np.float64)
    plucks = np.zeros((n, 2), dtype=np.float64)
    perc = np.zeros((n, 2), dtype=np.float64)
    bass = np.zeros((n, 2), dtype=np.float64)
    sfx = np.zeros((n, 2), dtype=np.float64)
    rng = np.random.default_rng(2026)

    bpm = 92.0
    beat = 60.0 / bpm  # ~0.652 s
    bar = beat * 4.0   # ~2.609 s

    # Chord progression in D minor / F major (warm, reflective -> uplifting!)
    # Each tuple: (bass_midi, pad_voicing, arp_notes)
    prog_intro = [
        (38, [50, 57, 62, 65, 69], [69, 72, 74, 76]),  # Dm9
        (34, [46, 53, 57, 62, 65], [65, 69, 72, 74]),  # Bbmaj7
    ]
    prog_problem = [
        (38, [50, 57, 60, 65, 69], [65, 69, 72, 64]),  # Dm7
        (34, [46, 53, 58, 62, 65], [62, 65, 69, 70]),  # Bbmaj7
        (31, [43, 50, 55, 58, 62], [62, 65, 67, 70]),  # Gm7
        (33, [45, 52, 57, 62, 64], [64, 67, 69, 72]),  # Asus4/7
    ]
    prog_uplift = [
        (41, [53, 57, 60, 64, 69], [69, 72, 76, 79]),  # Fmaj9
        (36, [48, 55, 60, 64, 67], [67, 72, 76, 74]),  # C6/add9
        (38, [50, 57, 62, 65, 69], [69, 74, 76, 72]),  # Dm9
        (34, [46, 53, 57, 62, 65], [65, 69, 74, 72]),  # Bbmaj7
    ]

    # Scene anchors (overridden if exact timings JSON is passed)
    s1_end = scene_times["s2"] if scene_times else 8.0
    s2_end = scene_times["s3"] if scene_times else 17.0
    s3_end = scene_times["s4"] if scene_times else 36.0
    s4_end = scene_times["s5"] if scene_times else 52.0
    s5_end = scene_times["s6"] if scene_times else 69.0

    # Schedule bars dynamically
    t = 0.0
    bar_idx = 0
    while t < duration_s - 2.0:
        if t < s1_end:
            bass_m, chord, arp = prog_intro[bar_idx % len(prog_intro)]
            pad_amp = 0.24
            add_note_pad(pads, t, bar * 1.18, chord, amp=pad_amp)
            add_sub_bass(bass, t, bar * 0.96, bass_m, amp=0.16)
            # Crystalline hook pings
            for step in [0, 3, 6]:
                note = arp[step % len(arp)] + 12
                add_pluck(plucks, t + step * (beat / 2.0), note, amp=0.055, pan=-0.35 + 0.7 * (step / 6.0), decay=0.55)
        elif t < s2_end:
            bass_m, chord, arp = prog_problem[bar_idx % len(prog_problem)]
            add_note_pad(pads, t, bar * 1.12, chord, amp=0.22)
            add_sub_bass(bass, t, bar * 0.92, bass_m, amp=0.18)
            # Heartbeat pulse
            add_soft_kick(perc, t, amp=0.15)
            add_soft_kick(perc, t + beat * 2.0, amp=0.10)
            for step in [0, 2, 4, 6]:
                note = arp[(step // 2) % len(arp)]
                add_pluck(plucks, t + step * (beat / 2.0), note, amp=0.045, pan=0.25 if step % 4 == 0 else -0.25, decay=0.35)
        elif t < s3_end:
            bass_m, chord, arp = prog_uplift[bar_idx % len(prog_uplift)]
            add_note_pad(pads, t, bar * 1.1, chord, amp=0.20)
            add_sub_bass(bass, t, bar * 0.90, bass_m, amp=0.19)
            # Forward-moving sleek launch groove
            add_soft_kick(perc, t, amp=0.21)
            add_soft_kick(perc, t + beat * 2.0, amp=0.16)
            for e in range(8):
                te = t + e * (beat / 2.0)
                if e % 2 == 1:
                    add_shaker(perc, te, amp=0.028, rng=rng)
                else:
                    add_shaker(perc, te, amp=0.012, rng=rng)
                note = arp[(e + bar_idx) % len(arp)]
                add_pluck(plucks, te, note, amp=0.048 if e % 2 == 0 else 0.030, pan=math.sin(e * 0.9) * 0.45, decay=0.28)
        elif t < s4_end:
            # Bus vs Cars WOW Moment — brighter octave lift!
            bass_m, chord, arp = prog_uplift[bar_idx % len(prog_uplift)]
            add_note_pad(pads, t, bar * 1.14, [c for c in chord] + [chord[-1] + 12], amp=0.24)
            add_sub_bass(bass, t, bar * 0.94, bass_m, amp=0.22)
            add_soft_kick(perc, t, amp=0.24)
            add_soft_kick(perc, t + beat * 2.0, amp=0.19)
            for e in range(8):
                te = t + e * (beat / 2.0)
                add_shaker(perc, te, amp=0.032 if e % 2 == 1 else 0.014, rng=rng)
                note = arp[(e + bar_idx) % len(arp)] + (12 if e in (3, 6) else 0)
                add_pluck(plucks, te, note, amp=0.056 if e % 2 == 0 else 0.038, pan=math.cos(e * 0.8) * 0.52, decay=0.33)
        elif t < s5_end:
            # Intelligence — sleek rhythmic clarity
            bass_m, chord, arp = prog_uplift[bar_idx % len(prog_uplift)]
            add_note_pad(pads, t, bar * 1.1, chord, amp=0.21)
            add_sub_bass(bass, t, bar * 0.92, bass_m, amp=0.20)
            add_soft_kick(perc, t, amp=0.21)
            add_soft_kick(perc, t + beat * 2.0, amp=0.16)
            for e in range(8):
                te = t + e * (beat / 2.0)
                if e % 2 == 1:
                    add_shaker(perc, te, amp=0.026, rng=rng)
                note = arp[(e * 2 + bar_idx) % len(arp)]
                add_pluck(plucks, te, note, amp=0.046, pan=math.sin(e * 1.1) * 0.42, decay=0.26)
        else:
            # Closing — drop beat, open euphoric resolve!
            break
        t += bar
        bar_idx += 1

    # Expansive closing chord resolving on Fmaj9
    resolve_t = max(t - 0.15, s5_end)
    resolve_dur = max(3.5, duration_s - resolve_t)
    add_note_pad(pads, resolve_t, resolve_dur, [53, 57, 60, 64, 67, 72, 76], amp=0.28, detune_cents=9.0)
    add_sub_bass(bass, resolve_t, resolve_dur * 0.88, 41, amp=0.20)
    add_chime(plucks, resolve_t + 0.25, [72, 76, 79, 84], amp=0.095)
    add_chime(plucks, min(duration_s - 4.2, resolve_t + 3.6), [76, 79, 84], amp=0.075)

    # Dynamic filter sweep on pads (opens up warmly across the film)
    t_arr = np.linspace(0.0, duration_s, n)
    pad_cutoff = np.interp(
        t_arr,
        [0.0, s1_end - 1.5, s1_end, s2_end, s3_end, s4_end, s5_end, duration_s],
        [680.0, 1450.0, 920.0, 1150.0, 1850.0, 2600.0, 2100.0, 2800.0],
    )
    pads = one_pole_lowpass(pads, pad_cutoff)
    plucks_rev = simple_reverb(plucks, mix=0.42, decay=0.58)
    pads_rev = simple_reverb(pads, mix=0.36, decay=0.65)
    bass_lp = one_pole_lowpass(bass, 280.0)

    music = pads_rev * 0.85 + plucks_rev * 0.90 + perc * 0.72 + bass_lp * 0.92

    # Gentle fade-in and fade-out
    fi = int(1.0 * SR)
    fo = int(2.8 * SR)
    music[:fi] *= np.linspace(0.0, 1.0, fi)[:, None]
    music[-fo:] *= (0.5 + 0.5 * np.cos(np.pi * np.linspace(0.0, 1.0, fo)))[:, None]

    # Normalize music bed safely around -12 dBFS peak (before ducking!)
    peak = np.max(np.abs(music)) + 1e-8
    music = music * (0.62 / peak)

    # SFX timeline (subtle, refined product-film design)
    add_chime(sfx, 4.4, [69, 76, 81], amp=0.095)              # Logo reveal shimmer in Scene 1
    add_whoosh(sfx, s1_end, dur=0.95, amp=0.12, rng=rng)     # Transition S1 -> S2
    add_whoosh(sfx, s2_end, dur=0.95, amp=0.13, rng=rng)     # Transition S2 -> S3
    add_ui_tick(sfx, s2_end + 1.4, freq=960, amp=0.045)      # Product reveal tick
    add_ui_tick(sfx, s2_end + 6.5, freq=1180, amp=0.04)      # Route selection click
    add_whoosh(sfx, s3_end, dur=1.0, amp=0.16, rng=rng)      # Transition S3 -> S4 (wow!)
    add_chime(sfx, s3_end + 2.6, [65, 72, 76, 79], amp=0.09) # Bus vs Cars bloom
    add_whoosh(sfx, s4_end, dur=0.9, amp=0.13, rng=rng)      # Transition S4 -> S5
    add_ui_tick(sfx, s4_end + 2.0, freq=1040, amp=0.042)     # Priority toggle
    add_ui_tick(sfx, s4_end + 6.0, freq=1240, amp=0.042)     # Recommendation lock
    add_whoosh(sfx, s5_end, dur=1.05, amp=0.14, rng=rng)     # Transition S5 -> S6
    add_chime(sfx, s5_end + 2.4, [72, 76, 79, 84], amp=0.10) # Final brand reveal

    sfx = simple_reverb(sfx, mix=0.28, decay=0.45)
    sfx_peak = np.max(np.abs(sfx)) + 1e-8
    if sfx_peak > 0.55:
        sfx = sfx * (0.55 / sfx_peak)

    music_path = os.path.join(OUT_DIR, "music-bed.wav")
    sfx_path = os.path.join(OUT_DIR, "sfx-track.wav")
    write_wav(music_path, music)
    write_wav(sfx_path, sfx)
    print(f"Wrote {music_path} ({duration_s:.2f}s) and {sfx_path}")


if __name__ == "__main__":
    timings_path = os.path.join(BASE_DIR, "src", "data", "timings.json")
    dur = 82.0
    scenes = None
    if os.path.exists(timings_path):
        with open(timings_path, "r", encoding="utf-8") as f:
            data = json.load(f)
        dur = float(data.get("totalDurationSec", 82.0))
        scenes = data.get("sceneStarts", None)
    generate_all(dur, scenes)
