/** Booth behaviour. Tweak these for your event. */
export const BOOTH_CONFIG = {
  /** Shown on the start screen. */
  eventName: "Faithful Through Every Season",
  /** Seconds counted down before each shot. */
  countdownSeconds: 3,
  /** How long each captured photo is shown before the next countdown. */
  reviewMs: 1500,
  /** Seconds of video recorded after each shot ("Keep moving!"), for the GIF and the story video. */
  clipSeconds: 2,
  clipFps: 25,
  /** Clip frames are stored at most this wide. */
  clipMaxWidth: 960,
  /** Frames per photo in the GIF, taken from the clip every `gifFrameMs`. */
  gifFrames: 6,
  gifFrameMs: 200,
  /** GIF size; height follows the template's shape (400 → 400×1200 for a 2×6 strip). */
  gifWidth: 400,
  /** How long the GIF pauses on the main photo each loop. */
  gifHoldMs: 700,
  /** The 9:16 story video: the strip on a blurred copy of its artwork, each photo playing its clip. */
  video: { width: 1080, height: 1920, seconds: 5, fps: 25, margin: 100 },
  /** Flip captured photos horizontally so they match the mirrored live preview. */
  mirrorPhotos: true,
  /** Beeps during countdown and a shutter sound on capture. */
  sound: true,
  /** Zoom range in the editor, relative to "fill the slot". */
  minZoom: 1,
  maxZoom: 3,
  defaultCopies: 1,
  maxCopies: 5,
} as const;
