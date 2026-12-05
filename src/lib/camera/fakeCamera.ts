/**
 * A synthetic 1280x720 camera stream for development without a webcam.
 * Enable with `?fakeCamera` in the URL.
 */
export function createFakeCameraStream(): MediaStream {
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext("2d")!;
  const start = performance.now();

  const draw = () => {
    const t = (performance.now() - start) / 1000;
    const g = ctx.createLinearGradient(0, 0, 1280, 720);
    g.addColorStop(0, `hsl(${(t * 20) % 360} 60% 45%)`);
    g.addColorStop(1, `hsl(${(t * 20 + 120) % 360} 60% 30%)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1280, 720);

    // A "face" that drifts so pan/zoom is easy to see.
    const x = 640 + Math.sin(t) * 200;
    ctx.fillStyle = "#f1c9a5";
    ctx.beginPath();
    ctx.arc(x, 360, 150, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#222";
    for (const dx of [-50, 50]) {
      ctx.beginPath();
      ctx.arc(x + dx, 320, 16, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(x, 380, 70, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();

    ctx.fillStyle = "#fff";
    ctx.font = "bold 40px system-ui";
    ctx.fillText(`FAKE CAMERA  ${new Date().toLocaleTimeString()}`, 40, 680);
    // L marker makes mirroring obvious.
    ctx.fillText("L", 40, 70);
  };
  const timer = setInterval(draw, 1000 / 30);
  draw();

  const stream = canvas.captureStream(30);
  const track = stream.getVideoTracks()[0];
  const stop = track.stop.bind(track);
  track.stop = () => {
    clearInterval(timer);
    stop();
  };
  return stream;
}
