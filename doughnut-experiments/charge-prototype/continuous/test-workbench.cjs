const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('./charge-model.js');
const model = globalThis.ChargeModel;
require('./workbench-data.js');
const data = globalThis.chargeStudyData;
const fresh = model.replay(data.initial, data);
assert.deepEqual(fresh.rows, data.rows, 'Browser model must match every Python-derived numeric field exactly');
for (const frame of [720, 1440]) {
  const saved = JSON.parse(fs.readFileSync(path.join(__dirname, `checkpoint-${String(frame).padStart(6,'0')}.json`)));
  const resumed = model.replay(saved, data);
  assert.deepEqual(resumed.rows, data.rows.slice(frame*6*data.rowSize), `Exact resume at ${frame}`);
  assert.deepEqual(model.makeCheckpoint(data.frames, resumed.states, data),
    JSON.parse(fs.readFileSync(path.join(__dirname, 'checkpoint-002160.json'))));
}
for (const mutation of [
  value => { value.model_sha256 = 'changed'; },
  value => { value.dt = 1/30; },
  value => { value.vertices[0].charge = Infinity; },
  value => { value.vertices[0].vertex = 1; },
  value => { value.vertices[0] = null; },
  value => { value.vertices[0].target = 'Unknown destination'; },
  value => { value.last_frame = 2161; },
]) {
  const invalid = structuredClone(data.initial);
  mutation(invalid);
  assert.throws(() => model.replay(invalid, data), model.CheckpointError);
}
const held = {...data.initial, vertices: data.initial.vertices.map(state => ({...state, charge: 1}))};
assert.notDeepEqual(model.replay(held, data).rows, fresh.rows, 'Changed incoming charge must change subsequent outcomes');
assert.equal(data.rows.length, data.frames*6*data.rowSize);
console.log('PASS: all 246,240 numeric fields match Python; exact checkpoint resumes; invalid imports rejected; changed state changes outcomes.');
