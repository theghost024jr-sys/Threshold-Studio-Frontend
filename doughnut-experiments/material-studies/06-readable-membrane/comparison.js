"use strict";

const data = globalThis.membraneComparisonData;
const byId = (id) => document.getElementById(id);
const condition = byId("condition");
const timeline = byId("timeline");
let index = 0;
let playing = false;
let timer;
let generation = 0;
let playback = 0;

function pause() {
  playing = false;
  playback++;
  clearTimeout(timer);
  byId("pause").disabled = true;
}

function controls() {
  const actual = condition.value === "actual";
  timeline.disabled = !actual;
  byId("play").disabled = !actual || playing;
  byId("pause").disabled = !playing;
  byId("previous").disabled = !actual || index === 0;
  byId("next").disabled = !actual || index === data.actual.length - 1;
}

function failure(error) {
  pause();
  generation++;
  byId("status").setAttribute("role", "alert");
  byId("status").textContent = `Cannot display requested comparison: ${error.message}`;
  byId("play").disabled = true;
  console.error(error);
}

function profile(record) {
  const points = record.section;
  const start = points[0].x;
  const width = points[points.length - 1].x - start;
  return points.map((point, at) =>
    `${at === 0 ? "M" : "L"}${24 + (point.x - start) / width * 592} ${110 - point.deflection * 120}`
  ).join(" ");
}

async function show() {
  const request = ++generation;
  const actual = condition.value === "actual";
  const record = actual ? data.actual[index] : data.cases.find((item) => item.id === condition.value);
  if (!record) throw new Error("Requested source record is unavailable.");
  timeline.value = String(index);
  byId("status").setAttribute("role", "status");
  byId("status").textContent = "Loading requested local render; previous readings remain attached to the previous image.";
  const image = new Image();
  image.src = record.image;
  try {
    await image.decode();
  } catch (error) {
    if (request !== generation) return;
    throw new Error(`Could not load ${record.image}: ${error.message}`);
  }
  if (request !== generation) return;
  const scene = byId("scene");
  scene.src = image.src;
  scene.dataset.frame = String(record.frame);
  scene.dataset.condition = actual ? "actual" : record.id;
  scene.alt = `${actual ? "Recorded history" : record.label}, source frame ${record.frame}`;
  byId("identity").textContent = `${actual ? "Study 05 history" : "Fixed-pose probe"} / frame ${record.frame} / vertex ${record.vertex}`;
  byId("caption").textContent = `${actual ? record.phase : record.label}. ${record.scope}.`;
  for (const [id, field] of [["charge", "charge"], ["pressure", "pressure"], ["mean-pressure", "mean_pressure"], ["deflection", "deflection"]]) {
    byId(id).textContent = record[field].toFixed(6);
  }
  byId("event").textContent = actual
    ? `Release by vertex 5 at this frame: ${record.released.toFixed(6)}.`
    : `Controlled probe time: ${record.elapsed.toFixed(2)} seconds; not a later recorded frame.`;
  byId("section").setAttribute("d", profile(record));
  byId("status").textContent = playing ? "Playing rendered samples, not real time." : "Ready. Image and readings share one source sample.";
  controls();
}

async function tick(run) {
  if (!playing || run !== playback) return;
  controls();
  await show();
  if (!playing || run !== playback) return;
  if (index === data.actual.length - 1) {
    pause();
    controls();
    byId("status").textContent = "Playback complete. Final recorded sample retained.";
    return;
  }
  timer = setTimeout(() => {
    index++;
    tick(run).catch(failure);
  }, 1000 / data.sample_rate);
}

async function initialize() {
  if (!data || !Array.isArray(data.actual) || !data.actual.length || !Array.isArray(data.cases)) {
    throw new Error("Local comparison-data.js is missing or incomplete.");
  }
  index = data.actual.findIndex((item) => item.frame === data.source_frame);
  if (index < 0) throw new Error("Selected discharge frame has no rendered record.");
  timeline.max = String(data.actual.length - 1);
  for (const record of data.cases) {
    const row = document.createElement("tr");
    const label = document.createElement("td");
    label.textContent = record.label;
    const charge = document.createElement("small");
    charge.textContent = `Q ${record.charge.toFixed(4)}`;
    label.append(charge);
    row.append(label);
    for (const field of ["pressure", "deflection"]) {
      const cell = document.createElement("td");
      cell.textContent = record[field].toFixed(4);
      row.append(cell);
    }
    byId("case-table").append(row);
  }
  const trace = data.pressure_off_trace;
  byId("relaxation").setAttribute("d", trace.map((point, at) =>
    `${at === 0 ? "M" : "L"}${24 + point.seconds * 592} ${110 - point.deflection * 120}`
  ).join(" "));
  byId("relaxation-reading").textContent = `Carried center flex: ${trace[0].deflection.toFixed(6)}. After 1 second with zero pressure: ${trace[trace.length - 1].deflection.toFixed(6)} scene units. This is a held-pose diagnostic, not a recorded discharge trajectory.`;
  condition.addEventListener("change", () => {
    pause();
    controls();
    show().catch(failure);
  });
  timeline.addEventListener("input", () => {
    pause();
    index = Number(timeline.value);
    controls();
    show().catch(failure);
  });
  for (const [button, shift] of [["previous", -1], ["next", 1]]) {
    byId(button).addEventListener("click", () => {
      pause();
      index += shift;
      controls();
      show().catch(failure);
    });
  }
  byId("pause").addEventListener("click", () => {
    pause();
    controls();
    byId("status").textContent = "Paused. Displayed sample retained.";
  });
  byId("play").addEventListener("click", () => {
    if (index === data.actual.length - 1) index = 0;
    playing = true;
    const run = ++playback;
    controls();
    tick(run).catch(failure);
  });
  await show();
}

initialize().catch(failure);
