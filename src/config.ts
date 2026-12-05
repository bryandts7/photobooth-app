/** Booth behaviour. Tweak these for your event. */
export const BOOTH_CONFIG = {
  /** Shown on the start screen. */
  eventName: "Faithful Through Every Season",
  /** Seconds counted down before each shot. */
  countdownSeconds: 3,
  /** How long each captured photo is shown before the next countdown. */
  reviewMs: 1500,
  /** Frames per shot for the GIF, including the main photo. */
  burstFrames: 6,
  /** Time between burst frames; also the GIF's playback speed. */
  burstIntervalMs: 200,
  /** Burst frames are stored at most this wide (they're only used for the GIF). */
  burstMaxWidth: 1280,
  /** GIF size; height follows the template's shape (400 → 400×1200 for a 2×6 strip). */
  gifWidth: 400,
  /** How long the GIF pauses on the main photo each loop. */
  gifHoldMs: 700,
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
