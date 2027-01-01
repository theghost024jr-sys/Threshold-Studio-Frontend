(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const data = globalThis.chargeStudyData;
  const model = globalThis.ChargeModel;
  const geometry = globalThis.ChargeGeometry;
  const add = (a,b) => a.map((v,i) => v+b[i]);
  const sub = (a,b) => a.map((v,i) => v-b[i]);
  const scale = (a,s) => a.map(v => v*s);
  const dot = (a,b) => a.reduce((sum,v,i) => sum+v*b[i],0);
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const normal = a => { const length = Math.hypot(...a); return length > 1e-10 ? scale(a,1/length) : [0,0,1]; };
  function multiply(a,b) {
    const out = new Float32Array(16);
    for (let c=0;c<4;c++) for (let r=0;r<4;r++) for (let k=0;k<4;k++) out[c*4+r] += a[k*4+r]*b[c*4+k];
    return out;
  }
  function normalMatrix(m) {
    const [a,b,c,d,e,f,g,h,i] = [m[0],m[4],m[8],m[1],m[5],m[9],m[2],m[6],m[10]];
    const det = a*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g);
    if (Math.abs(det)<1e-10) throw new Error('Scene contains a singular transform.');
    return new Float32Array([e*i-f*h,c*h-b*i,b*f-c*e,f*g-d*i,a*i-c*g,c*d-a*f,d*h-e*g,b*g-a*h,a*e-b*d].map(v=>v/det));
  }
  function decode(value) {
    const bytes = Uint8Array.from(atob(value), c => c.charCodeAt(0));
    return new Float32Array(bytes.buffer);
  }
  function reportError(message) {
    $('error').hidden = false;
    $('error').textContent = message;
    console.error(message);
  }
  window.addEventListener('error', event => reportError(event.message));
  window.addEventListener('unhandledrejection',event=>reportError(event.reason?.message||String(event.reason)));

  class StudyView {
    constructor(app) {
      this.app = app; this.canvas = $('surface'); this.overlay = $('labels');
      this.ctx = this.overlay.getContext('2d'); this.dirty = true; this.whole = true; this.lensTrace = true;
      this.azimuth = -.9; this.elevation = .22; this.radius = 10.2;
      this.gl = this.canvas.getContext('webgl', {antialias:true,alpha:false,preserveDrawingBuffer:true});
      if (!this.gl) throw new Error('WebGL is unavailable. Enable browser graphics acceleration to view the study.');
      const gl = this.gl;
      this.surface = this.program(`
        attribute vec3 p; attribute vec3 n; attribute vec3 c; attribute vec3 delta;
        uniform mat4 vp; uniform mat4 world; uniform mat3 nm; uniform float shape;
        uniform vec4 echoes[8]; uniform float lens;
        varying vec3 color; varying vec3 norm; varying vec3 pos; varying float trace;
        void main(){vec4 w=world*vec4(p+delta*shape,1.);trace=0.;
        for(int i=0;i<8;i++){float age=echoes[i].z;float strength=echoes[i].w*max(0.,1.-age/2.4)*lens;
          float offset=distance(w.xy,echoes[i].xy)-age*1.45;
          float band=exp(-offset*offset/0.12);
          w.z+=sin(offset*10.)*band*strength*.16;trace+=band*strength;}
        gl_Position=vp*w;color=c;norm=nm*n;pos=w.xyz;}`,
        `precision mediump float; varying vec3 color; varying vec3 norm; varying vec3 pos; varying float trace;
        uniform vec3 eye; uniform float alpha; uniform float emission;
        void main(){vec3 n=normalize(norm);if(!gl_FrontFacing)n=-n;vec3 v=normalize(eye-pos);
        vec3 l=normalize(vec3(4.,-6.,7.));vec3 r=normalize(vec3(-5.,2.,1.));
        float diffuse=.19+.62*max(dot(n,l),0.)+.28*max(dot(n,r),0.);
        float spec=pow(max(dot(n,normalize(l+v)),0.),34.)*.65;
        float rim=pow(1.-abs(dot(n,v)),3.)*.17;
        vec3 light=color*(diffuse+emission)+vec3(spec+rim)+vec3(.28,.16,.38)*trace;
        gl_FragColor=vec4(pow(max(light,vec3(0.)),vec3(.78)),min(1.,alpha+trace*.025));}`);
      this.lines = this.program(`attribute vec3 p;attribute vec3 c;uniform mat4 vp;varying vec3 color;
        void main(){gl_Position=vp*vec4(p,1.);color=c;}`,
        `precision mediump float;varying vec3 color;void main(){gl_FragColor=vec4(color,1.);}`);
      this.meshes = data.meshes.map(item => {
        const mesh = {...item, matrices:decode(item.matrices), shape:decode(item.shape)};
        for (const name of ['positions','normals','colors','deltas']) mesh[name] = this.buffer(decode(item[name]));
        const surface=globalThis.chargeGeometryData.surfaces.find(surface=>surface.name===item.name);
        if(surface) {
          for(const name of ['positions','normals','colors','deltas'])gl.deleteBuffer(mesh[name]);
          const colors=decode(item.colors).slice(0,3),positions=surface.triangles.flatMap(triangle=>triangle.slice(0,9));
          mesh.count=positions.length/3;
          mesh.positions=this.buffer(new Float32Array(positions));
          mesh.normals=this.buffer(new Float32Array(surface.triangles.flatMap(triangle=>[...triangle.slice(9),...triangle.slice(9),...triangle.slice(9)])));
          mesh.colors=this.buffer(new Float32Array(Array.from({length:mesh.count},()=>[...colors]).flat()));
          mesh.deltas=this.buffer(new Float32Array(positions.length));
        }
        return mesh;
      });
      this.lineBuffer = gl.createBuffer();
      if (!this.lineBuffer) throw new Error('Could not allocate filament geometry.');
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
      this.canvas.addEventListener('webglcontextlost', event => {
        event.preventDefault(); app.pause(); reportError('Graphics context lost. State is retained; reload to rebuild the view.');
      });
      this.overlay.addEventListener('pointerdown', event => {
        this.drag = {x:event.clientX,y:event.clientY,startX:event.clientX,startY:event.clientY};
        this.overlay.setPointerCapture(event.pointerId);
      });
      this.overlay.addEventListener('pointermove', event => {
        if (!this.drag) return;
        this.azimuth -= (event.clientX-this.drag.x)*.008;
        this.elevation = Math.max(-1.2,Math.min(1.2,this.elevation+(event.clientY-this.drag.y)*.006));
        this.drag.x=event.clientX; this.drag.y=event.clientY; this.dirty=true;
      });
      this.overlay.addEventListener('pointerup', event => {
        if (this.drag && Math.hypot(event.clientX-this.drag.startX,event.clientY-this.drag.startY)<5) {
          const rect = this.overlay.getBoundingClientRect();
          const x=event.clientX-rect.left,y=event.clientY-rect.top;
          const hit = this.points?.map((point,index)=>({index,distance:Math.hypot(point[0]-x,point[1]-y)}))
            .filter(point=>point.distance<20).sort((a,b)=>a.distance-b.distance)[0];
          if (hit) app.selectVertex(hit.index);
        }
        this.drag=null;
      });
      this.overlay.addEventListener('pointercancel',()=>{this.drag=null;});
      this.overlay.addEventListener('wheel',event=>{
        event.preventDefault();this.radius=Math.max(2,Math.min(20,this.radius*Math.exp(event.deltaY*.001)));this.dirty=true;
      },{passive:false});
      new ResizeObserver(()=>{this.dirty=true;}).observe(this.canvas.parentElement);
    }
    program(vertex,fragment) {
      const gl=this.gl;
      const compile=(type,source)=>{
        const shader=gl.createShader(type);if(!shader)throw new Error('Could not allocate a shader.');
        gl.shaderSource(shader,source);gl.compileShader(shader);
        if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(shader));
        return shader;
      };
      const program=gl.createProgram();if(!program)throw new Error('Could not allocate a graphics program.');
      const shaders=[compile(gl.VERTEX_SHADER,vertex),compile(gl.FRAGMENT_SHADER,fragment)];
      shaders.forEach(shader=>gl.attachShader(program,shader));gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
      shaders.forEach(shader=>gl.deleteShader(shader));return program;
    }
    buffer(values) {
      const gl=this.gl,buffer=gl.createBuffer();if(!buffer)throw new Error('Could not allocate a mesh buffer.');
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,values,gl.STATIC_DRAW);return buffer;
    }
    camera(width,height) {
      const target=[0,0,this.whole?0:-2.35];
      const radius=this.radius*Math.max(1,.9*height/width);
      const eye=add(target,[Math.cos(this.azimuth)*Math.cos(this.elevation)*radius,
        Math.sin(this.azimuth)*Math.cos(this.elevation)*radius,Math.sin(this.elevation)*radius]);
      const f=normal(sub(target,eye)),r=normal(cross(f,[0,0,1])),u=cross(r,f);
      const view=new Float32Array([r[0],u[0],-f[0],0,r[1],u[1],-f[1],0,r[2],u[2],-f[2],0,-dot(r,eye),-dot(u,eye),dot(f,eye),1]);
      const k=1/Math.tan(.43),near=.05,far=100;
      const projection=new Float32Array([k/(width/height),0,0,0,0,k,0,0,0,0,(far+near)/(near-far),-1,0,0,2*far*near/(near-far),0]);
      return {eye,vp:multiply(projection,view)};
    }
    project(point,m,width,height) {
      const clip=[0,1,2,3].map(r=>m[r]*point[0]+m[4+r]*point[1]+m[8+r]*point[2]+m[12+r]);
      return [(clip[0]/clip[3]*.5+.5)*width,(-clip[1]/clip[3]*.5+.5)*height];
    }
    tube(output,points,radius,color) {
      const rings=points.map((point,i)=>{
        const tangent=normal(sub(points[Math.min(i+1,points.length-1)],points[Math.max(0,i-1)]));
        let side=cross(tangent,[.27,.71,.61]);if(Math.hypot(...side)<.001)side=cross(tangent,[1,0,0]);
        side=normal(side);const other=cross(tangent,side);
        return Array.from({length:5},(_,j)=>add(point,scale(add(scale(side,Math.cos(j*Math.PI*2/5)),scale(other,Math.sin(j*Math.PI*2/5))),
          radius*(1-.8*i/(points.length-1)))));
      });
      for(let i=0;i<rings.length-1;i++)for(let j=0;j<5;j++) {
        const next=(j+1)%5;
        for(const point of [rings[i][j],rings[i+1][j],rings[i][next],rings[i][next],rings[i+1][j],rings[i+1][next]])output.push(...point,...color);
      }
    }
    draw() {
      this.dirty=false;
      const gl=this.gl,rect=this.canvas.getBoundingClientRect(),width=rect.width,height=rect.height,dpr=Math.min(devicePixelRatio,2);
      const w=Math.round(width*dpr),h=Math.round(height*dpr);
      if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;this.overlay.width=w;this.overlay.height=h;}
      gl.viewport(0,0,w,h);gl.clearColor(.055,.072,.086,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      const {vp,eye}=this.camera(width,height);this.vp=vp;
      const frame=Math.max(1,this.app.frame);
      gl.useProgram(this.surface);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.surface,'vp'),false,vp);
      gl.uniform3fv(gl.getUniformLocation(this.surface,'eye'),eye);
      const echoValues=new Float32Array(32);
      this.app.echoes().forEach((event,i)=>echoValues.set([...event.origin,(this.app.frame-event.frame)/data.fps,event.released],i*4));
      gl.uniform4fv(gl.getUniformLocation(this.surface,'echoes[0]'),echoValues);
      for(const mesh of this.meshes) {
        if(!this.whole&&mesh.group!=='lower')continue;
        const world=mesh.matrices.slice((frame-1)*16,frame*16);
        const target=data.targets.indexOf(mesh.name);
        if(target>=0)this.app.offsets[target].forEach((value,axis)=>{world[12+axis]+=value;});
        for(const [name,buffer]of [['p',mesh.positions],['n',mesh.normals],['c',mesh.colors],['delta',mesh.deltas]]) {
          const location=gl.getAttribLocation(this.surface,name);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
          gl.enableVertexAttribArray(location);gl.vertexAttribPointer(location,3,gl.FLOAT,false,0,0);
        }
        gl.uniformMatrix4fv(gl.getUniformLocation(this.surface,'world'),false,world);
        gl.uniformMatrix3fv(gl.getUniformLocation(this.surface,'nm'),false,normalMatrix(world));
        gl.uniform1f(gl.getUniformLocation(this.surface,'shape'),mesh.shape[frame-1]);
        gl.uniform1f(gl.getUniformLocation(this.surface,'alpha'),mesh.alpha);
        gl.uniform1f(gl.getUniformLocation(this.surface,'emission'),mesh.emission);
        gl.uniform1f(gl.getUniformLocation(this.surface,'lens'),mesh.group==='lens'&&this.lensTrace?1:0);
        if(mesh.alpha<1){gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);}
        gl.drawArrays(gl.TRIANGLES,0,mesh.count);
        gl.disable(gl.BLEND);gl.depthMask(true);
      }
      const vertices=[];this.points=[];
      for(let vertex=0;vertex<6;vertex++){
        const row=this.app.row(vertex),origin=row.slice(0,3),destination=row.slice(3,6),delta=sub(destination,origin),distance=Math.hypot(...delta);
        const phase=row[18],fraction=phase===2?1:([1,3].includes(phase)?Math.min(.8,.08+.72*row[12]):Math.min(.12/Math.max(.001,distance),.025+.065*row[11]));
        const axis=normal(delta);let side=cross(axis,[.27,.71,.61]);if(Math.hypot(...side)<.001)side=cross(axis,[1,0,0]);side=normal(side);
        const other=normal(cross(axis,side)),end=add(origin,scale(delta,fraction));
        const points=Array.from({length:9},(_,i)=>{
          const t=i/8,jitter=scale(add(scale(side,Math.sin(i*2.7+vertex)),scale(other,Math.sin(i*1.9+.4))),.035*Math.sin(Math.PI*t));
          return add(add(origin,scale(sub(end,origin),t)),jitter);
        });
        const color=phase===2?[.78,.91,1]:phase===1?[.24,.13,.32]:phase===3?[.13,.07,.19]:[.075,.045,.10];
        this.tube(vertices,points,phase===2?.012:.008,color);
        for(const [branch,index]of [[1,2],[2,4]]) {
          const length=Math.min(.1,distance*fraction*.35),root=points[index];
          const branchPoints=Array.from({length:4},(_,i)=>{
            const offset=add(scale(axis,length*.35*i/3),
              add(scale(side,length*(branch===1?1:-1)*i/3),scale(other,length*.25*Math.sin(i*2))));
            return add(root,offset);
          });
          this.tube(vertices,branchPoints,.004,color);
        }
        this.points.push(this.project(origin,vp,width,height));
        const tipSide=normal(cross(normal(sub(origin,[0,0,-2.35])),[.27,.71,.61]));
        const tipAxis=normal(sub(origin,[0,0,-2.35]));
        const q=row[11];
        this.tube(vertices,[add(origin,add(scale(tipAxis,-.04),scale(tipSide,.025))),origin,
          add(origin,add(scale(tipAxis,-.04),scale(tipSide,-.025)))],.006,[.10+.22*q*q,.055+.08*q*q,.17+.35*q*q]);
      }
      gl.useProgram(this.lines);gl.uniformMatrix4fv(gl.getUniformLocation(this.lines,'vp'),false,vp);
      gl.bindBuffer(gl.ARRAY_BUFFER,this.lineBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.DYNAMIC_DRAW);
      for(const [name,offset]of [['p',0],['c',12]]){const loc=gl.getAttribLocation(this.lines,name);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,3,gl.FLOAT,false,24,offset);}
      gl.drawArrays(gl.TRIANGLES,0,vertices.length/6);
      const ctx=this.ctx;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
      this.points.forEach((point,i)=>{if(i!==this.app.vertex)return;ctx.strokeStyle='#c8d6de';ctx.lineWidth=1;
        ctx.beginPath();ctx.arc(point[0],point[1],10,0,Math.PI*2);ctx.stroke();ctx.fillStyle='#dbe4e8';ctx.font='12px system-ui';ctx.fillText(String(i),point[0]+15,point[1]-8);});
      this.renderCount=(this.renderCount||0)+1;
    }
  }

  class Workbench {
    constructor() {
      if(!data||!model||!geometry||!globalThis.chargeGeometryData||data.rows.length!==data.frames*6*data.rowSize)throw new Error('Measured study or evaluated geometry data is missing or incomplete.');
      const parity=model.replay(data.initial,data);
      for(let i=0;i<data.rows.length;i++)if(parity.rows[i]!==data.rows[i])throw new Error(`Browser/Python parity failed at numeric field ${i}.`);
      $('verification').textContent=`Verified: all ${data.rows.length.toLocaleString()} numeric fields match Python exactly. No external services or dependencies.`;
      this.runs=[{start:0,checkpoint:data.initial,rows:data.rows,label:'Recorded Python history',discharges:this.dischargeRecords(data.rows,0),
        geometryOffsets:[[0,0,0],[0,0,0],[0,0,0]],geometryChanges:[{frame:0,offsets:[[0,0,0],[0,0,0],[0,0,0]]}]}];
      this.run=0;this.frame=771;this.vertex=3;this.playing=false;
      this.view=new StudyView(this);
      $('timeline').addEventListener('input',()=>this.seek(Number($('timeline').value)));
      $('frame-input').addEventListener('change',()=>{
        const frame=Number($('frame-input').value);
        if(!Number.isInteger(frame)||frame<this.current.start||frame>data.frames){reportError('Frame is outside the current run.');$('frame-input').value=this.frame;return;}
        this.seek(frame);
      });
      $('play').addEventListener('click',()=>{this.playing?this.pause():this.play();});
      document.querySelectorAll('[data-vertex]').forEach(button=>button.addEventListener('click',()=>this.selectVertex(Number(button.dataset.vertex))));
      $('whole').addEventListener('click',()=>{this.view.whole=!this.view.whole;this.view.radius=this.view.whole?10.2:5.2;
        $('whole').setAttribute('aria-pressed',String(this.view.whole));this.update();});
      $('reset-view').addEventListener('click',()=>{this.view.azimuth=-.9;this.view.elevation=.22;this.view.radius=this.view.whole?10.2:5.2;this.view.dirty=true;});
      $('lens-trace').addEventListener('click',()=>{
        this.view.lensTrace=!this.view.lensTrace;$('lens-trace').setAttribute('aria-pressed',String(this.view.lensTrace));this.update();
      });
      $('run').addEventListener('change',()=>{this.pause();this.run=Number($('run').value);this.frame=Math.max(this.frame,this.current.start);this.syncOffsets();this.update();});
      $('frame-target').addEventListener('change',()=>this.syncOffsets());
      for(const axis of ['x','y','z'])$('shift-'+axis).addEventListener('input',()=>{$('value-'+axis).textContent=Number($('shift-'+axis).value).toFixed(2);});
      $('reset-offsets').addEventListener('click',()=>{for(const axis of ['x','y','z']){$('shift-'+axis).value=0;$('value-'+axis).textContent='0.00';}});
      $('move-frame').addEventListener('click',()=>{
        const shifts=this.offsets;
        shifts[Number($('frame-target').value)]=['x','y','z'].map(axis=>Number($('shift-'+axis).value));
        this.calculate(this.checkpoint(),shifts,this.current);
      });
      $('cancel-calculation').addEventListener('click',()=>{this.cancelRequested=true;});
      $('previous-event').addEventListener('click',()=>{const event=this.events().filter(frame=>frame<this.frame).at(-1);if(event!==undefined)this.seek(event);});
      $('next-event').addEventListener('click',()=>{const event=this.events().find(frame=>frame>this.frame);if(event!==undefined)this.seek(event);});
      $('export').addEventListener('click',()=>this.saveCheckpoint());
      $('select-checkpoint').addEventListener('click',()=>{$('checkpoint-json').focus();$('checkpoint-json').select();});
      $('resume').addEventListener('click',()=>this.calculate(this.checkpoint(),this.offsets,this.current));
      $('import').addEventListener('click',()=>{$('checkpoint-file').value='';$('checkpoint-file').click();});
      $('checkpoint-file').addEventListener('change',()=>this.openCheckpoint($('checkpoint-file').files[0]));
      document.addEventListener('visibilitychange',()=>{if(document.hidden&&this.playing){this.pause();$('status').textContent='Paused while tab is hidden';}});
      document.addEventListener('keydown',event=>{
        if(this.busy)return;
        if(['INPUT','SELECT','BUTTON','TEXTAREA'].includes(event.target.tagName))return;
        if(event.code==='Space'){event.preventDefault();this.playing?this.pause():this.play();}
        if(event.code==='ArrowRight'){event.preventDefault();this.seek(Math.min(data.frames,this.frame+1));}
        if(event.code==='ArrowLeft'){event.preventDefault();this.seek(Math.max(this.current.start,this.frame-1));}
      });
      this.update();this.lastTime=performance.now();this.accumulator=0;
      const tick=time=>{
        const dt=time-this.lastTime;this.lastTime=time;
        if(this.playing){this.accumulator+=dt*Number($('speed').value);const frames=Math.floor(this.accumulator/(1000/data.fps));
          if(frames){this.accumulator-=frames*1000/data.fps;this.frame=Math.min(data.frames,this.frame+frames);if(this.frame===data.frames)this.pause();this.update();}}
        if(this.view.dirty)this.view.draw();requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
    get current(){return this.runs[this.run];}
    get offsets(){return geometry.offsetsAt(this.current,this.frame);}
    syncOffsets(){
      this.offsets[Number($('frame-target').value)].forEach((value,index)=>{
        const axis=['x','y','z'][index];$('shift-'+axis).value=value;$('value-'+axis).textContent=value.toFixed(2);
      });
    }
    dischargeRecords(rows,start) {
      const events=[];
      for(let offset=0;offset<rows.length;offset+=data.rowSize) {
        if(rows[offset+9]!==2)continue;
        events.push({frame:start+Math.floor(offset/(data.rowSize*6))+1,vertex:offset/data.rowSize%6,
          origin:[rows[offset],rows[offset+1]],released:rows[offset+13]});
      }
      return events;
    }
    echoes(){
      return this.current.discharges.filter(event=>event.frame<=this.frame&&(this.frame-event.frame)/data.fps<2.4).slice(-8);
    }
    row(vertex) {
      if(this.frame>this.current.start){
        const offset=((this.frame-this.current.start-1)*6+vertex)*data.rowSize;
        return this.current.rows.slice(offset,offset+data.rowSize);
      }
      const state=this.current.checkpoint.vertices[vertex];
      const offset=((Math.max(1,this.frame)-1)*6+vertex)*data.rowSize;
      const row=data.rows.slice(offset,offset+data.rowSize);
      if(this.offsets.some(vector=>vector.some(v=>v!==0)))
        row.splice(0,9,...geometry.inputs(Math.max(1,this.frame),vertex,this.offsets));
      row[9]=0;row[10]=state.charge;row[11]=state.charge;row[12]=state.development;row[13]=0;
      row[15]=state.development;row[16]=state.cooldown;row[17]=data.targets.indexOf(state.target);row[18]=0;
      return row;
    }
    checkpoint() {
      return geometry.checkpointAt(this.current,this.frame);
    }
    events(){
      const events=[];for(let frame=this.current.start+1;frame<=data.frames;frame++){
        const offset=((frame-this.current.start-1)*6+this.vertex)*data.rowSize;if(this.current.rows[offset+9]===2)events.push(frame);
      }return events;
    }
    seek(frame){this.pause();this.frame=frame;this.update();}
    selectVertex(vertex){this.vertex=vertex;this.update();}
    play(){if(this.frame===data.frames){$('status').textContent='End reached. Later geometry is not loaded; see continuation limits.';return;}this.playing=true;this.accumulator=0;this.update();}
    pause(){this.playing=false;this.update();}
    update() {
      this.syncOffsets();
      const row=this.row(this.vertex),initial=this.frame===this.current.start;
      $('frame-caption').textContent=this.frame===0?'State before frame 1':`Frame ${this.frame} / ${data.frames}`;
      $('source-caption').textContent=this.current.label;
      $('run-outcome').textContent=this.current.summary||`Original recorded history: ${data.counts.discharge} releases. Move a frame to calculate different conditions.`;
      const traceCount=this.echoes().length;
      $('lens-caption').textContent=!this.view.whole?'Fabric hidden in assembly view':
        this.view.lensTrace?`${traceCount} recent release ${traceCount===1?'trace':'traces'} on fabric - presentation only`:'Fabric afterimage disabled';
      $('vertex-title').textContent=`Vertex ${this.vertex}`;
      $('measurement-source').textContent=`Run ${this.run} | frame ${this.frame} | vertex ${this.vertex} | ${this.current.label}`;
      $('phase').textContent=initial?'Checkpoint state - not an event':model.phases[row[18]];
      for(const [id,index]of [['charge',11],['development',12],['released',13],['distance',6],['orientation',7],['cooldown',16]])$(id).textContent=row[index].toFixed(4);
      $('destination').textContent=`Destination: ${data.targets[row[8]].replace('Hex Study - ','')}`;
      const gates=[['Charge >= 0.9',row[10]>=.9],['Distance <= 0.45',row[6]<=.45],['Orientation >= 0.8',row[7]>=.8],
        ['Development >= 0.92',row[12]>=.92],['Cooldown clear',row[9]===2||row[16]===0]];
      $('gates').replaceChildren(...gates.map(([text,open])=>{const li=document.createElement('li');const state=document.createElement('span');
        li.append(document.createTextNode(text));state.textContent=open?'open':'closed';state.className=open?'open':'closed';li.append(state);return li;}));
      $('gate-label').textContent=row[9]===2?'Gates before charge release':'Discharge gates';
      $('reason').textContent=initial?'This is saved incoming state, not a new discharge. Calculation starts on the next frame.':
        row[9]===2?'All gates opened. The path completed and released 70% of the accumulated charge. The new cooldown and lower charge affect later events.':
        row[18]===3?'The dark path is withdrawing as development decays. It has not conducted; its charge is still held.':
        `No discharge. ${gates.filter(([,open])=>!open).map(([text])=>text).join('; ')}. An incomplete path is not current.`;
      $('timeline').min=this.current.start;$('timeline').value=this.frame;$('frame-input').min=this.current.start;$('frame-input').value=this.frame;
      $('play').textContent=this.playing?'Pause':'Play';$('play').setAttribute('aria-pressed',String(this.playing));
      $('status').textContent=this.busy?this.progressText:this.frame===data.frames?'End reached - state retained':this.playing?'Playing calculated history':'Paused - state retained';
      document.querySelectorAll('[data-vertex]').forEach(button=>button.setAttribute('aria-pressed',String(Number(button.dataset.vertex)===this.vertex)));
      const events=this.events();$('previous-event').disabled=!events.some(frame=>frame<this.frame);$('next-event').disabled=!events.some(frame=>frame>this.frame);
      for(const id of ['play','timeline','frame-input','run','resume','import','export','move-frame','frame-target','shift-x','shift-y','shift-z','reset-offsets'])$(id).disabled=Boolean(this.busy);
      $('resume').disabled=Boolean(this.busy)||this.frame===data.frames;
      $('move-frame').disabled=Boolean(this.busy)||this.frame===data.frames;
      if(this.busy){$('previous-event').disabled=true;$('next-event').disabled=true;}
      $('cancel-calculation').hidden=!this.busy;
      const canvas=$('event-strip'),width=canvas.clientWidth||500;canvas.width=width;canvas.height=13;
      const ctx=canvas.getContext('2d');ctx.clearRect(0,0,width,13);ctx.fillStyle='#b6a987';
      for(const frame of events)ctx.fillRect((frame-this.current.start)/(data.frames-this.current.start||1)*width,1,2,10);
      this.view.dirty=true;
    }
    async calculate(checkpoint,shifts=this.offsets,source=null) {
      this.pause();
      this.busy=true;this.cancelRequested=false;this.progressText='Calculating changed conditions...';this.update();
      const started=performance.now();let completion;
      try {
        const build=source?geometry.fork(source,checkpoint.last_frame,shifts):geometry.begin(checkpoint,shifts);
        for(const frame of build.steps) {
          if(this.cancelRequested)throw new geometry.CalculationCancelled();
          if((frame-checkpoint.last_frame)%32===0) {
            this.progressText=`Calculating frame ${frame} / ${data.frames}`;$('status').textContent=this.progressText;
            await new Promise(resolve=>setTimeout(resolve,0));
          }
        }
        if(this.cancelRequested)throw new geometry.CalculationCancelled();
        const run=build.run;run.discharges=this.dischargeRecords(run.rows,run.start);
        const changed=run.geometryOffsets.some(vector=>vector.some(v=>v!==0));
        run.label=`Run ${this.runs.length} - ${source?'intervention':changed?'shifted':'unchanged'} @ ${checkpoint.last_frame}`;
        this.runs.push(run);this.run=this.runs.length-1;this.frame=Math.min(data.frames,checkpoint.last_frame+(source?1:0));
        const option=document.createElement('option');option.value=this.run;option.textContent=run.label;$('run').append(option);$('run').value=this.run;
        this.syncOffsets();$('error').hidden=true;
        const future=run.discharges.filter(event=>event.frame>checkpoint.last_frame).length;
        run.summary=`${future} calculated releases after frame ${checkpoint.last_frame}; ${(performance.now()-started).toFixed(0)} ms. ${
          source?`History through ${checkpoint.last_frame} preserved; ${run.geometryChanges.length-1} geometry changes.`:
          'State-only import: earlier history unavailable.'} Charge carried forward.`;
        completion=run.start===data.frames?'Final checkpoint opened; no later geometry loaded.':
          source?'Calculation complete; past retained, future recalculated':'Checkpoint opened; earlier history unavailable';
      } catch(error) {
        if(error instanceof geometry.CalculationCancelled)completion='Calculation cancelled; previous run retained';
        else if(error instanceof geometry.GeometryError||error instanceof model.CheckpointError){reportError(error.message);completion='Calculation failed; previous run retained';}
        else throw error;
      } finally {this.busy=false;this.update();}
      $('status').textContent=completion;
    }
    saveCheckpoint() {
      const json=JSON.stringify(geometry.pack(this.checkpoint(),this.offsets),null,2);
      $('checkpoint-json').value=json;$('checkpoint-preview').hidden=false;$('checkpoint-preview').open=true;
      $('status').textContent='Checkpoint prepared. If downloads are blocked, copy the JSON below.';
      const blob=new Blob([json],{type:'application/json'}),url=URL.createObjectURL(blob);
      const link=document.createElement('a');link.href=url;link.download=`checkpoint-${String(this.frame).padStart(6,'0')}.json`;document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),10000);
    }
    openCheckpoint(file) {
      if(!file)return;
      if(file.size>131072){reportError('Checkpoint exceeds 128 KiB; expected six vertex states.');return;}
      const reader=new FileReader();
      reader.onerror=()=>reportError(`Cannot read checkpoint: ${reader.error?.message||'local file read failed'}`);
      reader.onload=()=>{
        let imported;
        try { imported=geometry.unpack(JSON.parse(reader.result)); }
        catch(error){if(error instanceof SyntaxError||error instanceof model.CheckpointError||error instanceof geometry.GeometryError){reportError(error.message);return;}throw error;}
        this.calculate(imported.checkpoint,imported.shifts);
      };
      reader.readAsText(file);
    }
  }
  const app=new Workbench();
  globalThis.chargeWorkbench=Object.freeze({
    checkpoint:()=>geometry.pack(app.checkpoint(),app.offsets),
    seek:frame=>{if(app.busy||!Number.isInteger(frame)||frame<app.current.start||frame>data.frames)throw new RangeError('Frame unavailable in current run.');app.seek(frame);},
    state:()=>({frame:app.frame,vertex:app.vertex,run:app.run,playing:app.playing,busy:Boolean(app.busy),geometryOffsets:app.offsets,
      geometryChanges:structuredClone(app.current.geometryChanges||[]),historyStart:app.current.start,
      runCount:app.runs.length,renderCount:app.view.renderCount||0,graphicsError:app.view.gl.getError()}),
    echoes:()=>structuredClone(app.echoes()),
  });
})();
