"""Pre-records every sound, word and phrase used by the app with the Kokoro neural voice.

Usage:  KOKORO_DIR=/path/to/model/files python3 tools/build_audio.py [--only sounds|words|phrases|actions]
Model files (kokoro-v1.0.onnx, voices-v1.0.bin) come from
https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0
"""
import json, os, re, subprocess, sys, tempfile
import numpy as np, soundfile as sf
sys.path.insert(0, os.path.dirname(__file__))
from tts import say_ph, phon
import sounds as S

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUD = os.path.join(ROOT, 'audio'); SR = 24000
NAME = '[Ananshi](/ənˈʌnʃi/)'
OVERRIDE = {'live': 'lˈɪv', 'bow': 'bˈQ', 'yo-yo': 'jˈQjQ', 'the': 'ðə', 'I': 'ˈI', 'a': 'ɐ'}
LOW_BOOST = {'z', 'v', 'dh'}

def slug(w): return re.sub(r'[^a-z0-9]+', '-', w.lower()).strip('-')

def norm(x, target_db=-19.0):
    f = int(0.02 * SR)
    fr = [np.sqrt((x[i:i+f]**2).mean()) for i in range(0, max(1, len(x)-f), f)]
    fr = np.array([r for r in fr if r > 1e-4]) if len(fr) else np.array([1e-3])
    act = np.percentile(fr, 80) if len(fr) else 1e-3
    g = 10**(target_db/20) / (act + 1e-9)
    g = min(g, 0.93 / (np.abs(x).max() + 1e-9))
    return x * g

def write_mp3(x, path, extra=None):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    pad = np.zeros(int(0.03*SR), dtype=np.float32)
    x = np.concatenate([pad, x.astype(np.float32), pad])
    with tempfile.NamedTemporaryFile(suffix='.wav') as t:
        sf.write(t.name, x, SR)
        af = ['-af', extra] if extra else []
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', t.name, *af, '-ac', '1',
                        '-ar', '24000', '-codec:a', 'libmp3lame', '-b:a', '48k', path], check=True)

def word_ph(w):
    if w in OVERRIDE: return OVERRIDE[w]
    ph = phon(w.replace('-', ' '))
    if 'ˈ' not in ph: ph = ph.replace('ˌ', 'ˈ', 1)
    return ph

def speak(text):
    return say_ph(phon(text.replace('Ananshi', NAME)))[0]

def main(only=None):
    C = json.load(open(os.path.join(ROOT, 'data', 'content.json')))
    P = json.load(open(os.path.join(ROOT, 'tools', 'phrases.json')))
    sounds = [s for g in C['groups'] for s in g['sounds']]
    if only in (None, 'sounds'):
        for s in sounds:
            kind, ph, kw = S.RECIPES[s['id']]
            r = S.extract(kind, ph, **kw); x = r[0] if isinstance(r, tuple) else r
            target = -22.0 if s['id'] in ('h', 'f', 'th') else -19.0
            write_mp3(norm(x, target), f"{AUD}/s/{s['id']}.mp3",
                      'bass=g=7:f=260' if s['id'] in LOW_BOOST else None)
            print('sound', s['id'])
    if only in (None, 'actions'):
        for s in sounds:
            write_mp3(norm(speak(s['action'] + ', and say:')), f"{AUD}/a/{s['id']}.mp3")
            print('action', s['id'])
    if only in (None, 'phrases'):
        for k, t in P.items():
            write_mp3(norm(speak(t)), f"{AUD}/p/{k}.mp3"); print('phrase', k)
    if only in (None, 'words'):
        words = set()
        for s in sounds: words.update(w for w, _ in s['words'])
        for lst in C['blend'].values():
            words.update(''.join(t.split('=')[0] for t in w.split('.')) for w in lst)
        for grp in C['tricky']: words.update(grp)
        for a in C['alt']:
            for sp in a['spellings']: words.update(re.sub(r'[\[\]]', '', w) for w, _ in sp['words'])
        for st in C['sentences']: words.update(re.findall(r"[A-Za-z']+", st['t']))
        for w in sorted(words):
            path = f"{AUD}/w/{slug(w) if w != 'I' else 'i-word'}.mp3"
            if os.path.exists(path) and only is None: continue
            write_mp3(norm(say_ph(word_ph(w) + '.')[0]), path); print('word', w)
        for i, s in enumerate(C['sentences']):
            write_mp3(norm(speak(s['t'][0].upper() + s['t'][1:] + '.')), f"{AUD}/t/{i}.mp3"); print('sentence', i)

if __name__ == '__main__':
    main(sys.argv[2] if len(sys.argv) > 2 and sys.argv[1] == '--only' else None)
