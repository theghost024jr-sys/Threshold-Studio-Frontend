const canvas = document.querySelector("#shader-canvas");
const lab = document.querySelector("[data-shader-lab]");
const presetSelect = lab.querySelector("[data-preset]");
const presetNote = lab.querySelector("[data-preset-note]");
const controls = Object.fromEntries([...lab.querySelectorAll("[data-control]")].map((input) => [input.dataset.control, input]));
const outputs = Object.fromEntries([...lab.querySelectorAll("[data-output]")].map((output) => [output.dataset.output, output]));
const fps = lab.querySelector("[data-fps]");
const frameTime = lab.querySelector("[data-frame-time]");
const renderStatus = lab.querySelector("[data-render-status]");
const pauseButton = lab.querySelector("[data-pause]");
const fallback = lab.querySelector("[data-fallback]");
const status = document.querySelector("#lab-status");
const editor = lab.querySelector("[data-editor]");
const source = lab.querySelector("[data-fragment-source]");
const compileStatus = lab.querySelector("[data-compile-status]");

const VERTEX_SOURCE = `
attribute vec2 position;
void main() {
  gl_Position = vec4(position, 0.0, 1.0);
}`;

const COMMON_HEADER = `
precision highp float;
uniform vec2 u_resolution;
uniform float u_time;
uniform float u_intensity;
uniform float u_speed;
uniform float u_scale;
uniform float u_pressure;
uniform float u_resonance;
uniform float u_drift;
uniform float u_collapse;
uniform float u_palette;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

float fbm(vec2 p) {
  float value = 0.0;
  float amplitude = 0.5;
  mat2 turn = mat2(0.80, -0.60, 0.60, 0.80);
  for (int index = 0; index < 5; index++) {
    value += amplitude * noise(p);
    p = turn * p * 2.03 + 11.7;
    amplitude *= 0.5;
  }
  return value;
}

vec3 palette(float value) {
  vec3 teal = vec3(0.22, 0.48, 0.46);
  vec3 gold = vec3(0.91, 0.67, 0.38);
  vec3 night = vec3(0.018, 0.045, 0.052);
  return mix(teal, gold, clamp(u_palette + value * 0.35, 0.0, 1.0)) + night * 0.2;
}`;

const PRESETS = {
  ocean: {
    label: "Uncertain Ocean",
    note: "Layered waves and a small field of light, without a fixed narrative chronology.",
    values: { intensity: .72, speed: .42, scale: 1, palette: .12, pressure: .28, resonance: .62, drift: .18, collapse: .12 },
    source: `${COMMON_HEADER}
void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution.xy;
  vec2 p = (gl_FragCoord.xy * 2.0 - u_resolution.xy) / min(u_resolution.x, u_resolution.y);
  float time = u_time * u_speed;
  float horizon = 0.47 + sin(time * 0.16) * 0.018;
  vec3 color = mix(vec3(0.015, 0.038, 0.045), vec3(0.035, 0.12, 0.135), smoothstep(1.0, 0.0, uv.y));
  float stars = step(0.996, hash(floor(p * 155.0))) * smoothstep(horizon, 0.92, uv.y);
  float sea = smoothstep(horizon + 0.04, horizon - 0.01, uv.y);
  vec2 waveUv = vec2(p.x * 2.4 / u_scale, (horizon - uv.y) * 7.0);
  waveUv.x += u_drift * time * 0.8;
  float wave = fbm(waveUv + vec2(time * 0.13, -time * 0.08));
  float bands = sin((uv.y - horizon) * 115.0 * (1.0 + u_pressure * 0.35) + wave * 8.0 - time);
  float crest = smoothstep(0.28, 0.92, bands * 0.5 + 0.5 + wave * 0.18);
  float depth = smoothstep(horizon, 0.03, uv.y);
  vec3 water = mix(vec3(0.02, 0.105, 0.12), vec3(0.18, 0.42, 0.39), wave * u_intensity);
  color = mix(color, water, sea * 0.92);
  color += crest * vec3(0.34, 0.62, 0.57) * sea * (0.08 + u_resonance * 0.18);
  color += stars * mix(vec3(0.5, 0.72, 0.68), vec3(0.95, 0.78, 0.48), u_palette);
  float lightPath = exp(-pow((uv.x - 0.67) * (7.0 + u_collapse * 5.0), 2.0));
  color += lightPath * crest * vec3(0.88, 0.65, 0.33) * u_intensity * sea * 0.45;
  gl_FragColor = vec4(color, 1.0);
}`,
  },
  fib: {
    label: "Fib Field",
    note: "Concentric growth and compression mapped from simulated resonance and pressure.",
    values: { intensity: .78, speed: .28, scale: 1.2, palette: .38, pressure: .38, resonance: .74, drift: -.08, collapse: .18 },
    source: `${COMMON_HEADER}
void main() {
  vec2 uv = (gl_FragCoord.xy * 2.0 - u_resolution.xy) / min(u_resolution.x, u_resolution.y);
  uv *= u_scale;
  float t = u_time * u_speed;
  float r = length(uv);
  float a = atan(uv.y, uv.x);
  float growth = 8.0 + u_resonance * 13.0 - u_pressure * 5.0;
  float spiral = sin(growth * log(r + 0.08) - a * 3.0 + t + u_drift * 2.0);
  float petal = pow(0.5 + 0.5 * cos(a * 8.0 + sin(r * 8.0 - t)), 5.0);
  float rings = smoothstep(0.78, 0.92, sin(r * 27.0 - t * 0.7) * 0.5 + 0.5);
  float field = smoothstep(1.1, 0.15, r) * (0.24 + petal * 0.66 + rings * 0.18);
  float fracture = u_collapse * smoothstep(0.15, 0.95, abs(spiral));
  vec3 color = vec3(0.012, 0.035, 0.038);
  color += palette(spiral) * field * u_intensity;
  color += vec3(0.82, 0.58, 0.3) * petal * field * 0.22;
  color *= 1.0 - fracture * 0.7;
  gl_FragColor = vec4(color, 1.0);
}`,
  },
  nodes: {
    label: "Node Filaments",
    note: "A synthetic relationship field whose light, drift, and strain respond to simulated conditions.",
    values: { intensity: .68, speed: .36, scale: 1.35, palette: .7, pressure: .44, resonance: .54, drift: .32, collapse: .2 },
    source: `${COMMON_HEADER}
void main() {
  vec2 p = (gl_FragCoord.xy * 2.0 - u_resolution.xy) / min(u_resolution.x, u_resolution.y);
  p *= u_scale;
  float time = u_time * u_speed;
  float flow = 10.0;
  vec3 color = vec3(0.01, 0.025, 0.032);
  for (int index = 0; index < 7; index++) {
    float i = float(index);
    vec2 node = vec2(sin(i * 2.37 + time * (0.08 + i * 0.004)), cos(i * 1.71 - time * 0.06));
    node += vec2(u_drift * 0.18, sin(time + i) * 0.05);
    node *= 0.72;
    float distance = length(p - node);
    float core = smoothstep(0.045, 0.0, distance);
    float wake = exp(-distance * (5.5 + u_pressure * 8.0)) * (0.5 + 0.5 * sin(distance * 35.0 - time * 2.0 + i));
    float strand = exp(-abs(p.y - node.y - sin(p.x * 5.0 + i) * 0.08) * (30.0 - u_collapse * 12.0));
    color += palette(i * 0.11) * wake * 0.11 * u_intensity;
    color += vec3(0.72, 0.9, 0.84) * core * 1.35;
    color += vec3(0.25, 0.65, 0.58) * strand * exp(-abs(p.x - node.x) * 2.0) * 0.08 * u_resonance;
  }
  gl_FragColor = vec4(color, 1.0);
}`,
  },
};

const gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power" });
let program = null;
let locations = {};
let frame = 0;
let lastFrame = 0;
let frameSamples = [];
let paused = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let elapsed = 0;
let activePreset = "ocean";
let customSource = "";

function writeStatus(message, state = "") {
  compileStatus.textContent = message;
  compileStatus.dataset.state = state;
}

function announce(message) {
  status.textContent = message;
}

function compileShader(type, sourceText) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, sourceText);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) || "Shader compilation failed.";
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

function buildProgram(fragmentText) {
  const vertex = compileShader(gl.VERTEX_SHADER, VERTEX_SOURCE);
  const fragment = compileShader(gl.FRAGMENT_SHADER, fragmentText);
  const next = gl.createProgram();
  gl.attachShader(next, vertex);
  gl.attachShader(next, fragment);
  gl.linkProgram(next);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(next, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(next) || "Shader linking failed.";
    gl.deleteProgram(next);
    throw new Error(message);
  }
  return next;
}

function useProgram(next) {
  if (program) gl.deleteProgram(program);
  program = next;
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  locations = Object.fromEntries([
    "u_resolution", "u_time", "u_intensity", "u_speed", "u_scale", "u_pressure",
    "u_resonance", "u_drift", "u_collapse", "u_palette",
  ].map((name) => [name, gl.getUniformLocation(program, name)]));
}

function compatibleFragmentSource(sourceText) {
  if (!/^\s*#version\s+300\s+es\b/.test(sourceText)) return sourceText;
  return sourceText
    .replace(/^\s*#version\s+300\s+es\s*/m, "")
    .replace(/\bout\s+vec4\s+fragColor\s*;/, "")
    .replace(/\bfragColor\b/g, "gl_FragColor");
}

function compile(fragmentText, report = true) {
  try {
    useProgram(buildProgram(compatibleFragmentSource(fragmentText)));
    customSource = fragmentText;
    if (report) writeStatus("Compiled successfully.", "success");
    renderStatus.textContent = "Live";
    return true;
  } catch (error) {
    if (report) writeStatus(error.message, "error");
    renderStatus.textContent = "Compile error";
    announce(error.message);
    return false;
  }
}

function applyPreset(name) {
  const preset = PRESETS[name];
  activePreset = name;
  Object.entries(preset.values).forEach(([key, value]) => {
    controls[key].value = String(value);
    outputs[key].textContent = Number(value).toFixed(2);
  });
  presetNote.textContent = preset.note;
  source.value = preset.source;
  customSource = preset.source;
  compile(preset.source, false);
  writeStatus(`${preset.label} loaded.`, "success");
  announce(`${preset.label} shader loaded.`);
  requestDraw();
}

function resize() {
  const bounds = canvas.getBoundingClientRect();
  const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
  canvas.width = Math.max(1, Math.round(bounds.width * ratio));
  canvas.height = Math.max(1, Math.round(bounds.height * ratio));
  gl.viewport(0, 0, canvas.width, canvas.height);
  requestDraw();
}

function draw(time) {
  frame = 0;
  if (!program || document.hidden) return;
  const delta = lastFrame ? Math.min((time - lastFrame) / 1000, .05) : 0;
  lastFrame = time;
  if (!paused) elapsed += delta;
  frameSamples.push(delta);
  if (frameSamples.length > 30) frameSamples.shift();
  const average = frameSamples.reduce((sum, value) => sum + value, 0) / frameSamples.length;
  if (average > 0 && frameSamples.length > 5) {
    fps.textContent = String(Math.round(1 / average));
    frameTime.textContent = (average * 1000).toFixed(1);
  }

  gl.useProgram(program);
  gl.uniform2f(locations.u_resolution, canvas.width, canvas.height);
  gl.uniform1f(locations.u_time, elapsed);
  Object.entries(controls).forEach(([name, input]) => {
    const location = locations[`u_${name}`];
    if (location) gl.uniform1f(location, Number(input.value));
  });
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  if (!paused) requestDraw();
}

function requestDraw() {
  if (program && !document.hidden && !frame) frame = requestAnimationFrame(draw);
}

function setPaused(next) {
  paused = next;
  pauseButton.textContent = paused ? "Resume" : "Pause";
  pauseButton.setAttribute("aria-pressed", String(paused));
  pauseButton.setAttribute("aria-label", paused ? "Resume shader animation" : "Pause shader animation");
  lastFrame = 0;
  requestDraw();
}

if (!gl) {
  fallback.hidden = false;
  renderStatus.textContent = "WebGL unavailable";
  pauseButton.disabled = true;
  lab.querySelector("[data-compile]").disabled = true;
} else {
  Object.entries(controls).forEach(([name, input]) => {
    input.addEventListener("input", () => {
      outputs[name].textContent = Number(input.value).toFixed(2);
      requestDraw();
    });
  });

  presetSelect.addEventListener("change", () => applyPreset(presetSelect.value));
  pauseButton.addEventListener("click", () => {
    setPaused(!paused);
    announce(paused ? "Shader animation paused." : "Shader animation resumed.");
  });
  lab.querySelector("[data-apply-preset]").addEventListener("click", () => applyPreset(activePreset));
  lab.querySelector("[data-compile]").addEventListener("click", () => {
    if (compile(source.value)) {
      renderStatus.textContent = "Custom shader";
      requestDraw();
    }
  });
  lab.querySelector("[data-copy-source]").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(source.value);
      writeStatus("Shader source copied.", "success");
    } catch {
      writeStatus("Clipboard unavailable; select and copy the source manually.", "error");
    }
  });
  lab.querySelector("[data-export]").addEventListener("click", () => {
    const payload = {
      version: 1,
      preset: activePreset,
      fragmentShader: customSource,
      values: Object.fromEntries(Object.entries(controls).map(([name, input]) => [name, Number(input.value)])),
      boundary: "presentation-only; no Threshold Engine authority",
      sourceStatus: activePreset && customSource === PRESETS[activePreset].source
        ? "original Threshold preset"
        : "edited or third-party material; license must be verified before production use",
      sourceLanguage: /^\s*#version\s+300\s+es\b/.test(customSource)
        ? "GLSL ES 3.00 converted locally for WebGL 1"
        : "GLSL ES 1.00",
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `threshold-shader-${activePreset}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
    announce("Shader experiment exported as JSON.");
  });

  const openEditor = lab.querySelector("[data-open-code]");
  const closeEditor = lab.querySelector("[data-close-code]");
  openEditor.addEventListener("click", () => {
    editor.hidden = false;
    openEditor.setAttribute("aria-expanded", "true");
    source.focus();
  });
  closeEditor.addEventListener("click", () => {
    editor.hidden = true;
    openEditor.setAttribute("aria-expanded", "false");
    openEditor.focus();
  });

  window.addEventListener("resize", resize, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
      lastFrame = 0;
    } else requestDraw();
  });
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    cancelAnimationFrame(frame);
    frame = 0;
    renderStatus.textContent = "Context lost";
    announce("WebGL context lost.");
  });
  canvas.addEventListener("webglcontextrestored", () => {
    compile(customSource || PRESETS[activePreset].source, false);
    resize();
    renderStatus.textContent = "Live";
  });

  applyPreset(activePreset);
  setPaused(paused);
  resize();
}
