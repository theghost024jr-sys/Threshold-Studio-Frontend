const prototype = document.querySelector("[data-reflection-prototype]");
const instrument = prototype.querySelector(".instrument");
const canvas = prototype.querySelector("[data-filament-field]");
const context = canvas.getContext("2d");
const slit = prototype.querySelector("[data-slit]");
const slitReading = prototype.querySelector("[data-slit-reading]");
const traceReading = prototype.querySelector("[data-trace-reading]");
const nodes = [...prototype.querySelectorAll("[data-node]")];
const startButton = prototype.querySelector("[data-start]");
const crossButton = prototype.querySelector("[data-cross]");
const resetButton = prototype.querySelector("[data-reset]");
const hubReading = prototype.querySelector("[data-hub-reading]");
const reflectionReading = prototype.querySelector("[data-reflection-reading]");
const returnReading = prototype.querySelector("[data-return-reading]");
const compostField = prototype.querySelector("[data-compost-field]");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const nodeNames = {
  root: "root relation",
  strand: "strand relation",
  memory: "memory relation"
};

let state = "idle";
let selectedNode = "root";
let progress = 0;
let phase = 0;
let pointer = { x: 0.5, y: 0.5 };
let frame = 0;
let lastTime = 0;
let width = 0;
let height = 0;
let crossingStartedAt = 0;
let crossingFrom = 0;

const enterDuration = 600;
const emergeDuration = 900;

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function setState(next) {
  state = next;
  instrument.dataset.state = next;
  slit.dataset.phase = next === "tracing" || next === "crossing" ? "active" : next === "reflected" ? "reflected" : "idle";
  crossButton.disabled = next !== "tracing";
  resetButton.disabled = next === "idle";
  startButton.disabled = next === "reflected" || next === "crossing";
  nodes.forEach((node) => {
    node.setAttribute("aria-pressed", String(node.dataset.node === selectedNode && next !== "idle"));
    node.setAttribute("aria-disabled", String(next === "crossing"));
  });

  if (next === "idle") {
    slit.setAttribute("aria-label", "The slit is idle");
    slitReading.textContent = "No trace";
    traceReading.textContent = "Select a relation in the Hub, then move it through the slit.";
    hubReading.textContent = "Three relations held in soil";
    reflectionReading.textContent = "Unresolved reflection";
    returnReading.textContent = "No visual material received";
    return;
  }

  if (next === "tracing") {
    slit.setAttribute("aria-label", `The slit is tracing the ${nodeNames[selectedNode]}`);
    slitReading.textContent = "Trace held";
    traceReading.textContent = `${nodeNames[selectedNode]} fades toward the slit. This is local presentation only.`;
    hubReading.textContent = `${nodeNames[selectedNode]} is visually thinning`;
    reflectionReading.textContent = "Trace approaches the slit";
    returnReading.textContent = "No visual material received";
    return;
  }

  if (next === "crossing") {
    slit.setAttribute("aria-label", `The ${nodeNames[selectedNode]} trace is crossing the slit`);
    slitReading.textContent = "Crossing";
    traceReading.textContent = `A visual trace of ${nodeNames[selectedNode]} is crossing. The original relation remains in place.`;
    hubReading.textContent = "Original relation remains in place";
    reflectionReading.textContent = "Trace crossing the slit";
    returnReading.textContent = "No visual material received";
    return;
  }

  slit.setAttribute("aria-label", `The Return Hub reflects the ${nodeNames[selectedNode]} as visual material`);
  slitReading.textContent = "Reflected";
  traceReading.textContent = `A visual trace of ${nodeNames[selectedNode]} arrives as proposed compost-like material. No node or world state changed.`;
  hubReading.textContent = "Original relation remains in place";
  reflectionReading.textContent = "One local trace crossed";
  returnReading.textContent = "Possible compost material / not authoritative";
}

function selectNode(name, announce = true) {
  if (state === "crossing") return;
  selectedNode = name;
  compostField.replaceChildren();
  nodes.forEach((node) => node.setAttribute("aria-pressed", String(node.dataset.node === name)));
  progress = 0;
  setState("tracing");
  if (announce) traceReading.textContent = `${nodeNames[name]} selected. Press Reflect through slit or use the Right Arrow key.`;
  queueDraw();
}

function seedCompost() {
  compostField.replaceChildren();
  const count = 12;
  for (let index = 0; index < count; index += 1) {
    const particle = document.createElement("i");
    particle.style.setProperty("--x", `${8 + Math.random() * 84}%`);
    particle.style.setProperty("--y", `${8 + Math.random() * 48}%`);
    particle.style.setProperty("--size", `${2 + Math.random() * 4}px`);
    particle.style.setProperty("--delay", `${index * 0.045}s`);
    compostField.appendChild(particle);
  }
}

function finishReflection() {
  progress = 1;
  seedCompost();
  setState("reflected");
  queueDraw();
}

function reflectTrace() {
  if (state !== "tracing") return;
  if (reducedMotion.matches) {
    finishReflection();
    return;
  }
  crossingFrom = clamp(progress, 0.08, 0.92);
  crossingStartedAt = performance.now();
  setState("crossing");
  const bounds = instrument.getBoundingClientRect();
  if (bounds.top + bounds.height * 0.5 < 0 || bounds.top + bounds.height * 0.7 > window.innerHeight) {
    instrument.scrollIntoView({ block: "center", behavior: "instant" });
  }
  queueDraw();
}

function reset() {
  progress = 0;
  pointer = { x: 0.5, y: 0.5 };
  compostField.replaceChildren();
  setState("idle");
  queueDraw();
}

function nodePoint(node) {
  const nodeBounds = node.getBoundingClientRect();
  const instrumentBounds = instrument.getBoundingClientRect();
  return {
    x: nodeBounds.left + nodeBounds.width / 2 - instrumentBounds.left,
    y: nodeBounds.top + nodeBounds.height / 2 - instrumentBounds.top
  };
}

function drawCurve(from, to, bend, color, alpha, widthValue, dash = []) {
  context.beginPath();
  context.moveTo(from.x, from.y);
  const distance = to.x - from.x;
  context.bezierCurveTo(
    from.x + distance * 0.34,
    from.y + bend,
    to.x - distance * 0.34,
    to.y - bend,
    to.x,
    to.y
  );
  context.strokeStyle = `rgba(${color}, ${alpha})`;
  context.lineWidth = widthValue;
  context.setLineDash(dash);
  context.shadowColor = `rgba(${color}, ${alpha * 0.55})`;
  context.shadowBlur = widthValue > 1 ? 10 : 4;
  context.stroke();
  context.setLineDash([]);
  context.shadowBlur = 0;
}

function draw(time) {
  frame = 0;
  if (!context || !width || !height) return;
  context.clearRect(0, 0, width, height);
  const delta = lastTime ? Math.min((time - lastTime) / 1000, 0.05) : 0;
  lastTime = time;
  phase += delta * (state === "idle" ? 0.45 : 1.25);

  const slitPoint = { x: width * 0.5, y: height * 0.5 };
  const selected = nodes.find((node) => node.dataset.node === selectedNode) || nodes[0];
  const source = nodePoint(selected);
  const returnPoints = [
    { x: width * 0.72, y: height * 0.37 },
    { x: width * 0.81, y: height * 0.55 },
    { x: width * 0.9, y: height * 0.43 }
  ];
  const attention = state === "idle" ? 0.32 : 1;
  const drift = Math.sin(phase) * (reducedMotion.matches ? 0 : 16);

  nodes.forEach((node, index) => {
    const point = nodePoint(node);
    const selectedBend = point.y < slitPoint.y ? -30 : 30;
    drawCurve(point, slitPoint, selectedBend + drift * (index + 1) * 0.2, "143, 227, 208", 0.16 + (node === selected ? attention * 0.44 : 0), node === selected ? 1.4 : 0.65, index === 1 ? [3, 8] : []);
  });

  returnPoints.forEach((point, index) => {
    drawCurve(
      slitPoint,
      point,
      (index - 1) * 25 - drift * 0.25,
      "212, 163, 107",
      state === "reflected" ? 0.52 : 0.16,
      state === "reflected" ? 1.2 : 0.7,
      [2, 9]
    );
  });

  if (state !== "idle") {
    let visualProgress = clamp(progress, 0.08, 0.92);
    let emergence = 0;
    if (state === "crossing") {
      const elapsed = Math.max(0, time - crossingStartedAt);
      const entering = clamp(elapsed / enterDuration, 0, 1);
      visualProgress = crossingFrom + (1 - crossingFrom) * entering;
      emergence = clamp((elapsed - enterDuration) / emergeDuration, 0, 1);
      if (entering === 1) slit.dataset.phase = "crossing";
      if (emergence === 1) finishReflection();
    } else if (state === "reflected") {
      visualProgress = 1;
      emergence = 1;
    }

    const x = source.x + (slitPoint.x - source.x) * visualProgress + width * 0.22 * emergence;
    const y = source.y + (slitPoint.y - source.y) * visualProgress
      + Math.sin(visualProgress * Math.PI) * (reducedMotion.matches ? 0 : 28)
      + height * 0.2 * emergence;
    const light = context.createRadialGradient(x, y, 0, x, y, 34);
    light.addColorStop(0, "rgba(255, 232, 188, 0.98)");
    const red = Math.round(143 + 69 * emergence);
    const green = Math.round(227 - 64 * emergence);
    const blue = Math.round(208 - 101 * emergence);
    light.addColorStop(0.18, `rgba(${red}, ${green}, ${blue}, 0.58)`);
    light.addColorStop(1, `rgba(${red}, ${green}, ${blue}, 0)`);
    context.fillStyle = light;
    context.beginPath();
    context.arc(x, y, 34, 0, Math.PI * 2);
    context.fill();
  }

  if (!reducedMotion.matches) queueDraw();
}

function resize() {
  const bounds = instrument.getBoundingClientRect();
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  width = bounds.width;
  height = bounds.height;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  queueDraw();
}

function queueDraw() {
  if (!frame) frame = requestAnimationFrame(draw);
}

function updatePointer(event) {
  const bounds = instrument.getBoundingClientRect();
  pointer.x = clamp((event.clientX - bounds.left) / bounds.width, 0, 1);
  pointer.y = clamp((event.clientY - bounds.top) / bounds.height, 0, 1);
  document.body.style.setProperty("--pointer-x", `${pointer.x * 100}vw`);
  document.body.style.setProperty("--pointer-y", `${pointer.y * 100}vh`);
  instrument.style.setProperty("--pointer-x", `${pointer.x * 100}%`);
  instrument.style.setProperty("--pointer-y", `${pointer.y * 100}%`);
  if (state === "tracing") {
    progress = clamp((pointer.x - 0.22) / 0.34, 0.08, 0.92);
  }
  queueDraw();
}

nodes.forEach((node) => {
  node.setAttribute("aria-pressed", "false");
  node.setAttribute("aria-describedby", "prototype-help");
  node.addEventListener("click", () => selectNode(node.dataset.node));
});

startButton.addEventListener("click", () => selectNode(selectedNode));
crossButton.addEventListener("click", reflectTrace);
resetButton.addEventListener("click", reset);

instrument.addEventListener("pointermove", updatePointer, { passive: true });
instrument.addEventListener("pointerdown", updatePointer, { passive: true });

document.addEventListener("keydown", (event) => {
  if (event.key === "Home") {
    reset();
    startButton.focus();
    event.preventDefault();
    return;
  }
  if (state !== "tracing") return;
  if (event.key === "ArrowRight" || event.key === "ArrowUp") {
    progress = clamp(progress + (event.shiftKey ? 0.2 : 0.1), 0, 1);
    if (progress >= 0.99) reflectTrace();
    queueDraw();
    event.preventDefault();
  } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
    progress = clamp(progress - (event.shiftKey ? 0.2 : 0.1), 0, 1);
    queueDraw();
    event.preventDefault();
  }
});

if ("ResizeObserver" in window) {
  new ResizeObserver(resize).observe(instrument);
} else {
  window.addEventListener("resize", resize, { passive: true });
}

reducedMotion.addEventListener("change", () => {
  if (reducedMotion.matches && state === "crossing") finishReflection();
  lastTime = 0;
  cancelAnimationFrame(frame);
  frame = 0;
  queueDraw();
});

setState("idle");
resize();
