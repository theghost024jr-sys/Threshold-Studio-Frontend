(function (root) {
  'use strict';
  const data=root.chargeStudyData, surfaces=root.chargeGeometryData, model=root.ChargeModel;
  class GeometryError extends Error {}
  class CalculationCancelled extends Error {}
  const sub=(a,b)=>a.map((v,i)=>v-b[i]);
  const add=(a,b)=>a.map((v,i)=>v+b[i]);
  const scale=(a,s)=>a.map(v=>v*s);
  const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
  const normalize=a=>{const length=Math.hypot(...a);if(!length)throw new GeometryError('Zero-length surface normal.');return scale(a,1/length);};
  function offsets(value) {
    if(!Array.isArray(value)||value.length!==3||value.some(vector=>!Array.isArray(vector)||vector.length!==3||
      vector.some(v=>!Number.isFinite(v)||Math.abs(v)>5)))throw new GeometryError('Expected three XYZ offsets between -5 and 5 scene units.');
    return value.map(vector=>[...vector]);
  }
  function transform(m,p,size=4) {
    return [0,1,2].map(r=>m[r]*p[0]+m[size+r]*p[1]+m[size*2+r]*p[2]+(size===4?m[12+r]:0));
  }
  function closestPoint(p,triangle) {
    const a=triangle.slice(0,3),b=triangle.slice(3,6),c=triangle.slice(6,9);
    const ab=sub(b,a),ac=sub(c,a),ap=sub(p,a),d1=dot(ab,ap),d2=dot(ac,ap);
    if(d1<=0&&d2<=0)return a;
    const bp=sub(p,b),d3=dot(ab,bp),d4=dot(ac,bp);
    if(d3>=0&&d4<=d3)return b;
    const vc=d1*d4-d3*d2;
    if(vc<=0&&d1>=0&&d3<=0)return add(a,scale(ab,d1/(d1-d3)));
    const cp=sub(p,c),d5=dot(ab,cp),d6=dot(ac,cp);
    if(d6>=0&&d5<=d6)return c;
    const vb=d5*d2-d1*d6;
    if(vb<=0&&d2>=0&&d6<=0)return add(a,scale(ac,d2/(d2-d6)));
    const va=d3*d6-d5*d4;
    if(va<=0&&(d4-d3)>=0&&(d5-d6)>=0)return add(b,scale(sub(c,b),(d4-d3)/((d4-d3)+(d5-d6))));
    const denominator=va+vb+vc;
    if(denominator===0)throw new GeometryError('Degenerate evaluated surface triangle.');
    return add(a,add(scale(ab,vb/denominator),scale(ac,vc/denominator)));
  }
  function surfaceCandidate(frame,vertex,target,shift) {
    if(!Number.isInteger(frame)||frame<1||frame>data.frames||!Number.isInteger(vertex)||vertex<0||vertex>5||
      !Number.isInteger(target)||target<0||target>2)throw new GeometryError('Invalid geometry query identity.');
    if(shift.every(v=>v===0)) {
      const offset=(((frame-1)*6+vertex)*3+target)*5;
      return surfaces.candidates.slice(offset,offset+5);
    }
    const row=((frame-1)*6+vertex)*data.rowSize,origin=data.rows.slice(row,row+3);
    const surface=surfaces.surfaces[target],matrix=surface.matrices.slice((frame-1)*16,frame*16);
    const inverse=surface.inverses.slice((frame-1)*16,frame*16);
    const local=transform(inverse,sub(origin,shift));
    let best=null,bestDistance=Infinity,bestNormal=null;
    for(const triangle of surface.triangles) {
      const point=closestPoint(local,triangle),delta=sub(point,local),distance=dot(delta,delta);
      if(distance<bestDistance){best=point;bestDistance=distance;bestNormal=triangle.slice(9,12);}
    }
    if(!best)throw new GeometryError('No evaluated frame surface.');
    const destination=add(transform(matrix,best),shift),delta=sub(destination,origin),distance=Math.hypot(...delta);
    const outwardOffset=((frame-1)*6+vertex)*3,outward=surfaces.outward.slice(outwardOffset,outwardOffset+3);
    const direction=distance>.000001?scale(delta,1/distance):outward;
    const nm=surface.normal_matrices.slice((frame-1)*9,frame*9);
    const normal=normalize(transform(nm,bestNormal,3));
    const orientation=Math.min(1,Math.sqrt(Math.max(0,dot(outward,direction))*Math.abs(dot(normal,direction))));
    return [...destination,distance,orientation];
  }
  function inputs(frame,vertex,shifts) {
    let best=null,quality=-Infinity;
    for(let target=0;target<3;target++) {
      const candidate=surfaceCandidate(frame,vertex,target,shifts[target]);
      const suitability=Math.max(0,1-candidate[3]/1.2)*candidate[4];
      if(suitability>quality){quality=suitability;best=[...candidate,target];}
    }
    const offset=((frame-1)*6+vertex)*data.rowSize;
    return [...data.rows.slice(offset,offset+3),...best];
  }
  function begin(checkpoint,shifts) {
    const geometryOffsets=offsets(shifts),states=model.validateCheckpoint(checkpoint,data);
    if(!surfaces||surfaces.schema_version!==1||surfaces.frames!==data.frames)throw new GeometryError('Evaluated geometry export is unavailable or incompatible.');
    const run={start:checkpoint.last_frame,checkpoint:structuredClone(checkpoint),rows:[],states,geometryOffsets,
      geometryChanges:[{frame:checkpoint.last_frame,offsets:structuredClone(geometryOffsets)}]};
    function* steps() {
      for(let frame=checkpoint.last_frame+1;frame<=data.frames;frame++) {
        for(let vertex=0;vertex<6;vertex++) {
          const source=inputs(frame,vertex,geometryOffsets),state=states[vertex];
          const result=model.step(state,{distance:source[6],orientation:source[7],target:data.targets[source[8]]},checkpoint.dt,checkpoint.supplies[vertex]);
          const phase=model.phases.indexOf(result.phase);
          run.rows.push(...source,phase,result.before,result.after,result.developed,result.released,result.suitability,
            state.development,state.cooldown,data.targets.indexOf(state.target),phase===0&&result.developed>.03?3:phase);
        }
        yield frame;
      }
    }
    return {run,steps:steps()};
  }
  function offsetsAt(run,frame) {
    if(!Number.isInteger(frame)||frame<run.start||frame>data.frames)throw new GeometryError('Frame unavailable in this history.');
    const change=run.geometryChanges?.findLast(change=>change.frame<=frame);
    return offsets(change?change.offsets:run.geometryOffsets);
  }
  function checkpointAt(run,frame) {
    offsetsAt(run,frame);
    if(frame===run.start)return structuredClone(run.checkpoint);
    const states=Array.from({length:6},(_,vertex)=>{
      const offset=((frame-run.start-1)*6+vertex)*data.rowSize;
      if(run.rows.length<offset+data.rowSize)throw new GeometryError('Recorded charge history is incomplete.');
      return {charge:run.rows[offset+11],development:run.rows[offset+15],cooldown:run.rows[offset+16],
        target:data.targets[run.rows[offset+17]]};
    });
    return model.makeCheckpoint(frame,states,data);
  }
  function fork(source,frame,shifts) {
    const build=begin(checkpointAt(source,frame),shifts),suffix=build.steps;
    const prefix=source.rows.slice(0,(frame-source.start)*6*data.rowSize);
    const changes=structuredClone(source.geometryChanges||[{frame:source.start,offsets:source.geometryOffsets}])
      .filter(change=>change.frame<=frame);
    const previous=offsetsAt(source,frame);
    if(frame<data.frames&&JSON.stringify(previous)!==JSON.stringify(build.run.geometryOffsets))
      changes.push({frame:frame+1,offsets:structuredClone(build.run.geometryOffsets)});
    function* steps() {
      yield* suffix;
      build.run.rows=prefix.concat(build.run.rows);
      build.run.start=source.start;
      build.run.checkpoint=structuredClone(source.checkpoint);
      build.run.geometryChanges=changes;
    }
    return {run:build.run,steps:steps()};
  }
  function pack(checkpoint,shifts) {
    const checked=offsets(shifts);
    if(checked.every(vector=>vector.every(v=>v===0)))return structuredClone(checkpoint);
    return {schema_version:2,geometry_source_sha256:surfaces.source_sha256,geometry_offsets:checked,charge_state:structuredClone(checkpoint)};
  }
  function unpack(value) {
    if(value?.schema_version===2) {
      if(value.geometry_source_sha256!==surfaces.source_sha256)throw new GeometryError('Checkpoint geometry source does not match this installation.');
      const shifts=offsets(value.geometry_offsets);model.validateCheckpoint(value.charge_state,data);
      return {checkpoint:value.charge_state,shifts};
    }
    model.validateCheckpoint(value,data);
    return {checkpoint:value,shifts:[[0,0,0],[0,0,0],[0,0,0]]};
  }
  root.ChargeGeometry=Object.freeze({GeometryError,CalculationCancelled,offsets,closestPoint,surfaceCandidate,inputs,begin,
    offsetsAt,checkpointAt,fork,pack,unpack});
})(globalThis);
