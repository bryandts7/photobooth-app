# Unshakable Army Photobooth

A browser photo booth for the MacBook's built-in camera. It captures 3 photos, composes them into a 2×6″ strip, lets you adjust each photo, and prints up to 5 copies.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000 in **Google Chrome** and allow camera access.

For development without a camera, open http://localhost:3000/?fakeCamera for an animated test feed.

## Session flow

1. **Start**: press the button, Space, or Enter (a USB button or presenter clicker works).
2. **Capture**: 3 shots with a 3-second countdown each. After each shot the booth records 2 seconds of video ("Keep moving!") for the GIF and the story video. The dashed guide shows the part of the frame that fills the photo slot.
3. **Choose a template**: every template is previewed with the guest's own photos. Pick one; photos and adjustments carry over when switching.
4. **Adjust**: click a photo in the strip to select it, then:
   - drag to move it
   - pinch, use the slider, or press `+`/`-` to zoom
   - use the arrow keys to nudge (Shift for bigger steps)
   - use **Reset** or **Retake** to redo a single photo
5. **Finish & print**: choose 1–5 copies and a paper layout, then press **Finish & print**. This saves the session (see below) and locks it: photos can no longer be moved, zoomed or retaken, but more copies can be printed. **Download PNG** saves the strip and **Download GIF** an animated version (400×1200). After finishing, the booth makes a 5-second 9:16 story video (1080×1920 MP4: the strip on a blurred copy of its artwork, each photo playing its clip) in the background; **Download video** appears when it's ready. **New session** resets for the next guest.

## Saved sessions

Each finished session is numbered per booth (`A-001`, `A-002`…) and saved with 6 files: `photo-1.jpg`–`photo-3.jpg` (originals), `strip.png` (the printed strip), `strip.gif` and `video.mp4` (the story video, added a few seconds after printing; the session uploads once it's ready). Making the video needs Chrome's H.264 encoder (WebCodecs); where that's missing the session is saved without it.

- **In the browser:** every session is kept in Chrome's storage on that laptop. This is the upload queue for Google Drive (coming next) and survives reloads and restarts.
- **Backup folder:** on the **Booth settings** page (`/admin`, link at the bottom left of the start screen), choose a folder on the laptop. Each session is copied to `<folder>/<event>/<session>/`. After Chrome restarts it may ask to allow access again: press **Allow access** there, then **Back up missing** for anything saved meanwhile.
- **Booth name:** set a different name on each laptop (A, B…) so session names never clash.

## Printing

Copies are printed as separate pages, so the count set in the booth is what gets printed. Leave the print dialog's own copies field at 1.

| Paper option | Use for |
| --- | --- |
| 2×6 in strip | One 2×6 page per strip: printers loaded with 2×6 strip paper, or 4×6 paper where the printer places it on the left. |
| 4×6 in sheet, strip on the left | 4×6 photo paper, one copy per sheet on the left half; cut along the strip's edge. |
| 4×6 in sheet, 2 strips | 4×6 photo paper, each copy one sheet with the strip twice side by side, cut down the middle; also DNP-style printers with a 2″ cut. 3 copies = 3 sheets = 6 strips. |

The booth remembers the last paper option on each laptop.

In the Chrome print dialog, pick the paper size that matches, set **Margins: None**, and turn off **Headers and footers**.

**Borderless inkjets (e.g. HP Smart Tank):** borderless printing enlarges the page slightly and often shifts it, so a few millimetres are cut off the edges. In **Booth settings → Printer (borderless)**, pick the page size you print with (2×6 page, also when the printer places it on 4×6 paper, or 4×6 page), print the calibration page at that size, read how many mm were cut on each edge, and save the four numbers. Prints of that size on that laptop are then shrunk and moved to make up for it, with the leftover edge filled in the strip's border colour. Print with **Margins: None**: each page scales to fit the area the print dialog leaves, keeping its shape, so custom margins only make the strip smaller (they no longer push part of it onto a second page). On Windows, set the paper size and borderless printing as defaults under the printer's **Printing preferences**, so Chrome's dialog uses them.

**Unattended booth:** launch Chrome with `--kiosk-printing` to skip the dialog and print straight to the default printer:

```bash
open -a "Google Chrome" --args --kiosk-printing --kiosk http://localhost:3000
```

## Configuration

Countdown length, review time, clip length and frame rate, GIF frames and size, story video size and length, mirroring, zoom range, and the copy limit are set in [`src/config.ts`](src/config.ts).

## Templates

Guests choose a template in the editor after taking their photos. Each one is a picture with three placeholder boxes that the photos are drawn into:

| Template | Code | Artwork |
| --- | --- | --- |
| Faithful Through Every Season (default) | `src/templates/faithful-2026.ts` | `public/templates/faithful-through-every-season.webp` |
| Forever in His Light | `src/templates/forever-in-his-light.ts` | `public/templates/forever-in-his-light.webp` |

To change an artwork, replace its file with a new export of the same layout. If the boxes move, update the `slots` coordinates (pixels on a 600×1800 strip) in its code file; the `qr` spot sets where the QR code prints.

### Adding another template

1. Export the artwork at 2×6″ (600×1800 px or larger, same 1:3 shape) with blank boxes where the photos go, and put it in `public/templates/`.
2. Copy `faithful-2026.ts`, give it a unique `id` and `name`, point `backgroundImage` at the new file, and set the three `slots` to the boxes' positions on a 600×1800 strip (add 1–2 px on each side so no box edge shows).
3. Register it in `TEMPLATES` in [`src/templates/index.ts`](src/templates/index.ts).

With more than one template registered, guests choose between them in the editor after taking their photos. Templates can also be drawn in code with `drawBackground`/`drawOverlay`; `christmas-2026.ts` and `winter-night.ts` are examples (no longer registered).

## Project layout

```
src/
  app/                    Next.js layout, page, global styles
  components/booth/       Booth (state machine), CaptureStage, EditStage
  lib/camera/             useCamera hook, fake camera for dev
  lib/strip/              fit math (zoom/pan clamping) and the canvas renderer
  lib/print/              print document builder
  lib/capture/            short video clips recorded after each shot
  lib/gif/                strip GIF: frame rendering + encoder (Web Worker)
  lib/video/              9:16 story video (canvas frames → H.264 MP4 via Mediabunny)
  lib/session/            finishing a session: render files, number, save, back up
  lib/storage/            browser database (sessions, settings) and backup folder
  components/admin/       Booth settings page (/admin)
  templates/              strip templates and drawing helpers
  config.ts               booth settings
```
