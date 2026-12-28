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
// commands can show their pointer at the same time. The peak is the arrow head
// (the "eyes"); a slow glide leaves a long, fading tail behind it.
const peaks = new Map(); // id -> { el, trail: [] }
function movePointer(step, pixel, id) {
  const { x, y } = overlayPoint(step, pixel);
  const at = `translate(${x}px, ${y}px)`;
  let peak = peaks.get(id);
  if (!peak) {
    peak = {
      el: document.createElement("div"),
      trail: [],
    };
    peak.el.innerHTML =
      '<svg viewBox="12 20 102 80"><path d="M18 87 65 29q4-5 7 1l37 57-38-24z"/></svg>';
    peak.el.className = "pointer";
    document.body.append(peak.el);
    // The first time, it comes up from a little below.
    peak.el.style.transform = at + " translate(40px, 60px)";
    void peak.el.offsetWidth;
    peaks.set(id, peak);
  }
  peak.el.className = step.slow ? "pointer slow" : "pointer";
  peak.el.style.transform = at;
  // A long, fading tail while the pointer glides slowly.
  if (step.slow) {
    const size = 6;
    const seg = document.createElement("div");
    Object.assign(seg.style, {
      position: "absolute",
      left: x - size / 2 + "px",
      top: y - size / 2 + "px",
      width: size + "px",
      height: size + "px",
      background: "currentColor",
      opacity: "0.55",
      borderRadius: "50%",
      pointerEvents: "none",
      transition: "opacity 600ms",
    });
    document.body.append(seg);
    void seg.offsetWidth;
    seg.style.opacity = "0";
    peak.trail.push(seg);
    setTimeout(() => seg.remove(), 700);
    if (peak.trail.length > 12) peak.trail.shift().remove();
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
