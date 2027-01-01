(function (root) {
  'use strict';
  const phases = ['dormant', 'partial', 'discharge', 'withdrawing'];
  class CheckpointError extends Error {}
  function step(state, candidate, dt, supply) {
    if (![candidate.distance, candidate.orientation, dt, supply].every(Number.isFinite) ||
        candidate.distance < 0 || candidate.orientation < 0 || candidate.orientation > 1 || dt <= 0 || supply < 0) {
      throw new RangeError('Invalid charge input.');
    }
    state.cooldown = Math.max(0, state.cooldown - dt);
    state.charge = Math.min(1, Math.max(0, state.charge + (supply - .025 * state.charge) * dt));
    const before = state.charge;
    if (candidate.target !== state.target) {
      state.development *= .35;
      state.target = candidate.target;
    }
    const suitability = Math.max(0, 1 - candidate.distance / 1.2) * candidate.orientation;
    if (state.cooldown === 0 && state.charge >= .25 && suitability >= .15) {
      state.development = Math.min(.98, state.development + suitability * state.charge * 2.4 * dt);
    } else {
      state.development = Math.max(0, state.development - .65 * dt);
    }
    const developed = state.development;
    let released = 0;
    let phase;
    if (state.cooldown === 0 && state.charge >= .9 && candidate.distance <= .45 &&
        candidate.orientation >= .8 && state.development >= .92) {
      released = .7 * state.charge;
      state.charge -= released;
      state.development = 0;
      state.cooldown = .3;
      phase = 'discharge';
    } else {
      phase = state.development > .03 && suitability >= .15 ? 'partial' : 'dormant';
    }
    return {phase, before, after: state.charge, developed, released, suitability};
  }
  function validateCheckpoint(value, data) {
    const fail = message => { throw new CheckpointError(message); };
    if (!value || value.schema_version !== 1 || value.model_sha256 !== data.initial.model_sha256) {
      fail('Checkpoint schema or charge-model source does not match this study.');
    }
    if (!Number.isInteger(value.last_frame) || value.last_frame < 0 || value.last_frame > data.frames) {
      fail(`This viewer has geometry only for frames 1–${data.frames}. Use Python for later segments.`);
    }
    if (value.dt !== 1 / data.fps || !Array.isArray(value.supplies) || value.supplies.length !== 6 ||
        value.supplies.some((supply, i) => supply !== data.initial.supplies[i])) {
      fail('Checkpoint timestep or supplies do not match.');
    }
    if (!Array.isArray(value.vertices) || value.vertices.length !== 6) fail('Expected six vertex states.');
    value.vertices.forEach((state, i) => {
      if (!state || state.vertex !== i || ![state.charge, state.development, state.cooldown].every(Number.isFinite) ||
          state.charge < 0 || state.charge > 1 || state.development < 0 || state.development > .98 ||
          state.cooldown < 0 || state.cooldown > .3 ||
          (state.target !== '' && !data.targets.includes(state.target))) {
        fail(`Invalid state or identity for vertex ${i}.`);
      }
    });
    return value.vertices.map(({charge, development, cooldown, target}) => ({charge, development, cooldown, target}));
  }
  function replay(value, data) {
    const states = validateCheckpoint(value, data);
    const rows = [];
    for (let frame = value.last_frame + 1; frame <= data.frames; frame++) {
      for (let vertex = 0; vertex < 6; vertex++) {
        const offset = ((frame - 1) * 6 + vertex) * data.rowSize;
        const source = data.rows.slice(offset, offset + 9);
        const state = states[vertex];
        const result = step(state, {distance: source[6], orientation: source[7], target: data.targets[source[8]]},
          value.dt, value.supplies[vertex]);
        const phase = phases.indexOf(result.phase);
        rows.push(...source, phase, result.before, result.after, result.developed, result.released,
          result.suitability, state.development, state.cooldown, data.targets.indexOf(state.target),
          phase === 0 && result.developed > .03 ? 3 : phase);
      }
    }
    return {start: value.last_frame, checkpoint: structuredClone(value), rows, states};
  }
  function makeCheckpoint(frame, states, data) {
    return {
      schema_version: 1, last_frame: frame, dt: 1 / data.fps,
      model_sha256: data.initial.model_sha256, supplies: [...data.initial.supplies],
      vertices: states.map((state, vertex) => ({vertex, ...state})),
    };
  }
  const api = {step, replay, validateCheckpoint, makeCheckpoint, phases, CheckpointError};
  root.ChargeModel = Object.freeze(api);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
