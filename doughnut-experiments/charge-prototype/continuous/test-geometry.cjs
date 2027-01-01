const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
require('./workbench-data.js');
require('./geometry-data.js');
require('./charge-model.js');
require('./geometry.js');
const data=globalThis.chargeStudyData,geometry=globalThis.ChargeGeometry;
const zero=[[0,0,0],[0,0,0],[0,0,0]];
function run(checkpoint,shifts) {
  const build=geometry.begin(checkpoint,shifts);
  for(const frame of build.steps)assert.ok(frame>checkpoint.last_frame);
  return build.run;
}
assert.deepEqual(geometry.closestPoint([.25,.25,1],[0,0,0,1,0,0,0,1,0]),[.25,.25,0]);
assert.deepEqual(geometry.closestPoint([2,0,0],[0,0,0,1,0,0,0,1,0]),[1,0,0]);
assert.deepEqual(geometry.closestPoint([-.5,.25,0],[0,0,0,1,0,0,0,1,0]),[0,.25,0]);
assert.deepEqual(geometry.closestPoint([.75,.75,0],[0,0,0,1,0,0,0,1,0]),[.5,.5,0]);
let maxGeometryError=0;
for(const reference of JSON.parse(fs.readFileSync(path.join(__dirname,'geometry-reference.json')))) {
  const actual=geometry.surfaceCandidate(reference.frame,reference.vertex,reference.target,reference.shift);
  actual.slice(0,4).forEach((value,index)=>{
    const error=Math.abs(value-reference.result[index]);maxGeometryError=Math.max(maxGeometryError,error);
    const tolerance=index===3?1e-6:2e-4;
    assert.ok(error<tolerance,`Translated surface differs from Blender: ${JSON.stringify(reference)}, field ${index}, error ${error}`);
  });
  assert.ok(reference.incident_orientations.some(value=>Math.abs(value-actual[4])<1e-5),
    `Orientation must use a nearest incident surface normal: ${JSON.stringify(reference)}, actual ${actual[4]}`);
}
const baseline=run(data.initial,zero);
assert.deepEqual(baseline.rows,data.rows,'Unchanged geometry must preserve every original field');
const shifted=run(data.initial,[[0,0,1.5],[0,0,0],[0,0,0]]);
assert.notDeepEqual(shifted.rows,baseline.rows,'Moving a frame must change calculated conditions');
const midStates=Array.from({length:6},(_,vertex)=>{
  const offset=((720-1)*6+vertex)*19;
  return {charge:shifted.rows[offset+11],development:shifted.rows[offset+15],
    cooldown:shifted.rows[offset+16],target:data.targets[shifted.rows[offset+17]]};
});
const middle=globalThis.ChargeModel.makeCheckpoint(720,midStates,data);
const restored=geometry.unpack(geometry.pack(middle,shifted.geometryOffsets));
assert.deepEqual(run(restored.checkpoint,restored.shifts).rows,shifted.rows.slice(720*6*19),
  'A geometry-aware checkpoint must reproduce every remaining shifted result');
const blocked=run(data.initial,[[0,0,5],[0,0,5],[0,0,5]]);
assert.equal(blocked.rows.filter((value,i)=>i%19===9&&value===2).length,0,'Far-away frames must not discharge');
assert.ok(blocked.states.every(state=>state.charge===1),'No discharge must permit accumulated charge');
const saved=globalThis.ChargeModel.makeCheckpoint(data.frames,shifted.states,data);
const wrapped=geometry.pack(saved,shifted.geometryOffsets);
assert.equal(wrapped.schema_version,2);
assert.deepEqual(geometry.unpack(wrapped),{checkpoint:saved,shifts:shifted.geometryOffsets});
assert.throws(()=>geometry.unpack({...wrapped,geometry_source_sha256:'wrong'}),geometry.GeometryError);
assert.throws(()=>geometry.offsets([[NaN,0,0],[0,0,0],[0,0,0]]),geometry.GeometryError);
assert.deepEqual(geometry.pack(data.initial,zero),data.initial);
function fork(source,frame,shifts) {
  const build=geometry.fork(source,frame,shifts);
  for(const next of build.steps)assert.ok(next>frame);
  return build.run;
}
const stride=6*data.rowSize,translation=[[0,0,1.5],[0,0,0],[0,0,0]];
const intervention=fork(baseline,730,translation);
assert.equal(intervention.start,0);
assert.deepEqual(intervention.rows.slice(0,730*stride),data.rows.slice(0,730*stride),'Past numerical fields stay exact');
assert.deepEqual(geometry.checkpointAt(intervention,730),geometry.checkpointAt(baseline,730),'Incoming state stays exact');
assert.deepEqual(geometry.offsetsAt(intervention,730),zero,'No retroactive geometry');
assert.deepEqual(geometry.offsetsAt(intervention,731),translation,'Geometry changes at T+1');
const expectedFuture=run(geometry.checkpointAt(baseline,730),translation);
assert.deepEqual(intervention.rows.slice(730*stride),expectedFuture.rows,'Future uses actual carried state');
const returned=fork(intervention,800,zero);
assert.deepEqual(returned.rows.slice(0,800*stride),intervention.rows.slice(0,800*stride),'Return movement preserves intervening history');
assert.deepEqual(geometry.offsetsAt(returned,800),translation);
assert.deepEqual(geometry.offsetsAt(returned,801),zero);
assert.deepEqual(returned.rows.slice(800*stride),run(geometry.checkpointAt(intervention,800),zero).rows,'Returning geometry does not reset charge');
const fresh=run(globalThis.ChargeModel.makeCheckpoint(800,data.initial.vertices,data),zero);
for(let offset=0;offset<fresh.rows.length;offset+=data.rowSize)
  assert.deepEqual(fresh.rows.slice(offset,offset+9),returned.rows.slice(800*stride+offset,800*stride+offset+9),
    'Fresh and returned branches must have identical future geometry inputs at the same animation frames');
const returned801=((801-1)*6+3)*data.rowSize,fresh801=3*data.rowSize;
assert.equal(returned.rows[returned801+11],1,'Returned branch retains accumulated charge');
assert.ok(fresh.rows[fresh801+11]<.01,'Synthetic fresh branch starts without prior charge');
const returned809=((809-1)*6+3)*data.rowSize,fresh809=((809-801)*6+3)*data.rowSize;
assert.ok(returned.rows[returned809+13]>0,'Carried state permits the later release');
assert.equal(fresh.rows[fresh809+13],0,'Identical geometry with fresh state does not produce that release');
function firstRelease(run,after,vertex) {
  for(let frame=after+1;frame<=data.frames;frame++)
    if(run.rows[((frame-run.start-1)*6+vertex)*data.rowSize+9]===2)return frame;
  return null;
}
assert.equal(firstRelease(returned,800,3),809);
assert.equal(firstRelease(fresh,800,3),968);
assert.equal(firstRelease(baseline,800,3),896);
assert.deepEqual(geometry.offsetsAt(returned,730),zero);
assert.equal(geometry.pack(geometry.checkpointAt(returned,730),geometry.offsetsAt(returned,730)).schema_version,1);
assert.equal(geometry.pack(geometry.checkpointAt(returned,800),geometry.offsetsAt(returned,800)).schema_version,2);
const earlier=fork(returned,760,zero);
assert.deepEqual(earlier.rows.slice(0,760*stride),returned.rows.slice(0,760*stride));
assert.deepEqual(earlier.geometryChanges.map(change=>change.frame),[0,731,761],'Earlier fork removes only its own future interventions');
assert.deepEqual(returned.geometryChanges.map(change=>change.frame),[0,731,801],'Previous branch remains intact');
const afterRelease=fork(baseline,771,zero);
assert.deepEqual(afterRelease.rows,data.rows,'Unchanged fork retains earlier discharge and does not invent events');
assert.equal(afterRelease.rows[((771-1)*6+3)*19+9],2);
const stateOnly=run(geometry.checkpointAt(intervention,800),translation);
assert.equal(stateOnly.start,800);
assert.equal(stateOnly.rows.length,(data.frames-800)*stride,'Imported state contains no earlier history');
const cancelled=geometry.fork(returned,800,translation);
cancelled.steps.next();cancelled.steps.return();
assert.deepEqual(baseline.rows,data.rows,'Calculation and cancellation never mutate original history');
assert.deepEqual(returned.rows.slice(0,800*stride),intervention.rows.slice(0,800*stride));
assert.throws(()=>geometry.fork(returned,-1,zero),geometry.GeometryError);
console.log(`PASS: 72 translated Blender positions/distances (max error ${maxGeometryError}) and incident normals; exact baseline replay; changed conditions; blocked discharge with retained charge; geometry-aware checkpoints.`);
console.log('PASS: exact retained chronology; T/T+1 geometry; repeated movement and return; earlier branch; historical checkpoints; retained releases; state-only import; cancellation isolation.');
console.log('PASS: identical future geometry with different carried state; returned vertex-3 release at 809 versus synthetic fresh at 968 and original at 896.');
