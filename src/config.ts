/** Booth behaviour. Tweak these for your event. */
export const BOOTH_CONFIG = {
  /** Shown on the start screen. */
  eventName: "Faithful Through Every Season",
  /** Seconds counted down before each shot. */
  countdownSeconds: 3,
  /** How long each captured photo is shown before the next countdown. */
  reviewMs: 1500,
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
