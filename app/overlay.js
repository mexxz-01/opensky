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
const peaks = new Map(); // id -> { el, trail: [], x, y, raf: number }
// Total tail dots across every pointer. A global budget keeps many
// simultaneous pointers from flooding the DOM.
let tailCount = 0;
const tailBudget = 400;
const reducedMotion = () =>
  globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
// Set a CSS custom property, falling back to a plain style assignment so tests
// and stubs without a real CSSStyleDeclaration still work.
const setStyleProp = (el, name, value) => {
  try {
    el.style.setProperty(name, value);
  } catch {
    el.style[name] = value;
  }
};
const eyeSizes = {
  small: { eye: 4.5, pupil: 1.9 },
  medium: { eye: 6, pupil: 2.6 },
  large: { eye: 8.2, pupil: 3.5 },
};
const tailConfigs = {
  off: null,
  short: { cap: 24, maxDots: 14, fadeMs: 900, spacing: 12, maxSize: 7 },
  long: { cap: 56, maxDots: 36, fadeMs: 1800, spacing: 7, maxSize: 9 },
  extra: { cap: 96, maxDots: 64, fadeMs: 2600, spacing: 5, maxSize: 11 },
};
// Pointer profiles bundle eye size, tail length and glide speed into one pick.
// main.js resolves the active profile into the step before it reaches here.
const pointerProfiles = {
  presenter: { eyeSize: "large", tailLength: "extra", glideSpeed: "glacial" },
  precision: { eyeSize: "small", tailLength: "short", glideSpeed: "fast" },
  gaming: { eyeSize: "medium", tailLength: "long", glideSpeed: "medium" },
  minimal: { eyeSize: "small", tailLength: "off", glideSpeed: "fast" },
};
function profileValues(step) {
  if (!step.pointerProfile) return {};
  const prof = pointerProfiles[step.pointerProfile];
  if (!prof) return {};
  return {
    pointerEyeSize: step.pointerEyeSize ?? prof.eyeSize,
    pointerTailLength: step.pointerTailLength ?? prof.tailLength,
    pointerGlideSpeed: step.pointerGlideSpeed ?? prof.glideSpeed,
  };
}
// One animation frame drives every fading tail dot instead of a setTimeout
// per dot. Fewer timers, and the fade pauses when the window is hidden.
let rafId = 0;
const fading = new Map(); // seg -> { start, fadeMs, peak }
function fadeTick(now) {
  rafId = 0;
  let any = false;
  for (const [seg, info] of fading) {
    const elapsed = now - info.start;
    const progress = Math.min(elapsed / info.fadeMs, 1);
    seg.style.opacity = String(Math.max(0, 1 - progress));
    seg.style.transform = `scale(${Math.max(0.35, 1 - 0.65 * progress)})`;
    if (progress >= 1) {
      removeTailDot(seg, info.peak);
      fading.delete(seg);
    } else {
      any = true;
    }
  }
  if (any) rafId = requestAnimationFrame(fadeTick);
}
function startFade(seg, fadeMs, peak) {
  fading.set(seg, {
    start: typeof performance === "object" ? performance.now() : Date.now(),
    fadeMs,
    peak,
  });
  if (!rafId && typeof requestAnimationFrame === "function")
    rafId = requestAnimationFrame(fadeTick);
}
function stopFade(seg) {
  fading.delete(seg);
  if (fading.size === 0 && rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
}
function removeTailDot(seg, peak) {
  try {
    seg.remove();
  } catch {}
  if (peak) {
    const idx = peak.trail.indexOf(seg);
    if (idx !== -1) peak.trail.splice(idx, 1);
  }
  tailCount = Math.max(0, tailCount - 1);
}
function evictTailDots(peak) {
  // Enforce the per-pointer cap first.
  while (peak.trail.length > ((peak.tailCfg && peak.tailCfg.cap) || 40)) {
    const seg = peak.trail.shift();
    stopFade(seg);
    removeTailDot(seg, peak);
  }
  // Then enforce the global budget, evicting the oldest dot anywhere.
  while (tailCount > tailBudget) {
    let oldest = null;
    let oldestPeak = null;
    for (const p of peaks.values()) {
      if (p.trail.length && (!oldest || p.trail[0].added < oldest.added)) {
        oldest = p.trail[0];
        oldestPeak = p;
      }
    }
    if (!oldest) break;
    stopFade(oldest);
    const idx = oldestPeak.trail.indexOf(oldest);
    if (idx !== -1) oldestPeak.trail.splice(idx, 1);
    removeTailDot(oldest, oldestPeak);
  }
}
function addTailDot(peak, x, y, size, delayMs, tailCfg) {
  // Respect the global budget before adding more dots.
  evictTailDots(peak);
  if (tailCount >= tailBudget) return;
  const seg = document.createElement("div");
  seg.className = "pointer-tail";
  seg.added = typeof performance === "object" ? performance.now() : Date.now();
  const color = peak.tailColor || "var(--color-accent)";
  Object.assign(seg.style, {
    left: x - size / 2 + "px",
    top: y - size / 2 + "px",
    width: size + "px",
    height: size + "px",
    background: color,
    opacity: "0.7",
    transform: "scale(1)",
  });
  document.body.append(seg);
  peak.trail.push(seg);
  tailCount++;
  evictTailDots(peak);
  if (typeof requestAnimationFrame === "function" && !reducedMotion()) {
    startFade(seg, tailCfg.fadeMs, peak);
    setTimeout(
      () => {
        stopFade(seg);
        removeTailDot(seg, peak);
      },
      delayMs + tailCfg.fadeMs + 60,
    );
  } else if (typeof setTimeout === "function") {
    setTimeout(() => {
      seg.style.opacity = "0";
      seg.style.transform = "scale(0.35)";
    }, delayMs);
    setTimeout(
      () => {
        stopFade(seg);
        removeTailDot(seg, peak);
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
// Debounce rapid pointer moves so a burst of steps doesn't spawn redundant
// tails. Only the latest position in each ~16ms window is drawn.
let moveTimer = 0;
let pendingMove = null;
function flushMove() {
  moveTimer = 0;
  if (!pendingMove) return;
  const { step, pixel, id } = pendingMove;
  pendingMove = null;
  drawPointer(step, pixel, id);
}
function movePointer(step, pixel, id) {
  pendingMove = { step, pixel, id };
  if (!moveTimer && typeof setTimeout === "function")
    moveTimer = setTimeout(flushMove, 16);
  else if (!moveTimer) drawPointer(step, pixel, id);
}
function drawPointer(step, pixel, id) {
  const { x, y } = overlayPoint(step, pixel);
  const at = `translate(${x}px, ${y}px)`;
  let peak = peaks.get(id);
  const resolved = Object.assign({}, profileValues(step), step);
  if (!peak) {
    peak = {
      el: document.createElement("div"),
      trail: [],
      x: x + 40,
      y: y + 60,
      tailCfg: null,
      tailColor: null,
    };
    const mark = buildPointerMark(resolved);
    peak.el.innerHTML = mark.html;
    peak.el.className = "pointer";
    if (mark.color) {
      setStyleProp(peak.el, "--pointer-color", mark.color);
      peak.tailColor = mark.color;
    }
    document.body.append(peak.el);
    // The first time, it comes up from a little below.
    peak.el.style.transform = at + " translate(40px, 60px)";
    void peak.el.offsetWidth;
    peaks.set(id, peak);
  }
  applyEyeSize(peak, resolved.pointerEyeSize);
  const glideKey =
    resolved.pointerGlideSpeed || (resolved.slow ? "slow" : "fast");
  const tailKey = resolved.pointerTailLength || "long";
  const px = peak.x;
  const py = peak.y;
  peak.x = x;
  peak.y = y;
  const tailCfg = tailConfigs[tailKey];
  peak.tailCfg = tailCfg || null;
  peak.el.className =
    "pointer glide-" +
    glideKey +
    (resolved.slow ? " slow" : "") +
    " shape-" +
    resolved.pointerShape;
  setStyleProp(peak.el, "--pointer-size", (resolved.pointerSize || 34) + "px");
  peak.el.style.opacity = String(
    resolved.pointerOpacity == null ? 1 : resolved.pointerOpacity,
  );
  peak.el.style.transform = at;
  // Interpolate a fading tail along the path while gliding.
  if (tailCfg && !reducedMotion()) {
    const dist = Math.hypot(x - px, y - py);
    if (
      resolved.slow ||
      resolved.pointerGlideSpeed === "glacial" ||
      dist >= 16
    ) {
      const count = Math.min(
        tailCfg.maxDots,
        Math.max(4, Math.floor(dist / tailCfg.spacing)),
      );
      for (let i = 1; i <= count; i++) {
        const t = i / count;
        const size = 2.5 + (tailCfg.maxSize - 2.5) * t;
        const delayMs = resolved.slow ? Math.round((1 - t) * 180) : 0;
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
function buildPointerMark(step) {
  const shape = step.pointerShape || "arrow";
  const size = step.pointerSize || 34;
  // Scale the SVG viewBox by the requested size relative to the 34px default.
  const scale = size / 34;
  const viewBox = `12 20 ${102 * scale} ${80 * scale}`;
  let path, eyes;
  if (shape === "dot") {
    path = '<circle cx="50" cy="50" r="20"/>';
    eyes = "";
  } else if (shape === "crosshair") {
    path =
      '<line x1="40" y1="50" x2="60" y2="50" stroke-width="3"/>' +
      '<line x1="50" y1="40" x2="50" y2="60" stroke-width="3"/>';
    eyes = "";
  } else if (shape === "ring") {
    path = '<circle cx="50" cy="50" r="18" fill="none" stroke-width="4"/>';
    eyes = "";
  } else {
    // Default arrow.
    path = '<path d="M18 87 65 29q4-5 7 1l37 57-38-24z"/>';
    eyes =
      '<circle class="pointer-eye" cx="56" cy="54" r="9"/>' +
      '<circle class="pointer-eye" cx="72" cy="54" r="9"/>' +
      '<circle class="pointer-pupil" cx="57" cy="52" r="3.5"/>' +
      '<circle class="pointer-pupil" cx="73" cy="52" r="3.5"/>';
  }
  const html =
    '<svg viewBox="' +
    viewBox +
    '" overflow="visible">' +
    path +
    eyes +
    "</svg>";
  return { html, color: step.pointerColor || null };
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
  peak.trail.forEach((seg) => {
    stopFade(seg);
    seg.remove();
  });
  peak.trail = [];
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
