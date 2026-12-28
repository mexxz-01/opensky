// Corner shapes follow the system, as in Opensky's other windows.
if (!/Mac/.test(navigator.platform))
  document.documentElement.classList.add("win");
if (navigator.platform.startsWith("Win"))
  document.documentElement.classList.add("windows");
// The full-screen window can be a fraction of a DIP wider than the monitor.
// Position its marks from the native pixel offset when supplied.
function overlayPoint({ x, y }, pixel) {
  if (pixel)
    return { x: pixel.x / devicePixelRatio, y: pixel.y / devicePixelRatio };
  return { x: (x * innerWidth) / 1000, y: (y * innerHeight) / 1000 };
}
const place = (el, left, top, width, height) =>
  Object.assign(el.style, {
    left: left + "px",
    top: top + "px",
    width: width + "px",
    height: height + "px",
  });
function add(action) {
  const el = document.createElement("div");
  el.className = "mark " + action;
  document.body.append(el);
  return el;
}
// A box stands a little outside its target, but never off the screen.
function drawBox(el, x, y, w, h) {
  const edge = 4;
  const left = Math.max(edge, x - 10);
  const top = Math.max(edge, y - 10);
  const right = Math.min(innerWidth - edge, x + w + 10);
  const bottom = Math.min(innerHeight - edge, y + h + 10);
  place(el, left, top, Math.max(0, right - left), Math.max(0, bottom - top));
}
function drawLine(el, x, y, w, h) {
  place(el, x, y, w, h);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", "100%");
  svg.setAttribute("height", "100%");
  svg.innerHTML = '<line x2="100%" y2="100%"/>';
  el.append(svg);
}
// Opensky's own pointers, one per command. Each is keyed by id so several
// commands can show their pointer at the same time. The peak carries two eyes;
// moving slowly (or across a visible distance) leaves a long, fading tail.
const peaks = new Map(); // id -> { el, trail: [], x, y }
const reducedMotion = () =>
  globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
const eyeSizes = {
  small: { eye: 4.5, pupil: 1.9 },
  medium: { eye: 6, pupil: 2.6 },
  large: { eye: 8.2, pupil: 3.5 },
};
const tailConfigs = {
  off: null,
  short: { cap: 16, maxDots: 10, fadeMs: 700, spacing: 14, maxSize: 6 },
  long: { cap: 40, maxDots: 28, fadeMs: 1400, spacing: 9, maxSize: 8 },
  extra: { cap: 70, maxDots: 48, fadeMs: 2200, spacing: 6, maxSize: 10 },
};
function addTailDot(peak, x, y, size, delayMs, tailCfg) {
  const seg = document.createElement("div");
  seg.className = "pointer-tail";
  Object.assign(seg.style, {
    left: x - size / 2 + "px",
    top: y - size / 2 + "px",
    width: size + "px",
    height: size + "px",
    transitionDuration: tailCfg.fadeMs + "ms",
  });
  document.body.append(seg);
  peak.trail.push(seg);
  while (peak.trail.length > tailCfg.cap) peak.trail.shift().remove();
  if (typeof setTimeout === "function") {
    setTimeout(() => {
      seg.style.opacity = "0";
      seg.style.transform = "scale(0.35)";
    }, delayMs);
    setTimeout(
      () => {
        seg.remove();
        const idx = peak.trail.indexOf(seg);
        if (idx !== -1) peak.trail.splice(idx, 1);
      },
      delayMs + tailCfg.fadeMs + 60,
    );
  }
}
function applyEyeSize(peak, sizeKey) {
  const { eye, pupil } = eyeSizes[sizeKey] || eyeSizes.medium;
  peak.el
    .querySelectorAll?.(".pointer-eye")
    ?.forEach((c) => c.setAttribute("r", String(eye)));
  peak.el
    .querySelectorAll?.(".pointer-pupil")
    ?.forEach((c) => c.setAttribute("r", String(pupil)));
}
function movePointer(step, pixel, id) {
  const { x, y } = overlayPoint(step, pixel);
  const at = `translate(${x}px, ${y}px)`;
  let peak = peaks.get(id);
  if (!peak) {
    peak = {
      el: document.createElement("div"),
      trail: [],
      x: x + 40,
      y: y + 60,
    };
    peak.el.innerHTML =
      '<svg viewBox="12 20 102 80" overflow="visible">' +
      '<path d="M18 87 65 29q4-5 7 1l37 57-38-24z"/>' +
      '<circle class="pointer-eye" cx="56" cy="54" r="6"/>' +
      '<circle class="pointer-eye" cx="72" cy="54" r="6"/>' +
      '<circle class="pointer-pupil" cx="57" cy="52" r="2.6"/>' +
      '<circle class="pointer-pupil" cx="73" cy="52" r="2.6"/>' +
      "</svg>";
    peak.el.className = "pointer";
    document.body.append(peak.el);
    // The first time, it comes up from a little below.
    peak.el.style.transform = at + " translate(40px, 60px)";
    void peak.el.offsetWidth;
    peaks.set(id, peak);
  }
  applyEyeSize(peak, step.pointerEyeSize);
  const glideKey = step.pointerGlideSpeed || (step.slow ? "slow" : "fast");
  const tailKey = step.pointerTailLength || "long";
  const px = peak.x;
  const py = peak.y;
  peak.x = x;
  peak.y = y;
  peak.el.className = "pointer glide-" + glideKey + (step.slow ? " slow" : "");
  peak.el.style.transform = at;
  // Interpolate a fading tail along the path while gliding.
  const tailCfg = tailConfigs[tailKey];
  if (tailCfg && !reducedMotion()) {
    const dist = Math.hypot(x - px, y - py);
    if (step.slow || dist >= 16) {
      const count = Math.min(
        tailCfg.maxDots,
        Math.max(4, Math.floor(dist / tailCfg.spacing)),
      );
      for (let i = 1; i <= count; i++) {
        const t = i / count;
        const size = 2.5 + (tailCfg.maxSize - 2.5) * t;
        const delayMs = step.slow ? Math.round((1 - t) * 180) : 0;
        addTailDot(
          peak,
          px + (x - px) * t,
          py + (y - py) * t,
          size,
          delayMs,
          tailCfg,
        );
      }
    }
  }
}
function tapPointer(id) {
  const peak = peaks.get(id);
  if (!peak) return;
  peak.el.classList.remove("tap");
  void peak.el.offsetWidth;
  peak.el.classList.add("tap");
}
function clearPointer(id) {
  const peak = peaks.get(id);
  if (!peak) return;
  peak.trail.forEach((seg) => seg.remove());
  peak.el.remove();
  peaks.delete(id);
}
function clearPointers() {
  for (const id of [...peaks.keys()]) clearPointer(id);
}
sky.on("clear", () => {
  document.body.replaceChildren();
  clearPointers();
});
sky.on("mark", (s, pixel) => {
  if (s.action === "pointer") return movePointer(s, pixel, s.id);
  if (s.action === "tap") return tapPointer(s.id);
  if (s.action === "clear-pointer") return clearPointer(s.id);
  if (s.action === "numbers") {
    document.body.replaceChildren();
    for (const [i, { x, y }] of s.points.entries()) {
      const badge = add("number");
      badge.style.left = x + "px";
      badge.style.top = y + "px";
      badge.textContent = String(i + 1);
    }
    return;
  }
  const el = add(s.action);
  const { x, y } = overlayPoint(s, pixel);
  if (s.action === "label") {
    place(el, x, y, 0, 0);
    return placeLabel(el, s, x, y);
  }
  const w = ((s.w || 0) * innerWidth) / 1000;
  const h = ((s.h || 0) * innerHeight) / 1000;
  if (s.action === "line") drawLine(el, x, y, w, h);
  else drawBox(el, x, y, w, h);
  if (s.text) placeCaption(el, s.text);
});
