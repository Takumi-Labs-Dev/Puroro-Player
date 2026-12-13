"""Synthesises the cozy UI sounds. Run from the repo root: python tools/make_sfx.py
Needs numpy (pip install numpy)."""
import wave
from pathlib import Path
import numpy as np

OUT = Path(__file__).resolve().parent.parent / "renderer" / "assets" / "sounds"
OUT.mkdir(parents=True, exist_ok=True)
RATE = 32000
rng = np.random.default_rng(7)

def t(sec):
    return np.arange(int(RATE * sec)) / RATE

def pluck(freq, sec, decay=14.0, bend=0.0):
    """Soft marimba-like tone."""
    x = t(sec)
    f = freq * (1 + bend * x / sec)
    ph = 2 * np.pi * np.cumsum(f) / RATE
    body = np.sin(ph) + 0.25 * np.sin(2 * ph) * np.exp(-x * 30) + 0.08 * np.sin(3 * ph) * np.exp(-x * 50)
    attack = np.minimum(1, x / 0.006)
    release = np.minimum(1, (sec - x) / 0.02)
    return body * attack * release * np.exp(-x * decay)

def seq(notes, gap):
    total = max(int(RATE * gap * i) + len(n) for i, n in enumerate(notes))
    out = np.zeros(total)
    for i, n in enumerate(notes):
        s = int(RATE * gap * i)
        out[s:s + len(n)] += n
    return out

def soften(sig, k=6):
    return np.convolve(sig, np.ones(k) / k, mode="same")

def save(name, sig, peak):
    sig = sig / np.max(np.abs(sig)) * peak
    with wave.open(str(OUT / f"{name}.wav"), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes((sig * 32767).astype("<i2").tobytes())

C5, D5, E5, G5, A5, C6, D6, E6 = 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.7, 1318.5

knock = soften(rng.standard_normal(int(RATE * 0.04)), 14) * np.exp(-t(0.04) * 160)
tap = pluck(392, 0.09, 45)
tap[:len(knock)] += knock * 1.4
save("tap", tap, 0.45)
save("hover", pluck(C6, 0.04, 90), 0.12)
save("play", seq([pluck(G5, 0.2), pluck(C6, 0.3)], 0.07), 0.4)
save("pause", seq([pluck(C6, 0.2), pluck(G5, 0.3)], 0.07), 0.4)
save("skip", pluck(E5, 0.14, 22, bend=0.5), 0.4)
save("on", seq([pluck(E5, 0.12, 24), pluck(A5, 0.2, 18)], 0.05), 0.38)
save("off", seq([pluck(A5, 0.12, 24), pluck(E5, 0.2, 18)], 0.05), 0.38)
save("select", pluck(A5, 0.1, 35, bend=0.25), 0.3)
save("add", seq([pluck(C5, 0.2), pluck(E5, 0.2), pluck(G5, 0.2), pluck(C6, 0.4, 9)], 0.055), 0.4)
poof = soften(rng.standard_normal(int(RATE * 0.22)), 24) * np.sin(np.pi * t(0.22) / 0.22) ** 2
drop = pluck(330, 0.22, 16, bend=-0.5)
save("remove", poof * 2.5 + drop * 0.7, 0.4)
save("open", seq([pluck(D5, 0.14, 20), pluck(A5, 0.2, 16)], 0.045), 0.32)

# start-up: a little purr ("puroro") under a three-note chime
x = t(0.9)
purr = soften(np.sin(2 * np.pi * 95 * x) + 0.5 * rng.standard_normal(len(x)), 40)
purr *= (0.5 + 0.5 * np.sin(2 * np.pi * 24 * x)) ** 2 * np.sin(np.pi * x / 0.9)
chime = seq([pluck(E5, 0.3, 9), pluck(A5, 0.3, 9), pluck(E6, 0.55, 7)], 0.12)
hello = purr * 0.9
hello[:len(chime)] += chime * 0.6
save("hello", hello, 0.45)
print("sounds written to", OUT)
