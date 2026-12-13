# Ember: burn the chat 🔥

A cozy holiday cabin you can step into in VR, built for the **Burn The Chat** buildathon (Wildcard track).

![Ember: the cabin with answer panels risen from the fire](docs/screenshot.png)

Ask a question and you get what every chatbot gives you: a wall of text on a parchment scroll.
**Throw it into the fire.** It burns, and its embers rise and become a real interface around you:
checklists you can tick, tables, bar charts, timers you can start, and follow-up buttons that summon
new panels. Throw a panel back into the fire when you're done with it.

- **Demo video (2.5 min):** https://github.com/amit-ksh/ember-burn-the-chat/releases/download/v1.0.0/ember-demo.mp4
- **Live:** https://d1hao3b4b4p49z.cloudfront.net/ (works in a VR headset browser, on desktop and on phones)
- **OpenUI is the answer format:** the model writes OpenUI Lang, and OpenUI's streaming parser
  (`createStreamingParser`) turns it into a component tree while it streams. Our own renderer draws each node as a
  real 3D panel, so it shows inside immersive WebXR, where HTML can't be displayed. The "Show OpenUI" button shows the live program.

## Look

A flat, cartoon holiday illustration you can walk into: cel-shaded toon materials and inverted-hull ink outlines
(`src/scene/toon.tsx`), a red-brick arched fireplace, holly and bells, striped and starry stockings, two wingback chairs, a
tree in a barrel and a sleeping cat. Every texture is drawn on a canvas at load time (`src/scene/textures.ts`), so the
cabin has no image downloads.

## How it works

```
question ─┬─> /chat (Bedrock, Nova Lite) ──> plain text ──> parchment scroll (the "wall of text")
          └─> /ui   (Bedrock, Nova 2 Lite) ─> OpenUI Lang ─> streaming parser ─> 3D panels (uikit)
```

The two calls run in parallel. While you read the scroll and throw it, the interface is already streaming in
the background, so it can rise as soon as the scroll burns.

| Part | Tech |
|---|---|
| 3D / VR | React Three Fiber, `@react-three/xr` (WebXR: Quest, Vision Pro, Android), `@react-three/handle` (grab and throw) |
| 3D UI | `@react-three/uikit` (flexbox panels as meshes, MSDF fonts) |
| GenUI | `@openuidev/react-lang` / `lang-core`: library definition, prompt generation, streaming parser |
| Model | Amazon Bedrock `ConverseStream`, Amazon Nova (cheapest; set `UI_MODEL_ID` to use Claude) |
| Backend | One Node 22 Lambda (arm64) behind a streaming Function URL |
| Hosting | S3 + CloudFront |
| Sound | Synthesized live with WebAudio: fire crackle, wind, a music box, and effects. No audio files. |

The room is built from primitives and procedural canvas textures, so there are no downloaded assets.

## Components the model can use

`Scene(panels)` · `Panel(title, children)` · `Text` · `Stat` · `Checklist` · `Table` · `BarChart` · `Timer` · `Button(label, followUp)`.
They are defined in `web/src/genui/library.ts`, and `pnpm gen:prompt` writes the system prompt from them.

## Run it locally

```bash
# backend (needs AWS credentials for the actionbox-app profile with Bedrock access)
cd backend && pnpm install && pnpm dev          # http://localhost:8787

# web
cd web && pnpm install && pnpm dev              # http://localhost:5173 (proxies /api to the backend)
```

On localhost without a headset, the VR emulator (IWER) lets you test VR in a desktop browser.

## Demo video

`tools/record.mjs` drives the app in headless Chrome (GPU on), clicks through the use cases, and records the frames and the
app's own sound. `tools/make-video.py` (ffmpeg) adds captions plus title and end cards. With the dev server on :5199:

```sh
cd tools && pnpm install && node record.mjs http://localhost:5199/ && python make-video.py   # -> tools/out/ember-demo.mp4
```

## Deploy

```bash
cd backend && pnpm deploy                                              # Lambda + Function URL
cd web && VITE_API_URL=<function url> pnpm deploy:site                 # S3 + CloudFront
cd backend && pnpm gen:chips                                           # refresh cached preset answers
```

## Keeping costs low

- Amazon Nova models, with short output limits (220 tokens for chat, 1000 for UI).
- The preset questions are pre-generated (`web/public/chips.json`) and replayed as a stream, so they cost nothing.
- Prompt caching on the long OpenUI system prompt.
- Per-IP rate limit (12 calls per 10 minutes) and a daily cap (400 calls) inside the Lambda.
