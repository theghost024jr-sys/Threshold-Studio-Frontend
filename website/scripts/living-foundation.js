const scene = document.querySelector("[data-foundation]");
const canvas = document.querySelector("[data-material]");
const fallback = document.querySelector("[data-fallback]");
const status = document.querySelector("[data-render-status]");
const announcement = document.querySelector("[data-announcement]");
const resetButton = document.querySelector("[data-reset]");
const soundButton = document.querySelector("[data-sound]");
const soundStatus = document.querySelector("[data-sound-status]");
const woodButton = document.querySelector("[data-wood]");
const hearthButton = document.querySelector("[data-hearth]");
const carriedWood = document.querySelector("[data-carried-wood]");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const vertexSource = `
attribute vec3 a_position;
attribute vec3 a_normal;
uniform mat4 u_viewProjection;
varying vec3 v_world;
varying vec3 v_normal;
void main() {
  v_world = a_position;
  v_normal = a_normal;
  gl_Position = u_viewProjection * vec4(a_position, 1.0);
}`;

const fragmentSource = `
precision mediump float;
varying vec3 v_world;
varying vec3 v_normal;
uniform vec3 u_eye;
uniform float u_root;
uniform vec4 u_marks[8];
uniform vec4 u_heatA;
uniform vec4 u_heatB;
uniform vec4 u_fire;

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
float earth(vec2 p) {
  return 0.55 * noise(p) + 0.28 * noise(p * 2.1) + 0.17 * noise(p * 4.3);
}
void main() {
  vec3 n = normalize(v_normal);
  vec2 soilUV = vec2(v_world.x * 0.36 + v_world.z * 0.18,
                     v_world.y * 0.43 + v_world.z * 0.22);
  float soil = earth(soilUV * 8.0);
  float grit = noise(soilUV * 105.0);
  float strata = earth(soilUV * vec2(4.0, 24.0));
  float material = 0.0;
  float warmth = 0.0;
  for (int i = 0; i < 8; i++) {
    if (u_marks[i].w <= 0.0) continue;
    float d = length(v_world - u_marks[i].xyz);
    float region = exp(-d * d * 1.1);
    material = max(material, region * u_marks[i].w);
    float heat = 0.0;
    if (i == 0) heat = u_heatA.x;
    else if (i == 1) heat = u_heatA.y;
    else if (i == 2) heat = u_heatA.z;
    else if (i == 3) heat = u_heatA.w;
    else if (i == 4) heat = u_heatB.x;
    else if (i == 5) heat = u_heatB.y;
    else if (i == 6) heat = u_heatB.z;
    else heat = u_heatB.w;
    warmth += region * heat;
  }
  vec3 dark = vec3(0.075, 0.059, 0.039);
  vec3 loam = vec3(0.30, 0.23, 0.14);
  vec3 soilColor = mix(dark, loam, clamp(soil * 0.85 + grit * 0.16, 0.0, 1.0));
  soilColor = mix(soilColor, vec3(0.12, 0.25, 0.19), 0.20 + 0.16 * strata);
  float grain = pow(abs(sin((soilUV.y + soil * 0.08) * 55.0)), 10.0);
  vec3 grown = mix(vec3(0.20, 0.17, 0.10), vec3(0.55, 0.47, 0.27), strata * 0.7 + grain * 0.2);
  vec3 base = mix(soilColor, grown, clamp(material * 0.8, 0.0, 0.8));
  if (u_root > 0.5) {
    float bark = earth(vec2(v_world.z * 3.0 + v_world.x * 2.0, v_world.y * 16.0));
    float streak = pow(abs(sin(v_world.y * 28.0 + bark * 3.0 + v_world.z * 2.0)), 6.0);
    base = mix(vec3(0.12, 0.13, 0.075), vec3(0.56, 0.43, 0.22), bark * 0.85 + streak * 0.15);
    if (u_root > 1.5) base = mix(base, vec3(0.68, 0.68, 0.30), 0.35);
  }
  vec3 lightA = normalize(vec3(-2.0, 2.6, 4.0) - v_world);
  vec3 lightB = normalize(vec3(1.8, 2.0, 12.0) - v_world);
  float diffuseA = max(dot(n, lightA), 0.0);
  float diffuseB = max(dot(n, lightB), 0.0);
  vec3 light = vec3(0.27, 0.32, 0.26)
             + vec3(0.68, 0.47, 0.26) * diffuseA
             + vec3(0.22, 0.62, 0.47) * diffuseB;
  vec3 color = base * light * 1.45 + vec3(0.20, 0.25, 0.10) * min(warmth, 1.0) * 0.26;
  if (u_fire.w > 0.5) {
    vec3 fireDistance = v_world - u_fire.xyz;
    color += vec3(0.50, 0.20, 0.045) / (1.0 + dot(fireDistance, fireDistance) * 1.4);
  }
  float depth = length(v_world - u_eye);
  float fog = smoothstep(5.0, 22.0, depth);
  color = mix(color, vec3(0.045, 0.13, 0.105), fog * 0.82);
  gl_FragColor = vec4(color, 1.0);
}`;

const particleVertexSource = `
attribute vec3 a_position;
uniform mat4 u_viewProjection;
uniform float u_time;
uniform float u_motion;
uniform vec2 u_focus;
uniform float u_aspect;
uniform float u_response;
uniform float u_pattern;
uniform float u_reaction;
uniform vec4 u_wakes[4];
uniform float u_flame;
varying float v_glow;
varying vec3 v_color;
void main() {
  vec3 p = a_position;
  if (u_flame > 0.5) {
    float seed = fract(sin(dot(p.xz, vec2(37.1, 91.7))) * 43758.5453);
    float phase = fract(seed + u_time * 0.00055 * u_motion);
    p.y += phase * 0.9;
    p.x += sin(phase * 9.0 + seed * 6.0) * 0.07;
    vec4 projected = u_viewProjection * vec4(p, 1.0);
    gl_Position = projected;
    gl_PointSize = clamp(90.0 / max(projected.w, 1.0), 4.0, 20.0) * (1.0 - phase * 0.65);
    v_color = mix(vec3(1.0, 0.72, 0.18), vec3(0.95, 0.18, 0.03), phase);
    v_glow = (1.0 - phase) * 1.1;
    return;
  }
  p.x += sin(u_time * 0.0004 + p.z * 1.7) * 0.09 * u_motion;
  p.y += cos(u_time * 0.0003 + p.x * 2.3) * 0.07 * u_motion;
  vec4 projected = u_viewProjection * vec4(p, 1.0);
  vec2 separation = projected.xy / max(projected.w, 0.01) - u_focus;
  separation.x *= u_aspect;
  float influence = (1.0 - smoothstep(0.0, 0.48, length(separation))) * u_response;
  vec2 outward = normalize(separation + vec2(0.0001));
  vec2 orbit = vec2(-outward.y, outward.x);
  vec2 shift = mix(orbit, outward, u_pattern) * influence * 0.12;
  float wakeLight = 0.0;
  float wakeSpeed = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 delta = projected.xy / max(projected.w, 0.01) - u_wakes[i].xy;
    delta.x *= u_aspect;
    float wake = (1.0 - smoothstep(0.0, 0.32, length(delta))) * u_wakes[i].z;
    if (wake > wakeLight) {
      wakeLight = wake;
      wakeSpeed = u_wakes[i].w;
    }
    vec2 direction = normalize(delta + vec2(0.0001));
    shift += vec2(-direction.y, direction.x) * wake * 0.025;
  }
  shift.x /= u_aspect;
  projected.xy += shift * projected.w;
  gl_Position = projected;
  gl_PointSize = clamp(42.0 / max(projected.w, 1.0), 2.5, 12.0) * (1.0 + influence * 0.6);
  float colorSeed = fract(sin(dot(a_position.xz, vec2(37.1, 91.7))) * 43758.5453);
  vec3 mint = vec3(0.48, 0.93, 0.67);
  vec3 amber = vec3(1.0, 0.69, 0.28);
  vec3 violet = vec3(0.72, 0.58, 1.0);
  v_color = colorSeed < 0.5 ? mix(mint, amber, colorSeed * 2.0)
                            : mix(mint, violet, (colorSeed - 0.5) * 2.0);
  vec3 reactionColor = u_reaction > 3.5 ? violet : u_reaction > 2.5 ? amber
                       : u_reaction > 1.5 ? violet : mint;
  v_color = mix(v_color, reactionColor, clamp(influence * 2.0, 0.0, 0.95));
  v_color = mix(v_color, mix(mint, amber, wakeSpeed), wakeLight * 0.8);
  float flicker = 0.5 + 0.5 * sin(u_time * 0.003 + colorSeed * 6.283);
  v_glow = mix(0.7, 0.25 + 0.75 * flicker * flicker, u_motion) + influence * 0.4 + wakeLight * 0.35;
}`;

const particleFragmentSource = `
precision mediump float;
varying float v_glow;
varying vec3 v_color;
void main() {
  float radius = length(gl_PointCoord - 0.5);
  float glow = (1.0 - smoothstep(0.05, 0.5, radius)) * v_glow;
  gl_FragColor = vec4(v_color, glow);
}`;

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (v, n) => [v[0] * n, v[1] * n, v[2] * n];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = (v) => Math.hypot(v[0], v[1], v[2]);
const normalize = (v) => scale(v, 1 / (length(v) || 1));
const mix = (a, b, t) => add(scale(a, 1 - t), scale(b, t));

let gl;
let program;
let caveBuffer;
let rootBuffer;
let dynamicBuffer;
let propBuffer;
let propVertexCount = 0;
let rootVertexCount = 0;
let particleProgram;
let particleBuffer;
let flameBuffer;
let particleLocations;
let locations;
let fallbackContext;
let caveVertices = [];
let baseSegments = [];
let propSegments = [];
let segments = [];
let points = [];
let marks = [];
let interactions = 0;
let frame = 0;
let yaw = 0;
let pitch = 0;
let eye = [0, -0.5, 0.2];
let drag = null;
let width = 0;
let height = 0;
const pollenCount = 220;
let pollenFocus = [0, 0];
let pollenHover = false;
let pollenImpulse = -Infinity;
let pollenWakes = [];
let lastPollenPointer = null;
let lastPollenWake = -Infinity;
let audioContext;
let soundGain;
let soundEnabled = false;
let woodRemaining = 2;
let woodPlaced = 0;
let carryingWood = false;
let fireLit = false;

function shader(type, source) {
  const result = gl.createShader(type);
  if (!result) throw new Error("Unable to create shader.");
  gl.shaderSource(result, source);
  gl.compileShader(result);
  if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(result);
    gl.deleteShader(result);
    throw new Error(`Shader compilation failed: ${message}`);
  }
  return result;
}

function initRenderer() {
  gl = canvas.getContext("webgl", { alpha: false, antialias: true });
  if (!gl) {
    fallback.hidden = false;
    fallbackContext = fallback.getContext("2d");
    status.textContent = fallbackContext
      ? "3D rendering unavailable. Showing a simplified view."
      : "This browser cannot render the scene.";
    return;
  }
  try {
    const vertex = shader(gl.VERTEX_SHADER, vertexSource);
    const fragment = shader(gl.FRAGMENT_SHADER, fragmentSource);
    program = gl.createProgram();
    if (!program) throw new Error("Unable to create shader program.");
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(`Shader linking failed: ${gl.getProgramInfoLog(program)}`);
    }
    caveBuffer = gl.createBuffer();
    rootBuffer = gl.createBuffer();
    dynamicBuffer = gl.createBuffer();
    propBuffer = gl.createBuffer();
    particleBuffer = gl.createBuffer();
    flameBuffer = gl.createBuffer();
    if (!caveBuffer || !rootBuffer || !dynamicBuffer || !propBuffer || !particleBuffer || !flameBuffer) {
      throw new Error("Unable to allocate geometry.");
    }
    locations = {
      position: gl.getAttribLocation(program, "a_position"),
      normal: gl.getAttribLocation(program, "a_normal"),
      viewProjection: gl.getUniformLocation(program, "u_viewProjection"),
      eye: gl.getUniformLocation(program, "u_eye"),
      root: gl.getUniformLocation(program, "u_root"),
      marks: gl.getUniformLocation(program, "u_marks[0]"),
      heatA: gl.getUniformLocation(program, "u_heatA"),
      heatB: gl.getUniformLocation(program, "u_heatB"),
      fire: gl.getUniformLocation(program, "u_fire")
    };
    if (locations.position < 0 || locations.normal < 0 || !locations.viewProjection
      || !locations.eye || !locations.root || !locations.marks || !locations.heatA || !locations.heatB || !locations.fire) {
      throw new Error("Shader inputs are unavailable.");
    }
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0.045, 0.13, 0.105, 1);
    gl.enableVertexAttribArray(locations.position);
    gl.enableVertexAttribArray(locations.normal);
    gl.bindBuffer(gl.ARRAY_BUFFER, caveBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(caveVertices), gl.STATIC_DRAW);
    uploadRoots();
    uploadProps();
    const particleVertex = shader(gl.VERTEX_SHADER, particleVertexSource);
    const particleFragment = shader(gl.FRAGMENT_SHADER, particleFragmentSource);
    particleProgram = gl.createProgram();
    if (!particleProgram) throw new Error("Unable to create particle program.");
    gl.attachShader(particleProgram, particleVertex);
    gl.attachShader(particleProgram, particleFragment);
    gl.linkProgram(particleProgram);
    gl.deleteShader(particleVertex);
    gl.deleteShader(particleFragment);
    if (!gl.getProgramParameter(particleProgram, gl.LINK_STATUS)) {
      throw new Error(`Particle shader linking failed: ${gl.getProgramInfoLog(particleProgram)}`);
    }
    particleLocations = {
      position: gl.getAttribLocation(particleProgram, "a_position"),
      viewProjection: gl.getUniformLocation(particleProgram, "u_viewProjection"),
      time: gl.getUniformLocation(particleProgram, "u_time"),
      motion: gl.getUniformLocation(particleProgram, "u_motion"),
      focus: gl.getUniformLocation(particleProgram, "u_focus"),
      aspect: gl.getUniformLocation(particleProgram, "u_aspect"),
      response: gl.getUniformLocation(particleProgram, "u_response"),
      pattern: gl.getUniformLocation(particleProgram, "u_pattern"),
      reaction: gl.getUniformLocation(particleProgram, "u_reaction"),
      wakes: gl.getUniformLocation(particleProgram, "u_wakes[0]"),
      flame: gl.getUniformLocation(particleProgram, "u_flame")
    };
    if (particleLocations.position < 0 || !particleLocations.viewProjection || !particleLocations.time
      || !particleLocations.motion || !particleLocations.focus || !particleLocations.aspect
      || !particleLocations.response || !particleLocations.pattern || !particleLocations.reaction
      || !particleLocations.wakes || !particleLocations.flame) {
      throw new Error("Particle shader inputs are unavailable.");
    }
    const dust = [];
    for (let i = 0; i < pollenCount; i++) {
      const random = (n) => {
        const value = Math.sin(i * 41.3 + n * 79.7) * 43758.5453;
        return value - Math.floor(value);
      };
      dust.push((random(1) - 0.5) * 7, (random(2) - 0.5) * 4.5, 1.5 + random(3) * 17);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, particleBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(dust), gl.STATIC_DRAW);
    const flames = [];
    for (let i = 0; i < 80; i++) {
      const angle = i * 2.4;
      const radius = 0.04 + (i % 9) * 0.025;
      flames.push(hearthOrigin[0] + Math.cos(angle) * radius, hearthOrigin[1] + 0.12,
        hearthOrigin[2] + Math.sin(angle) * radius);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, flameBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(flames), gl.STATIC_DRAW);
    fallback.hidden = true;
    status.textContent = "";
  } catch (error) {
    console.error("Unable to start 3D rendering.", error);
    program = null;
    fallback.hidden = false;
    fallbackContext = fallback.getContext("2d");
    status.textContent = fallbackContext
      ? "3D rendering unavailable. Showing a simplified view."
      : "This browser cannot render the scene.";
  }
}

function pushVertex(out, position, normal) {
  out.push(...position, ...normal);
}

function caveRadius(angle, z) {
  return 1 + 0.08 * Math.sin(z * 0.64 + angle * 3)
    + 0.06 * Math.sin(z * 1.15 - angle * 5)
    + 0.035 * Math.sin(z * 2.6 + angle * 9);
}

function cavePoint(angle, z) {
  const r = caveRadius(angle, z);
  return [Math.cos(angle) * 4.1 * r, Math.sin(angle) * 3.0 * r, z];
}

function groundPoint(angle, z) {
  const point = cavePoint(angle, z);
  point[1] += 0.08;
  return point;
}

const chairOrigin = groundPoint(-1.10, 7.8);
const hearthOrigin = groundPoint(-1.43, 7.0);
const woodOrigin = groundPoint(-1.62, 6.6);

function addSpire(out, center, height, radius) {
  const sides = 10;
  const rings = 6;
  const sample = (ring, side) => {
    const t = ring / rings;
    const angle = side * Math.PI * 2 / sides;
    const irregularity = 1 + 0.18 * Math.sin(angle * 3 + center[2])
      + 0.10 * Math.sin(angle * 5 - t * 5 + center[0]);
    const taper = Math.pow(1 - t, 0.75) * (1 + 0.12 * Math.sin(t * 13 + center[2]));
    const r = radius * irregularity * taper;
    return {
      p: [
        center[0] + Math.cos(angle) * r + Math.sin(center[2]) * 0.16 * t * t,
        center[1] + height * t,
        center[2] + Math.sin(angle) * r * 0.8 + Math.cos(center[0]) * 0.12 * t * t
      ],
      n: normalize([Math.cos(angle), radius / height * 0.55, Math.sin(angle)])
    };
  };
  for (let ring = 0; ring < rings; ring++) {
    for (let side = 0; side < sides; side++) {
      const a = sample(ring, side);
      const b = sample(ring, side + 1);
      const c = sample(ring + 1, side);
      const d = sample(ring + 1, side + 1);
      for (const vertex of [a, c, b, b, c, d]) pushVertex(out, vertex.p, vertex.n);
    }
  }
}

function buildCave() {
  caveVertices = [];
  const rings = 68;
  const sides = 64;
  for (let z = 0; z < rings; z++) {
    const z0 = -1 + z * 0.31;
    const z1 = z0 + 0.31;
    for (let s = 0; s < sides; s++) {
      const a0 = s * Math.PI * 2 / sides;
      const a1 = (s + 1) * Math.PI * 2 / sides;
      const p00 = cavePoint(a0, z0);
      const p01 = cavePoint(a1, z0);
      const p10 = cavePoint(a0, z1);
      const p11 = cavePoint(a1, z1);
      const n0 = normalize([-Math.cos(a0), -Math.sin(a0), 0]);
      const n1 = normalize([-Math.cos(a1), -Math.sin(a1), 0]);
      for (const [p, n] of [[p00, n0], [p10, n0], [p01, n1], [p01, n1], [p10, n0], [p11, n1]]) {
        pushVertex(caveVertices, p, n);
      }
    }
  }
  for (let i = 0; i < 35; i++) {
    const z = 2.8 + i * 0.43 + 0.23 * Math.sin(i * 2.3);
    const x = Math.sin(i * 7.3) * 3.1;
    const side = i % 3 === 0 ? -1 : 1;
    const angle = side * Math.acos(x / 4.1);
    const center = cavePoint(angle, z);
    center[1] += side * 0.16;
    addSpire(caveVertices, center, -side * (0.35 + (i % 7) * 0.14), 0.13 + (i % 5) * 0.045);
  }
}

function bezier(a, b, c, d, t) {
  const s = 1 - t;
  return add(add(scale(a, s * s * s), scale(b, 3 * s * s * t)),
    add(scale(c, 3 * s * t * t), scale(d, t * t * t)));
}

function seedFoundation() {
  baseSegments = [];
  segments = [];
  points = [];
  marks = [];
  interactions = 0;
  pollenFocus = [0, 0];
  pollenHover = false;
  pollenImpulse = -Infinity;
  pollenWakes = [];
  lastPollenPointer = null;
  lastPollenWake = -Infinity;
  woodRemaining = 2;
  woodPlaced = 0;
  carryingWood = false;
  fireLit = false;
  yaw = 0;
  pitch = 0;
  eye = [0, -0.5, 0.2];
  const arches = [
    [[-3.8, -2.5, 3.4], [-3.4, 1.8, 4.1], [-0.8, 3.1, 6.2], [2.8, 2.0, 9.0]],
    [[3.8, -2.5, 6.6], [3.2, 1.3, 5.4], [1.6, 2.8, 7.3], [-3.0, 2.4, 10.2]],
    [[-3.7, -2.5, 11.0], [-3.3, 1.6, 11.0], [-0.8, 2.9, 12.6], [3.7, -2.0, 15.5]]
  ];
  arches.forEach((arch, archIndex) => {
    let previous = bezier(...arch, 0);
    points.push({ p: previous, grown: false, availableAt: 0 });
    for (let i = 1; i <= 36; i++) {
      const t = i / 36;
      const p = bezier(...arch, t);
      p[2] += Math.sin(t * 19 + archIndex) * 0.08;
      baseSegments.push({ from: previous, to: p, radius: 0.16 - t * 0.07, start: 0, duration: 0 });
      points.push({ p, grown: false, availableAt: 0 });
      if (i % 6 === 0 && i < 32) {
        let twig = p;
        const side = i % 12 ? 1 : -1;
        for (let j = 0; j < 8; j++) {
          const next = add(twig, [side * (0.09 + j * 0.01), 0.12 - j * 0.025,
            Math.sin(i + archIndex * 3 + j * 0.4) * 0.065]);
          baseSegments.push({ from: twig, to: next, radius: 0.047 - j * 0.004, start: 0, duration: 0 });
          if (j === 4) {
            const fork = add(next, [side * 0.25, 0.19, 0.09]);
            baseSegments.push({ from: next, to: fork, radius: 0.018, start: 0, duration: 0 });
          }
          twig = next;
        }
      }
      previous = p;
    }
  });
  scene.dataset.state = "ready";
  scene.dataset.interactions = "0";
  scene.dataset.segments = "0";
  scene.dataset.traces = "0";
  scene.dataset.camera = "0.00,0.00,0.20";
  delete scene.dataset.origin;
  resetButton.disabled = true;
  announcement.textContent = "";
  status.textContent = program ? "" : fallbackContext ? "3D rendering unavailable. Showing a simplified view." : "";
  if (program) uploadRoots();
  updateProps();
  queueDraw();
}

function tube(out, from, to, radius) {
  const axis = normalize(sub(to, from));
  if (length(sub(to, from)) < 0.0001) return;
  const helper = Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const a = normalize(cross(axis, helper));
  const b = normalize(cross(axis, a));
  const sides = 7;
  for (let i = 0; i < sides; i++) {
    const angle0 = i * Math.PI * 2 / sides;
    const angle1 = (i + 1) * Math.PI * 2 / sides;
    const n0 = add(scale(a, Math.cos(angle0)), scale(b, Math.sin(angle0)));
    const n1 = add(scale(a, Math.cos(angle1)), scale(b, Math.sin(angle1)));
    const p0 = add(from, scale(n0, radius));
    const p1 = add(from, scale(n1, radius));
    const p2 = add(to, scale(n0, radius * 0.94));
    const p3 = add(to, scale(n1, radius * 0.94));
    for (const [p, n] of [[p0, n0], [p2, n0], [p1, n1], [p1, n1], [p2, n0], [p3, n1]]) {
      pushVertex(out, p, n);
    }
  }
}

function makeRootGeometry(list, now) {
  const out = [];
  for (const segment of list) {
    const progress = segment.duration ? clamp((now - segment.start) / segment.duration, 0, 1) : 1;
    if (progress > 0) tube(out, segment.from, mix(segment.from, segment.to, progress), segment.radius);
  }
  return out;
}

function uploadRoots() {
  if (!gl || !program || !rootBuffer) return;
  const geometry = new Float32Array(makeRootGeometry(baseSegments, 0));
  gl.bindBuffer(gl.ARRAY_BUFFER, rootBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, geometry, gl.STATIC_DRAW);
  rootVertexCount = geometry.length / 6;
}

function updateProps() {
  propSegments = [];
  const segment = (origin, from, to, radius) => propSegments.push({
    from: add(origin, from), to: add(origin, to), radius, start: 0, duration: 0
  });
  for (const x of [-0.38, 0.38]) {
    for (const z of [-0.3, 0.3]) {
      segment(chairOrigin, [x, 0, z], [x, 0.58, z], 0.055);
    }
    segment(chairOrigin, [x, 0.58, 0.3], [x * 1.06, 1.35, 0.42], 0.065);
    segment(chairOrigin, [x, 0.58, -0.32], [x, 0.58, 0.32], 0.06);
  }
  for (const z of [-0.26, -0.08, 0.10, 0.28]) {
    segment(chairOrigin, [-0.4, 0.6, z], [0.4, 0.6, z], 0.055);
  }
  for (const y of [0.83, 1.08, 1.3]) {
    segment(chairOrigin, [-0.4, y, 0.36], [0.4, y, 0.36], 0.05);
  }
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI * 2 / 16;
    const b = (i + 1) * Math.PI * 2 / 16;
    segment(hearthOrigin, [Math.cos(a) * 0.42, 0.04, Math.sin(a) * 0.42],
      [Math.cos(b) * 0.42, 0.04, Math.sin(b) * 0.42], 0.045);
  }
  for (let i = 0; i < woodRemaining; i++) {
    segment(woodOrigin, [-0.3, 0.08 + i * 0.1, -0.1], [0.3, 0.12 + i * 0.1, 0.13], 0.065);
  }
  for (let i = 0; i < woodPlaced; i++) {
    const direction = i ? -1 : 1;
    segment(hearthOrigin, [-0.27, 0.12 + i * 0.08, -0.18 * direction],
      [0.27, 0.14 + i * 0.08, 0.18 * direction], 0.065);
  }
  woodButton.hidden = woodRemaining === 0;
  carriedWood.hidden = !carryingWood;
  hearthButton.dataset.ready = String(woodPlaced === 2 && !fireLit);
  hearthButton.setAttribute("aria-label", fireLit ? "A small fire"
    : woodPlaced === 2 ? "A hollow with wood and a glowing mote" : "A hollow in the ground");
  scene.dataset.fire = fireLit ? "lit" : carryingWood ? "carrying" : woodPlaced ? "wood" : "empty";
  uploadProps();
  queueDraw();
}

function uploadProps() {
  if (!gl || !program || !propBuffer) return;
  const geometry = new Float32Array(makeRootGeometry(propSegments, 0));
  gl.bindBuffer(gl.ARRAY_BUFFER, propBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, geometry, gl.STATIC_DRAW);
  propVertexCount = geometry.length / 6;
}

function perspective(aspect) {
  const f = 1 / Math.tan(Math.PI / 6);
  const near = 0.08;
  const far = 50;
  return new Float32Array([
    f / aspect, 0, 0, 0, 0, f, 0, 0,
    0, 0, (far + near) / (near - far), -1,
    0, 0, 2 * far * near / (near - far), 0
  ]);
}

function cameraBasis() {
  const forward = normalize([Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)]);
  const right = normalize([Math.cos(yaw), 0, -Math.sin(yaw)]);
  return { forward, right, up: normalize(cross(forward, right)) };
}

function viewMatrix() {
  const { forward, right, up } = cameraBasis();
  return new Float32Array([
    right[0], up[0], -forward[0], 0,
    right[1], up[1], -forward[1], 0,
    right[2], up[2], -forward[2], 0,
    -dot(right, eye), -dot(up, eye), dot(forward, eye), 1
  ]);
}

function multiply(a, b) {
  const out = new Float32Array(16);
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 4; row++) {
      for (let k = 0; k < 4; k++) out[column * 4 + row] += a[k * 4 + row] * b[column * 4 + k];
    }
  }
  return out;
}

function rayFor(point) {
  const { forward, right, up } = cameraBasis();
  const x = (point.x * 2 - 1) * (width / height) * Math.tan(Math.PI / 6);
  const y = (1 - point.y * 2) * Math.tan(Math.PI / 6);
  return normalize(add(add(forward, scale(right, x)), scale(up, y)));
}

function wallPoint(point) {
  const ray = rayFor(point);
  let position = add(eye, scale(ray, 14));
  for (let t = 0.4; t <= 18; t += 0.12) {
    const p = add(eye, scale(ray, t));
    const angle = Math.atan2(p[1] / 3, p[0] / 4.1);
    const radial = Math.hypot(p[0] / 4.1, p[1] / 3);
    if (radial >= caveRadius(angle, p[2])) {
      position = add(eye, scale(ray, Math.max(0.4, t - 0.09)));
      break;
    }
  }
  return position;
}

function addGrowth(from, to, start, duration, radius) {
  segments.push({ from: from.p, to, start, duration, radius });
  const point = { p: to, grown: true, availableAt: start + duration };
  points.push(point);
  return point;
}

function growAt(screenPoint) {
  if (segments.length + 45 > 360) {
    status.textContent = "The study is full. Reset to continue.";
    announcement.textContent = status.textContent;
    return;
  }
  const now = performance.now();
  const target = wallPoint(screenPoint);
  const available = points.filter((point) => point.availableAt <= now);
  let current = available.reduce((nearest, point) =>
    length(sub(point.p, target)) < length(sub(nearest.p, target)) ? point : nearest);
  scene.dataset.origin = current.grown ? "growth" : "foundation";
  const start = current.p;
  const reach = length(sub(target, start));
  const count = clamp(Math.ceil(reach * 3), 9, 22);
  const duration = reducedMotion.matches ? 0 : 65;
  const seed = screenPoint.x * 19 + screenPoint.y * 31 + interactions * 2.7;
  const nearby = points.filter((point) => length(sub(point.p, target)) < 1).length;
  for (let i = 1; i <= count; i++) {
    const t = i / count;
    const position = mix(start, target, t);
    const sway = Math.sin(t * Math.PI) * (0.18 + Math.min(nearby, 8) * 0.025);
    position[0] += Math.sin(t * 8 + seed) * sway;
    position[1] += Math.cos(t * 7 + seed) * sway;
    const segmentStart = now + (i - 1) * duration;
    current = addGrowth(current, position, segmentStart, duration, 0.065 - t * 0.035);
    if (i % 5 === 0 && i < count - 2) {
      let twig = current;
      const side = i % 10 ? -1 : 1;
      for (let j = 1; j <= 4; j++) {
        const next = add(twig.p, [side * 0.10, 0.08 - j * 0.01, 0.045 * Math.sin(seed + j)]);
        twig = addGrowth(twig, next, segmentStart + j * duration, duration, 0.026 - j * 0.003);
      }
    }
  }
  const prior = marks.find((mark) => length(sub(mark.p, target)) < 0.7);
  if (prior) {
    prior.strength = Math.min(1, prior.strength + 0.25);
    prior.time = now;
  } else {
    if (marks.length === 8) marks.shift();
    marks.push({ p: target, strength: 0.7, time: now });
  }
  interactions += 1;
  pollenFocus = [screenPoint.x * 2 - 1, 1 - screenPoint.y * 2];
  pollenImpulse = now;
  if (soundEnabled && interactions % 2 === 1) playPollenNote(screenPoint);
  scene.dataset.interactions = String(interactions);
  scene.dataset.segments = String(segments.length);
  scene.dataset.state = reducedMotion.matches ? "settled" : "growing";
  resetButton.disabled = false;
  announcement.textContent = `The foundation changed. ${interactions} ${interactions === 1 ? "touch" : "touches"}.`;
  queueDraw();
}

function drawBuffer(buffer, count) {
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.vertexAttribPointer(locations.position, 3, gl.FLOAT, false, 24, 0);
  gl.vertexAttribPointer(locations.normal, 3, gl.FLOAT, false, 24, 12);
  gl.drawArrays(gl.TRIANGLES, 0, count);
}

function project(point) {
  const relative = sub(point, eye);
  const { forward, right, up } = cameraBasis();
  const depth = dot(relative, forward);
  if (depth <= 0.08) return null;
  const f = 1 / Math.tan(Math.PI / 6);
  return [
    width * (0.5 + dot(relative, right) * f / (depth * width / height) * 0.5),
    height * (0.5 - dot(relative, up) * f / depth * 0.5)
  ];
}

function updateObjectControls() {
  for (const [button, point] of [
    [woodButton, add(woodOrigin, [0, 0.18, 0])],
    [hearthButton, add(hearthOrigin, [0, 0.2, 0])]
  ]) {
    const position = project(point);
    const visible = position && position[0] >= 0 && position[0] <= width
      && position[1] >= 0 && position[1] <= height;
    button.classList.toggle("is-offscreen", !visible);
    button.disabled = !program && !fallbackContext;
    if (visible) {
      button.style.left = `${position[0]}px`;
      button.style.top = `${position[1]}px`;
    }
  }
}

function drawFallback(now) {
  if (!fallbackContext) return;
  const ctx = fallbackContext;
  const gradient = ctx.createRadialGradient(width * 0.5, height * 0.45, 0, width * 0.5, height * 0.5, width * 0.7);
  gradient.addColorStop(0, "#425b40");
  gradient.addColorStop(1, "#171b14");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  for (const segment of [...baseSegments, ...propSegments, ...segments]) {
    const progress = segment.duration ? clamp((now - segment.start) / segment.duration, 0, 1) : 1;
    const a = project(segment.from);
    const b = project(mix(segment.from, segment.to, progress));
    if (!a || !b || progress <= 0) continue;
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.lineWidth = Math.max(1, segment.radius * 15);
    ctx.strokeStyle = "#b5a475";
    ctx.stroke();
  }
  if (fireLit) {
    const position = project(add(hearthOrigin, [0, 0.45, 0]));
    if (position) {
      const glow = ctx.createRadialGradient(position[0], position[1], 0, position[0], position[1], 28);
      glow.addColorStop(0, "#ffe09a");
      glow.addColorStop(0.35, "#e9702a");
      glow.addColorStop(1, "rgba(233, 112, 42, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(position[0], position[1], 28, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function draw(now) {
  frame = 0;
  updateObjectControls();
  const growing = segments.some((segment) => segment.duration && now < segment.start + segment.duration);
  const active = marks.filter((mark) => !reducedMotion.matches && now - mark.time < 6000);
  scene.dataset.traces = String(active.length);
  if (interactions) scene.dataset.state = growing ? "growing" : "settled";
  if (gl && program && !gl.isContextLost()) {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(program);
    gl.uniformMatrix4fv(locations.viewProjection, false, multiply(perspective(width / height), viewMatrix()));
    gl.uniform3fv(locations.eye, eye);
    const markData = new Float32Array(32);
    const heatData = new Float32Array(8);
    marks.forEach((mark, i) => {
      markData.set([...mark.p, mark.strength], i * 4);
      heatData[i] = reducedMotion.matches ? 0 : Math.max(0, 1 - (now - mark.time) / 6000);
    });
    gl.uniform4fv(locations.marks, markData);
    gl.uniform4fv(locations.heatA, heatData.subarray(0, 4));
    gl.uniform4fv(locations.heatB, heatData.subarray(4, 8));
    gl.uniform4f(locations.fire, hearthOrigin[0], hearthOrigin[1], hearthOrigin[2], fireLit ? 1 : 0);
    gl.uniform1f(locations.root, 0);
    drawBuffer(caveBuffer, caveVertices.length / 6);
    gl.uniform1f(locations.root, 1);
    drawBuffer(rootBuffer, rootVertexCount);
    drawBuffer(propBuffer, propVertexCount);
    const dynamic = new Float32Array(makeRootGeometry(segments, now));
    gl.bindBuffer(gl.ARRAY_BUFFER, dynamicBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, dynamic, gl.DYNAMIC_DRAW);
    gl.uniform1f(locations.root, 2);
    drawBuffer(dynamicBuffer, dynamic.length / 6);
    gl.useProgram(particleProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, particleBuffer);
    gl.enableVertexAttribArray(particleLocations.position);
    gl.vertexAttribPointer(particleLocations.position, 3, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(particleLocations.viewProjection, false, multiply(perspective(width / height), viewMatrix()));
    gl.uniform1f(particleLocations.time, now);
    gl.uniform1f(particleLocations.motion, reducedMotion.matches ? 0 : 1);
    const impulse = reducedMotion.matches
      ? (interactions ? 1 : 0)
      : Math.max(0, 1 - (now - pollenImpulse) / 1800);
    gl.uniform2fv(particleLocations.focus, pollenFocus);
    gl.uniform1f(particleLocations.aspect, width / height);
    gl.uniform1f(particleLocations.response, Math.max(pollenHover && !reducedMotion.matches ? 0.7 : 0, impulse));
    gl.uniform1f(particleLocations.pattern, interactions % 2);
    gl.uniform1f(particleLocations.reaction, impulse > 0 ? (interactions % 2 ? 3 : 4)
      : drag && drag.moved ? 2 : pollenHover ? 1 : 0);
    gl.uniform1f(particleLocations.flame, 0);
    pollenWakes = pollenWakes.filter((wake) => !reducedMotion.matches && now - wake.time < 2200);
    const wakeData = new Float32Array(16);
    pollenWakes.forEach((wake, i) => {
      wakeData.set([wake.x, wake.y, clamp(1 - (now - wake.time) / 2200, 0, 1), wake.speed], i * 4);
    });
    gl.uniform4fv(particleLocations.wakes, wakeData);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
    gl.drawArrays(gl.POINTS, 0, pollenCount);
    if (fireLit) {
      gl.bindBuffer(gl.ARRAY_BUFFER, flameBuffer);
      gl.vertexAttribPointer(particleLocations.position, 3, gl.FLOAT, false, 0, 0);
      gl.uniform1f(particleLocations.flame, 1);
      gl.drawArrays(gl.POINTS, 0, 80);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  } else {
    drawFallback(now);
  }
  if (!document.hidden && (growing || active.length || (program && !reducedMotion.matches))) queueDraw();
}

function queueDraw() {
  if (!frame) frame = requestAnimationFrame(draw);
}

function resize() {
  const bounds = scene.getBoundingClientRect();
  width = bounds.width;
  height = bounds.height;
  const ratio = Math.min(window.devicePixelRatio || 1, 1.25, Math.sqrt(600000 / (width * height)));
  for (const target of [canvas, fallback]) {
    target.width = Math.round(width * ratio);
    target.height = Math.round(height * ratio);
  }
  if (fallbackContext) fallbackContext.setTransform(ratio, 0, 0, ratio, 0, 0);
  queueDraw();
}

function updateCamera() {
  scene.dataset.camera = `${yaw.toFixed(2)},${pitch.toFixed(2)},${eye[2].toFixed(2)}`;
  resetButton.disabled = interactions === 0 && yaw === 0 && pitch === 0 && eye[0] === 0 && eye[2] === 0.2
    && woodRemaining === 2 && woodPlaced === 0 && !carryingWood && !fireLit;
  queueDraw();
}

function move(distance) {
  const forward = cameraBasis().forward;
  eye[2] = clamp(eye[2] + forward[2] * distance, -0.2, 8);
  eye[0] = clamp(eye[0] + forward[0] * distance, -2, 2);
  updateCamera();
}

function reportSoundError(error) {
  console.error("Pollen sound unavailable.", error);
  soundEnabled = false;
  soundButton.setAttribute("aria-pressed", "false");
  soundButton.textContent = "SOUND OFF";
  soundStatus.textContent = "Pollen sound is unavailable.";
}

function playPollenNote(point) {
  if (!soundEnabled || !audioContext) return;
  if (audioContext.state !== "running") {
    audioContext.resume().then(() => {
      if (audioContext.state === "running") playPollenNote(point);
      else reportSoundError(new Error("Audio context did not resume."));
    }).catch(reportSoundError);
    return;
  }
  try {
    const notes = [220, 246.94, 293.66, 329.63, 369.99, 440];
    const oscillator = audioContext.createOscillator();
    const envelope = audioContext.createGain();
    const start = audioContext.currentTime;
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(notes[Math.min(notes.length - 1, Math.floor(point.x * notes.length))], start);
    envelope.gain.setValueAtTime(0.001, start);
    envelope.gain.exponentialRampToValueAtTime(0.12, start + 0.04);
    envelope.gain.exponentialRampToValueAtTime(0.001, start + 0.65);
    oscillator.connect(envelope);
    envelope.connect(soundGain);
    oscillator.start(start);
    oscillator.stop(start + 0.66);
  } catch (error) {
    reportSoundError(error);
  }
}

soundButton.addEventListener("click", async () => {
  soundButton.disabled = true;
  try {
    if (soundEnabled) {
      soundGain.gain.setValueAtTime(0, audioContext.currentTime);
      soundEnabled = false;
    } else {
      if (!audioContext || audioContext.state === "closed") {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) throw new Error("Web Audio is not supported.");
        audioContext = new AudioContext();
        soundGain = audioContext.createGain();
        soundGain.connect(audioContext.destination);
      }
      if (audioContext.state !== "running") await audioContext.resume();
      if (audioContext.state !== "running") throw new Error("Audio context did not resume.");
      soundGain.gain.setValueAtTime(0.13, audioContext.currentTime);
      soundEnabled = true;
    }
    soundButton.setAttribute("aria-pressed", String(soundEnabled));
    soundButton.textContent = soundEnabled ? "SOUND ON" : "SOUND OFF";
    soundStatus.textContent = "";
  } catch (error) {
    reportSoundError(error);
  } finally {
    soundButton.disabled = false;
  }
});

for (const button of [woodButton, hearthButton]) {
  button.addEventListener("pointerdown", (event) => event.stopPropagation());
  button.addEventListener("pointerup", (event) => event.stopPropagation());
}

woodButton.addEventListener("click", (event) => {
  if (carryingWood) {
    announcement.textContent = "You are already holding a piece of wood.";
    return;
  }
  woodRemaining -= 1;
  carryingWood = true;
  announcement.textContent = "You pick up a piece of loose wood.";
  updateProps();
  updateCamera();
  if (event.detail === 0) hearthButton.focus({ preventScroll: true });
});

hearthButton.addEventListener("click", () => {
  if (fireLit) {
    announcement.textContent = "The small fire is burning.";
  } else if (carryingWood) {
    carryingWood = false;
    woodPlaced += 1;
    announcement.textContent = woodPlaced === 2
      ? "The wood rests in the hollow. A small mote glows between the pieces."
      : "You place the wood in the hollow.";
    updateProps();
    updateCamera();
  } else if (woodPlaced === 2) {
    fireLit = true;
    announcement.textContent = "The glowing mote catches. A small fire lights the chamber.";
    updateProps();
    updateCamera();
  } else {
    announcement.textContent = woodPlaced ? "A piece of wood rests in the hollow." : "A hollow in the ground.";
  }
});

scene.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || (!program && !fallbackContext)) return;
  drag = { x: event.clientX, y: event.clientY, lastX: event.clientX, lastY: event.clientY, moved: false };
  scene.setPointerCapture(event.pointerId);
  scene.focus({ preventScroll: true });
});

scene.addEventListener("pointermove", (event) => {
  if (!reducedMotion.matches && (event.pointerType === "mouse" || event.pointerType === "pen" || drag)) {
    const bounds = scene.getBoundingClientRect();
    const focus = [
      clamp((event.clientX - bounds.left) / bounds.width, 0, 1) * 2 - 1,
      1 - clamp((event.clientY - bounds.top) / bounds.height, 0, 1) * 2
    ];
    const now = performance.now();
    if (lastPollenPointer) {
      const distance = Math.hypot((focus[0] - lastPollenPointer.x) * bounds.width / bounds.height,
        focus[1] - lastPollenPointer.y);
      if (distance > 0.015 && now - lastPollenWake >= 100) {
        const speed = clamp(distance * 240 / Math.max(16, now - lastPollenPointer.time), 0, 1);
        pollenWakes.push({ x: lastPollenPointer.x, y: lastPollenPointer.y, speed, time: now });
        if (pollenWakes.length > 4) pollenWakes.shift();
        lastPollenWake = now;
      }
    }
    lastPollenPointer = { x: focus[0], y: focus[1], time: now };
    pollenFocus = focus;
    pollenHover = true;
    queueDraw();
  }
  if (!drag) return;
  if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 6) drag.moved = true;
  if (drag.moved) {
    yaw = clamp(yaw - (event.clientX - drag.lastX) * 0.003, -1.1, 1.1);
    pitch = clamp(pitch + (event.clientY - drag.lastY) * 0.003, -0.65, 0.65);
    updateCamera();
  }
  drag.lastX = event.clientX;
  drag.lastY = event.clientY;
});

scene.addEventListener("pointerup", (event) => {
  if (!drag) return;
  if (!drag.moved) {
    const bounds = scene.getBoundingClientRect();
    growAt({ x: clamp((event.clientX - bounds.left) / bounds.width, 0, 1),
      y: clamp((event.clientY - bounds.top) / bounds.height, 0, 1) });
  }
  drag = null;
  if (event.pointerType === "touch") {
    pollenHover = false;
    lastPollenPointer = null;
  }
});
scene.addEventListener("pointerleave", () => { pollenHover = false; lastPollenPointer = null; queueDraw(); });
scene.addEventListener("pointercancel", () => { drag = null; pollenHover = false; lastPollenPointer = null; queueDraw(); });

scene.addEventListener("keydown", (event) => {
  if (event.target !== scene) return;
  if (!program && !fallbackContext) return;
  if (event.key === "ArrowLeft") yaw = clamp(yaw - 0.09, -1.1, 1.1);
  else if (event.key === "ArrowRight") yaw = clamp(yaw + 0.09, -1.1, 1.1);
  else if (event.key === "ArrowUp") pitch = clamp(pitch + 0.07, -0.65, 0.65);
  else if (event.key === "ArrowDown") pitch = clamp(pitch - 0.07, -0.65, 0.65);
  else if (event.key.toLowerCase() === "w") move(0.5);
  else if (event.key.toLowerCase() === "s") move(-0.5);
  else if (event.key === "Enter" || event.key === " ") growAt({ x: 0.5, y: 0.5 });
  else return;
  event.preventDefault();
  updateCamera();
});

document.querySelector("[data-forward]").addEventListener("click", () => move(0.7));
document.querySelector("[data-back]").addEventListener("click", () => move(-0.7));
resetButton.addEventListener("click", seedFoundation);
reducedMotion.addEventListener("change", () => {
  if (reducedMotion.matches) {
    for (const segment of segments) segment.duration = 0;
    for (const point of points) point.availableAt = 0;
    pollenWakes = [];
    lastPollenPointer = null;
  }
  queueDraw();
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) queueDraw();
});
canvas.addEventListener("webglcontextlost", (event) => {
  event.preventDefault();
  program = null;
  fallback.hidden = false;
  fallbackContext = fallback.getContext("2d");
  status.textContent = "3D graphics context lost. Showing a simplified view.";
  resize();
});
canvas.addEventListener("webglcontextrestored", () => {
  initRenderer();
  queueDraw();
});

buildCave();
seedFoundation();
initRenderer();
if ("ResizeObserver" in window) {
  new ResizeObserver(resize).observe(scene);
} else {
  window.addEventListener("resize", resize, { passive: true });
}
resize();
