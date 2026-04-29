# Motion Delay (PWA)

Client-side only: `getUserMedia` rolling buffer, per-cell live delay, replay trim/loop, and ffmpeg.wasm export.

## Run locally

```bash
cd web
npm install --legacy-peer-deps
npm run dev
```

Open `https://localhost:5173` (Vite) — the browser must allow camera/mic. Use `localhost` or HTTPS.

## Test & build

```bash
npm test
npm run build
npm run preview   # static preview of dist/
```

### Testing delayed / buffer behavior

1. **Unit (Vitest)**  
   - `useIntervalMergedBufferObjectUrl` is covered in `src/hooks/useIntervalMergedBufferObjectUrl.test.tsx`.  
   - It proves that **growing the chunk list on rerender does not** call `URL.createObjectURL` for every new fragment (unlike a naive `useMergedBufferObjectUrl` on every `chunks` change, which was the 0.5s loop).  
   - A short **timer advance** after that still adds only a **small** number of creates (the 2s merge interval, not O(chunks)).

2. **E2E (Playwright, real Chromium)**  
   - `npm run test:e2e` (first time: `npx playwright install chromium`).  
   - Starts the dev server on a fixed port, injects a **fake `getUserMedia`** (canvas + silent audio) and **counts** `URL.createObjectURL` calls.  
   - Fails the threshold if the app rebuilds a merged `blob:` URL on **every** ~500ms timeslice (thrash) instead of the throttled path.

3. **Manual**  
   - In DevTools, **Performance** or a temporary `URL.createObjectURL` wrapper, you should see a low call rate in live mode, not a spike every 500ms.  
   - `data-testid="live-grid-video-0"` … `live-grid-video-3` on each live cell help automation.

## Vercel

- **Root directory**: `web`
- **Build command**: `npm run build` (or `npm run build` from the repo with root `web/`)
- **Output**: `dist` (Vite’s default; `vercel.json` in this folder rewrites to SPA)

The 32MB ffmpeg `wasm` asset is **not** fully precached (PWA) so the service worker stays small; the wasm is fetched on first export and cached by the browser.

## Architecture (short)

- `useVideoBuffer` / `CHUNK_TIMESLICE_MS` + `trim-buffer-chunks.ts` — fragment GC with `URL.revokeObjectURL` for optional per-chunk URLs; **live** delayed cells use `useIntervalMergedBufferObjectUrl` (rebuild `blob:` on `LIVE_MERGED_REBUILD_MS`, not every chunk) so the video is not reset every 0.5s; **replay** uses `useMergedBufferObjectUrl` on a frozen list
- `buffer-math.ts` — time → chunk index for export; `export-clip.ts` pulls only the slice, then `ffmpeg` trims in MEMFS
- Modes: zustand `appMode` (`TopBar`); not React Router, by design ("router or main view toggle")
