# Ananshi's Phonics

A Jolly Phonics style app for learning to read, made for Ananshi. It runs in any web browser (tablet, phone or computer) and needs no installation.

## What's inside

| Section | What she does |
|---|---|
| **Learn sounds** | All 42 letter sounds in the 7 Jolly Phonics groups (s a t i p n → qu ou oi ue er ar). Each lesson plays the pure sound, explains the action, shows picture words and lets her trace the letter. |
| **Sound hunt** | Hears a sound and taps the letter that makes it. |
| **First sound** | Hears a word (with a picture) and picks its first sound. |
| **Blend & read** | Taps each sound in a word (sound dots and dashes), then hears them blended into the word. |
| **Spell it** | Hears a word and builds it from sound tiles. |
| **Tricky words** | The 72 tricky words in 6 sets, with a "find the word" game. |
| **Read sentences** | Short decodable sentences; tap any word to hear it. |
| **Write letters** | Finger tracing for every letter and digraph, with a green start dot. |
| **More spellings** | Alternative spellings: ai/ay/a_e, ee/ea, ie/igh/y/i_e, oa/ow/o_e, ue/ew/u_e, or/al/au/aw, er/ir/ur, ou/ow, oi/oy, c/k/ck. |
| **Sticker book** | A sticker for every 10 stars. |
| **Grown-ups** | Choose which groups the games use, see progress, teaching tips, reset. |

Progress is saved in the browser on the device she uses.

## The voice

Every sound, word and phrase is pre-recorded with **Kokoro** (an open neural text-to-speech model) using its British English voice `bf_emma`, with British pronunciations from the `misaki` dictionary. Nothing depends on the device's built-in robotic voice, so it sounds the same everywhere and works offline once loaded.

Pure letter sounds matter in Jolly Phonics ("sss", not "suh" or "ess"). Speech models can't say a lone consonant, so `tools/sounds.py` synthesises each sound inside a carrier word (e.g. `s` from "sun", `n` from the end of "sun"), cuts out just that sound by analysing the audio, and holds continuous sounds (s, f, sh, th, m, n, ng, l, r, v, z) for about half a second. Stop sounds (t, p, k, b, d, g) are kept short and crisp.

## Running it

Open it from a web server (browsers block audio loading from a plain file):

```bash
python3 -m http.server 8000
```

Then visit http://localhost:8000 on the same network, or host the folder on any static host (for example GitHub Pages).

## Rebuilding the audio

```bash
pip install kokoro-onnx soundfile misaki num2words "spacy>=3.8"
curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
KOKORO_DIR=$PWD python3 tools/build_audio.py
```

Words and lessons live in `data/content.json`; spoken instructions and praise in `tools/phrases.json`. Add a word there and rerun the build to record it. To change how "Ananshi" is said, edit `NAME` in `tools/build_audio.py`.

Jolly Phonics is a trademark of Jolly Learning Ltd. This is a personal learning app that follows the same teaching order; it is not affiliated with or endorsed by Jolly Learning.
