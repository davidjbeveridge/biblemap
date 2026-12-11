import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Filters, GraphResult, MapNode } from './types';
import type { Universe, UniverseNode } from './universe-types';
import { filterUniverse, validateUniverseBuffers } from './universe-filter';
import './orbit-view.css';

type Node = MapNode | UniverseNode;
type UBuffers = {meta:Universe;positions:Float32Array;cross:Uint32Array;lex:Uint32Array;ids:Map<string,number>;degree:Uint32Array};
type P = {x:number;y:number;visible:boolean};
type Visible = ReturnType<typeof filterUniverse>;
type Counts = {nodes:number;edges:number;passages:number;lemmas:number;crossReferences:number;literaryReferences:number;lexical:number};
type Look = {edges?:number;points?:number;labels?:boolean};
const none:Counts={nodes:0,edges:0,passages:0,lemmas:0,crossReferences:0,literaryReferences:0,lexical:0};
const literaryOnly=(f:Filters)=>f.relations!=='all' && f.relations!=='lexical' && f.relations!=='cross_reference';
const allFilters:Filters={testament:'all',extras:true,relations:'all',limit:9};
const pos3=new THREE.Vector3();
const fill=(n:number)=>Uint32Array.from({length:n},(_,i)=>i);
const attr=(a:Float32Array|Uint32Array,n:number)=>new THREE.BufferAttribute(a,n);
const rgb=(r:number,g:number,b:number)=>new THREE.Vector3(r,g,b);
const INK=0x0a111a;
const vertexPoints=`
 attribute vec3 tint; attribute float prominence;
 uniform float dpr; uniform float refDepth; uniform float scale;
 varying vec3 tone; varying float depthLight;
 void main(){
   vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;
   float d=clamp(refDepth/max(1.,-mv.z),.55,3.4);
   gl_PointSize=clamp((3.1+prominence*3.2)*scale*d*dpr,1.55*dpr,48.*dpr);
   tone=tint;depthLight=clamp((d-.45)*.64,.39,1.05);
 }`;
const fragmentPoints=`
 varying vec3 tone; varying float depthLight;
 void main(){
   float r=length(gl_PointCoord-.5)*2.;if(r>1.) discard;
   float core=exp(-18.*r*r), bloom=exp(-5.3*r*r)*.24;
   gl_FragColor=vec4(tone,min(.99,(core+bloom)*depthLight));
 }`;
const vertexLines=`
 varying float fade; uniform float refDepth;
 void main(){vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;fade=clamp(refDepth/max(1.,-v.z),.58,1.18);}`;
const fragmentLines=`uniform vec3 tint;uniform float alpha;varying float fade;void main(){gl_FragColor=vec4(tint,alpha*fade);}`;
const qualifiedNames=['Genesis','Exodus','Psalms','Isaiah','Daniel','Matthew','John','Romans','Revelation','Deuteronomy','Jeremiah','Acts','Hebrews','Wisdom','Proverbs','1 Corinthians'];
const baseDir=new THREE.Vector3(.29,.12,1).normalize();
const reduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function atlasGraph(el:HTMLElement,onNode:(id:string)=>void,onEdge:(id:string)=>void){
  const canvas=document.createElement('canvas');
  canvas.className='orbit-canvas';canvas.setAttribute('aria-label','3D scripture graph');
  const overlay=document.createElement('div');overlay.className='orbit-overlay';overlay.setAttribute('aria-hidden','true');
  const labels=document.createElement('div');labels.className='orbit-labels';overlay.append(labels);
  const halo=document.createElement('div');halo.className='orbit-halo';halo.hidden=true;overlay.append(halo);
  const flag=document.createElement('span');flag.className='orbit-flag';halo.append(flag);
  const tip=document.createElement('div');tip.className='orbit-tooltip';tip.hidden=true;overlay.append(tip);
  const unavailable=document.createElement('div');unavailable.className='orbit-unavailable';unavailable.hidden=true;unavailable.textContent='The 3D canvas needs WebGL 2. Use the list, passage search, or text reader to explore the corpus.';
  el.append(canvas,overlay,unavailable);el.classList.add('orbit-host');
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(40,1,.1,15000);
  scene.background=new THREE.Color(INK);camera.position.copy(baseDir).multiplyScalar(1600);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  let renderer:THREE.WebGLRenderer|undefined,controls:OrbitControls|undefined;
  try{
    const context=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'});
    if(!context)throw new Error('WebGL 2 unavailable');
    renderer=new THREE.WebGLRenderer({canvas,context,antialias:true,alpha:false,powerPreference:'high-performance'});
    renderer.setPixelRatio(Math.min(1.6,window.devicePixelRatio||1));renderer.setClearColor(INK,1);
    controls=new OrbitControls(camera,canvas);controls.enableDamping=false;controls.enablePan=true;controls.enableZoom=true;
    controls.rotateSpeed=.65;controls.panSpeed=.8;controls.zoomSpeed=.9;controls.screenSpacePanning=true;controls.minDistance=1.25;controls.maxDistance=6800;
    el.dataset.renderer='webgl2';
  }catch{el.dataset.renderer='unavailable';unavailable.hidden=false}
  const world=new THREE.Group();scene.add(world);
  const geometry=()=>new THREE.BufferGeometry();
  let nGeo=geometry(),cGeo=geometry(),lGeo=geometry(),sGeo=geometry();
  const pMat=new THREE.ShaderMaterial({vertexShader:vertexPoints,fragmentShader:fragmentPoints,
    uniforms:{dpr:{value:renderer?.getPixelRatio()??1},refDepth:{value:1600},scale:{value:1}},blending:THREE.AdditiveBlending,depthWrite:false,depthTest:false,transparent:true});
  function lineMat(tint:THREE.Vector3,alpha:number){
    return new THREE.ShaderMaterial({vertexShader:vertexLines,fragmentShader:fragmentLines,depthWrite:false,depthTest:false,transparent:true,
      uniforms:{tint:{value:tint},alpha:{value:alpha},refDepth:{value:1600}}});
  }
  const cMat=lineMat(rgb(.43,.34,.22),.026),lMat=lineMat(rgb(.25,.26,.39),.015),sMat=lineMat(rgb(.99,.78,.44),.60);
  const points=new THREE.Points(nGeo,pMat),crossLines=new THREE.LineSegments(cGeo,cMat),lexLines=new THREE.LineSegments(lGeo,lMat),selLines=new THREE.LineSegments(sGeo,sMat);
  world.add(crossLines,lexLines,selLines,points);
  [crossLines,lexLines,selLines,points].forEach((o,i)=>{o.renderOrder=i+1;o.frustumCulled=false;o.visible=false});
  // The coordinate rings register orientation while orbiting. Every luminous
  // point and every connection in the graph is taken from a source record.
  const guides=new THREE.Group();scene.add(guides);
  const guideMat=new THREE.LineDashedMaterial({color:0x7c9caf,dashSize:2.5,gapSize:6,transparent:true,opacity:.17,depthWrite:false,depthTest:false});
  for(let k=0;k<3;k++){
    const xyz=[];for(let j=0;j<=240;j++){const a=j/240*Math.PI*2;xyz.push(new THREE.Vector3(Math.cos(a)*489,Math.sin(a)*489,0))}
    const g=new THREE.Line(new THREE.BufferGeometry().setFromPoints(xyz),guideMat);g.computeLineDistances();
    if(k===1)g.rotation.x=Math.PI/2;if(k===2)g.rotation.y=Math.PI/2;guides.add(g);
  }
  guides.visible=false;
  let corpus:UBuffers|undefined,subset:Visible|undefined,loading:Promise<void>|undefined;
  const lifetime=new AbortController();
  let active:'universe'|'neighborhood'='neighborhood',nodes:Node[]=[],positions=new Float32Array(0) as Float32Array,indices=new Uint32Array(0) as Uint32Array;
  let lookup=new Map<string,number>(),currentCross=new Uint32Array(0) as Uint32Array,currentLex=new Uint32Array(0) as Uint32Array;
  let local:GraphResult|null=null,localSeed='',selected='',counts={...none},filtered={...allFilters};
  let shownBooks=new Set<string>();
  let modeReady=false,disposed=false,inView=true,frame=0,dirty=true,gridDirty=true,changedSize=true,width=1,height=1,refDepth=1600;
  let flight:{target:THREE.Vector3;eye:THREE.Vector3;fromTarget:THREE.Vector3;fromEye:THREE.Vector3;t:number}|null=null;
  const look={edges:.40,points:.90,labels:true};
  const viewProjection=new THREE.Matrix4();
  let bins=new Map<number,number[]>(),sx=new Float32Array(),sy=new Float32Array(),sz=new Float32Array();
  const cell=18,gridStride=65536;
  const bounds=new THREE.Box3();
  const styles=()=>{const sparse=active==='universe' && literaryOnly(filtered);
    pMat.uniforms.scale.value=look.points*(active==='universe'?(sparse?2:1):3.0);
    cMat.uniforms.alpha.value=active==='universe'?Math.min(1,look.edges*(sparse ? .75 : .023)):.70;
    lMat.uniforms.alpha.value=active==='universe'?look.edges*.018:.66;
    cMat.uniforms.tint.value.set(...(active==='universe'?[.43,.34,.23] as const:[.90,.69,.42] as const));
    lMat.uniforms.tint.value.set(...(active==='universe'?[.25,.27,.40] as const:[.56,.59,.82] as const));
    labels.hidden=!look.labels;};
  function invalidate(cameraChanged=false){
    dirty=true;if(cameraChanged)gridDirty=true;
    if(!frame&&!disposed&&inView&&!document.hidden)frame=requestAnimationFrame(draw);
  }
  const controlChange=()=>invalidate(true);
  controls?.addEventListener('change',controlChange);
  const stopFlight=()=>{flight=null;tip.hidden=true};controls?.addEventListener('start',stopFlight);
  function updateMatrices(){camera.updateMatrixWorld();viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)}
  function projectXYZ(x:number,y:number,z:number):P&{depth:number}{
    const e=viewProjection.elements,k=e[3]*x+e[7]*y+e[11]*z+e[15],nx=(e[0]*x+e[4]*y+e[8]*z+e[12])/k,ny=(e[1]*x+e[5]*y+e[9]*z+e[13])/k,nz=(e[2]*x+e[6]*y+e[10]*z+e[14])/k;
    return {x:(nx+1)*width/2,y:(1-ny)*height/2,visible:k>0&&nz>=-1&&nz<=1&&nx>=-1&&nx<=1&&ny>=-1&&ny<=1,depth:k};
  }
  function project(id:string):P{
    const i=lookup.get(id);if(i===undefined||!isVisible(i))return{x:0,y:0,visible:false};updateMatrices();return projectXYZ(positions[3*i],positions[3*i+1],positions[3*i+2]);
  }
  function isVisible(i:number){return active!=='universe'||!!subset?.visible[i]}
  function rebuildGrid(){
    if(!gridDirty)return;updateMatrices();
    bins.clear();if(sx.length!==nodes.length){sx=new Float32Array(nodes.length);sy=new Float32Array(nodes.length);sz=new Float32Array(nodes.length)}
    const e=viewProjection.elements;
    for(const i of indices){
      const x=positions[3*i],y=positions[3*i+1],z=positions[3*i+2],w=e[3]*x+e[7]*y+e[11]*z+e[15];
      const px=(1+(e[0]*x+e[4]*y+e[8]*z+e[12])/w)*width/2,py=(1-(e[1]*x+e[5]*y+e[9]*z+e[13])/w)*height/2;
      const depth=(e[2]*x+e[6]*y+e[10]*z+e[14])/w;
      sx[i]=px;sy[i]=py;sz[i]=w;
      if(w<=0||depth< -1||depth>1||px< -cell||py< -cell||px>width+cell||py>height+cell)continue;
      const key=Math.floor(py/cell)*gridStride+Math.floor(px/cell),group=bins.get(key);
      if(group)group.push(i);else bins.set(key,[i]);
    }
    gridDirty=false;
  }
  function pick(x:number,y:number,r:number){
    rebuildGrid();const cx=Math.floor(x/cell),cy=Math.floor(y/cell),hits:{i:number;dist:number;depth:number}[]=[];
    for(let row=cy-1;row<=cy+1;row++)for(let col=cx-1;col<=cx+1;col++){
      for(const i of bins.get(row*gridStride+col)??[]){
        const dx=sx[i]-x,dy=sy[i]-y,dist=dx*dx+dy*dy;if(dist<=r*r)hits.push({i,dist,depth:sz[i]});
      }
    }
    hits.sort((a,b)=>a.dist-b.dist||a.depth-b.depth||a.i-b.i);return hits;
  }
  function nearEdge(x:number,y:number){
    if(active!=='neighborhood'||!local)return;
    let best=5**2,hit:string|undefined;rebuildGrid();
    for(const e of local.edges){const a=lookup.get(e.source),b=lookup.get(e.target);if(a===undefined||b===undefined||sz[a]<=0||sz[b]<=0)continue;
      const dx=sx[b]-sx[a],dy=sy[b]-sy[a],t=Math.max(0,Math.min(1,((x-sx[a])*dx+(y-sy[a])*dy)/(dx*dx+dy*dy||1)));
      const dist=(x-(sx[a]+t*dx))**2+(y-(sy[a]+t*dy))**2;if(dist<best){best=dist;hit=e.id}}
    return hit;
  }
  function redrawLabels(){
    labels.replaceChildren();halo.hidden=true;
    if(selected){const p=project(selected),i=lookup.get(selected);if(i!==undefined&&p.visible){
      halo.hidden=false;halo.style.transform=`translate(${p.x}px,${p.y}px)`;flag.textContent=nodes[i].label;halo.classList.toggle('flip',p.x>width*.67);
    }}
    if(!look.labels||!indices.length)return;
    type Candidate={name:string;p:ReturnType<typeof projectXYZ>;cls:string};
    const candidates:Candidate[]=[];
    if(active==='universe'&&corpus && !(literaryOnly(filtered) && indices.length<=24)){
      const eligible=corpus.meta.books.filter(b=>shownBooks.has(b.id));
      for(const b of eligible){
        const p=projectXYZ(...b.position);if(!p.visible)continue;candidates.push({name:b.name,p,cls:'book'});
      }
      candidates.sort((a,b)=>{
        const score=(x:Candidate)=>{const pref=qualifiedNames.indexOf(x.name);return (pref<0?35:pref)+(x.p.depth/refDepth)*13};
        return score(a)-score(b);
      });
    }else{
      for(const i of indices){if(nodes[i].id===selected)continue;const p=projectXYZ(positions[3*i],positions[3*i+1],positions[3*i+2]);if(p.visible)candidates.push({name:nodes[i].label,p,cls:'node'})}
    }
    const placed:{x:number;y:number;w:number}[]=[];
    const max=active==='universe'?(width<500?5:9):(nodes.length<=16?16:22);
    for(const c of candidates){
      const w=Math.max(40,c.name.length*(c.cls==='book'?7:6.5)+13),x=c.p.x,y=c.p.y+(c.cls==='book'?-14:15);
      if(x-w/2<4||x+w/2>width-4||y<13||y>height-13)continue;
      if(placed.some(b=>Math.abs(b.x-x)<(b.w+w)/2+9&&Math.abs(b.y-y)<20))continue;
      if(!halo.hidden){const sp=project(selected);if(Math.abs(sp.y-y)<22&&Math.abs(sp.x-x)<95)continue}
      const span=document.createElement('span');span.className='orbit-label '+c.cls;span.textContent=c.name;span.style.left=x+'px';span.style.top=y+'px';labels.append(span);placed.push({x,y,w});if(placed.length>=max)break;
    }
  }
  function draw(now:number){
    frame=0;if(disposed||!inView||document.hidden)return;
    if(flight&&controls){
      const p=Math.min(1,(now-flight.t)/380),v=1-(1-p)**3;camera.position.lerpVectors(flight.fromEye,flight.eye,v);controls.target.lerpVectors(flight.fromTarget,flight.target,v);controls.update();
      if(p>=1)flight=null;dirty=true;gridDirty=true;
    }
    if(dirty){dirty=false;updateMatrices();renderer?.render(scene,camera);redrawLabels()}
    if(flight)invalidate(true);
  }
  function size(){
    const w=Math.max(1,el.clientWidth),h=Math.max(1,el.clientHeight);
    const prev=width,prevH=height;width=w;height=h;camera.aspect=w/h;camera.setViewOffset(w,h,0,active==='universe'?-h*.045:0,w,h);camera.updateProjectionMatrix();renderer?.setSize(w,h,false);
    const narrowWidthChanged=(w<550||prev<550)&&Math.abs(w-prev)>1;
    if(modeReady&&w>5&&h>5&&(changedSize||narrowWidthChanged||Math.abs(w-prev)>Math.max(100,prev*.28)||Math.abs(h-prevH)>Math.max(110,prevH*.32)))fit();
    changedSize=w<5||h<5;invalidate(true);
  }
  const ro=new ResizeObserver(size);ro.observe(el);
  const io=new IntersectionObserver(entries=>{inView=entries[0]?.isIntersecting??true;if(inView)invalidate(true);else if(frame){cancelAnimationFrame(frame);frame=0}});io.observe(el);
  const visible=()=>{if(!document.hidden)invalidate(true)};document.addEventListener('visibilitychange',visible);
  function fit(){
    if(!indices.length||!controls)return;flight=null;
    const center=bounds.getCenter(new THREE.Vector3()),d=new THREE.Vector3();
    if(active==='universe')d.copy(baseDir);else d.set(.04,.065,1).normalize();
    camera.up.set(0,1,0);const right=new THREE.Vector3().crossVectors(camera.up,d).normalize(),up=new THREE.Vector3().crossVectors(d,right);
    const tanY=Math.tan(THREE.MathUtils.degToRad(camera.fov)/2),tanX=tanY*camera.aspect;let dist=1;
    for(const i of indices){
      pos3.fromArray(positions,i*3).sub(center);const z=pos3.dot(d);
      dist=Math.max(dist,z+Math.abs(pos3.dot(right))/tanX,z+Math.abs(pos3.dot(up))/tanY);
    }
    dist*=active==='universe'?(width<550?1.18:1.32):1.25;dist=Math.max(active==='universe'?25:100,dist);
    refDepth=dist;pMat.uniforms.refDepth.value=dist;[cMat,lMat,sMat].forEach(m=>m.uniforms.refDepth.value=dist);
    controls.target.copy(center);camera.position.copy(center).addScaledVector(d,dist);controls.update();invalidate(true);
  }
  function zoom(factor:number){if(!controls||factor<=0||!Number.isFinite(factor))return;flight=null;const v=camera.position.clone().sub(controls.target),r=THREE.MathUtils.clamp(v.length()/factor,controls.minDistance,controls.maxDistance);
    camera.position.copy(controls.target).addScaledVector(v.normalize(),r);controls.update();invalidate(true)}
  function focus(id:string){const i=lookup.get(id);if(i===undefined||!isVisible(i))return false;highlight(id);if(!controls)return true;
    const target=new THREE.Vector3().fromArray(positions,3*i),dir=camera.position.clone().sub(controls.target).normalize();const span=active==='universe'?Math.min(refDepth*.25,186):Math.min(140,refDepth*.7);
    const eye=target.clone().addScaledVector(dir,span);
    if(reduced()){controls.target.copy(target);camera.position.copy(eye);controls.update();invalidate(true)}
    else{flight={target,eye,fromTarget:controls.target.clone(),fromEye:camera.position.clone(),t:performance.now()};invalidate(true)}return true;
  }
  async function loadUniverse(base:string,progress?:(msg:string)=>void,expectedDataset?:string){
    if(corpus)return;if(loading)return loading;
    loading=(async()=>{
      const root=new URL(base.endsWith('/')?base:base+'/',document.baseURI);
      async function read(name:string){if(!/^[a-zA-Z0-9._/-]+$/.test(name)||name.includes('..')||name.startsWith('/'))throw new Error('Invalid graph resource path.');
        const response=await fetch(new URL(name,root),{signal:lifetime.signal});if(!response.ok)throw new Error('Could not load '+name+' ('+response.status+').');return response}
      progress?.('Loading corpus index…');const u=await (await read('universe.json')).json() as Universe;
      progress?.('Loading 3D coordinates and connections…');
      const [p,c,l]=await Promise.all([u.positionsFile,u.crossReferencesFile,u.lexicalFile].map(async name=>(await read(name)).arrayBuffer()));
      const positions=new Float32Array(p),cross=new Uint32Array(c),lex=new Uint32Array(l);
      validateUniverseBuffers(u,positions,cross,lex,expectedDataset);
      const ids=new Map(u.nodes.map((n,i)=>[n.id,i])),degree=new Uint32Array(u.nodes.length);
      for(const i of cross)degree[i]++;for(const i of lex)degree[i]++;
      for(const r of u.literaryReferences ?? []) {degree[r.source]++;degree[r.target]++;}
      if(disposed)throw new DOMException('Graph closed','AbortError');
      corpus={meta:u,positions,cross,lex,ids,degree};progress?.('Corpus ready.');
    })().finally(()=>{loading=undefined});
    return loading;
  }
  function install(){
    // Distinct GPU attributes retain independent lifetimes when index buffers
    // change. Their backing CPU coordinate array remains shared.
    nGeo.dispose();cGeo.dispose();lGeo.dispose();sGeo.dispose();
    nGeo=geometry();cGeo=geometry();lGeo=geometry();sGeo=geometry();
    points.geometry=nGeo;crossLines.geometry=cGeo;lexLines.geometry=lGeo;selLines.geometry=sGeo;
    for(const g of [nGeo,cGeo,lGeo,sGeo])g.setAttribute('position',attr(positions,3));
    nGeo.setIndex(attr(indices,1));cGeo.setIndex(attr(currentCross,1));lGeo.setIndex(attr(currentLex,1));
    const tints=new Float32Array(nodes.length*3),prominence=new Float32Array(nodes.length);
    for(let i=0;i<nodes.length;i++){
      const n=nodes[i],degree=active==='universe'?corpus!.degree[i]:8;
      prominence[i]=Math.min(1.45,Math.log2(1+degree)/9);
      let r:number,g:number,b:number;
      if(n.kind==='lemma'){r=.71;g=.66;b=.89}
      else if(n.testament==='NT'){r=.39;g=.89;b=.81}
      else{r=1;g=.66+(prominence[i]*.09);b=.34+(prominence[i]*.10)}
      tints[3*i]=r;tints[3*i+1]=g;tints[3*i+2]=b;
    }
    nGeo.setAttribute('tint',attr(tints,3));nGeo.setAttribute('prominence',attr(prominence,1));
    points.visible=indices.length>0;crossLines.visible=currentCross.length>0;lexLines.visible=currentLex.length>0;selLines.visible=false;
    bounds.makeEmpty();for(const i of indices)bounds.expandByPoint(pos3.fromArray(positions,i*3));
    guides.visible=active==='universe';camera.setViewOffset(width,height,0,active==='universe'?-height*.045:0,width,height);camera.updateProjectionMatrix();styles();gridDirty=true;tip.hidden=true;el.dataset.mode=active;
    el.dataset.renderedNodes=String(indices.length);el.dataset.renderedEdges=String((currentCross.length+currentLex.length)/2);
    const classified=active==='universe' ? counts.literaryReferences : (local?.edges.filter(e=>e.kind!=='lexical' && e.kind!=='cross_reference').length ?? 0);
    el.dataset.crossReferences=String(currentCross.length/2-classified);el.dataset.literaryReferences=String(classified);el.dataset.lexicalEdges=String(currentLex.length/2);
    modeReady=true;updateSelection();invalidate(true);
  }
  function updateSelection(){
    selLines.visible=false;halo.hidden=true;
    if(!selected||!modeReady)return;
    const i=lookup.get(selected),pairs:number[]=[];
    if(i===undefined){
      const e=active==='neighborhood'&&local?.edges.find(n=>n.id===selected);
      if(e){const a=lookup.get(e.source),b=lookup.get(e.target);if(a!==undefined&&b!==undefined)pairs.push(a,b)}
    }else if(isVisible(i)){
      for(const edges of [currentCross,currentLex])for(let j=0;j<edges.length;j+=2)if(edges[j]===i||edges[j+1]===i)pairs.push(edges[j],edges[j+1]);
    }
    if(!pairs.length)return;
    sGeo.dispose();sGeo=geometry();sGeo.setAttribute('position',attr(positions,3));sGeo.setIndex(attr(Uint32Array.from(pairs),1));selLines.geometry=sGeo;
    sMat.uniforms.tint.value.copy(i!==undefined&&nodes[i].kind==='lemma'?rgb(.80,.77,1):rgb(1,.82,.48));
    sMat.uniforms.alpha.value=active==='neighborhood'?.9:Math.max(.085,Math.min(.62,1.7/Math.log2(2+pairs.length)));selLines.visible=true;
  }
  function highlight(id:string){if(selected!==id){selected=id;updateSelection()}invalidate()}
  function setUniverse(f:Filters):Counts{
    if(!corpus)throw new Error('The full graph has not loaded.');
    if(active==='universe'&&modeReady&&filtered.testament===f.testament&&filtered.extras===f.extras&&filtered.relations===f.relations)return {...counts};
    const entered=active!=='universe'||!modeReady;
    const reframe=entered||((literaryOnly(f)||literaryOnly(filtered)) && filtered.relations!==f.relations);active='universe';local=null;localSeed='';
    subset=filterUniverse(corpus.meta,corpus.cross,corpus.lex,f);filtered={...f};
    nodes=corpus.meta.nodes;lookup=corpus.ids;positions=corpus.positions;indices=subset.nodeIndices;currentCross=subset.cross;currentLex=subset.lex;
    shownBooks.clear(); for(const i of indices){const book=corpus.meta.nodes[i].book;if(book)shownBooks.add(book);}
    counts={nodes:indices.length,edges:(currentCross.length+currentLex.length)/2,passages:subset.passages,lemmas:subset.lemmas,crossReferences:subset.crossReferences,literaryReferences:subset.literaryReferences,lexical:currentLex.length/2};
    install();if(reframe)fit();return {...counts};
  }
  function render(g:GraphResult,seed:string){
    const same=active==='neighborhood'&&seed===localSeed&&modeReady;
    const oldLookup=lookup,oldPos=positions;
    active='neighborhood';local=g;localSeed=seed;nodes=g.nodes;lookup=new Map(nodes.map((n,i)=>[n.id,i]));indices=fill(nodes.length);positions=new Float32Array(3*nodes.length);
    const radial=g.nodes.filter(n=>!n.center),golden=Math.PI*(3-Math.sqrt(5));
    for(let i=0;i<nodes.length;i++){
      const n=g.nodes[i],old=same?oldLookup.get(n.id):undefined;
      if(old!==undefined){positions.set(oldPos.subarray(old*3,old*3+3),3*i);continue}
      if(n.center)continue;
      const j=radial.indexOf(n);
      if(radial.length<=14){
        const a=Math.PI/2-(Math.PI*2*j)/radial.length;
        positions[3*i]=Math.cos(a)*117;positions[3*i+1]=Math.sin(a)*91;positions[3*i+2]=Math.sin(a*2+.8)*23;
      }else{
        const y=1-2*(j+.5)/radial.length,r=Math.sqrt(1-y*y),a=golden*j;
        positions[3*i]=132*r*Math.cos(a);positions[3*i+1]=112*y;positions[3*i+2]=86*r*Math.sin(a);
      }
    }
    const cs:number[]=[],ls:number[]=[];for(const e of g.edges){const a=lookup.get(e.source),b=lookup.get(e.target);if(a!==undefined&&b!==undefined)(e.kind==='lexical'?ls:cs).push(a,b)}
    currentCross=Uint32Array.from(cs);currentLex=Uint32Array.from(ls);
    install();if(!same)fit();
  }
  function setAppearance(newLook:Look){if(Number.isFinite(newLook.edges))look.edges=THREE.MathUtils.clamp(newLook.edges!,0,4);if(Number.isFinite(newLook.points))look.points=THREE.MathUtils.clamp(newLook.points!,.25,3);if(newLook.labels!==undefined)look.labels=newLook.labels;styles();invalidate()}
  function getVisibleNodes():UniverseNode[]{return corpus&&subset?Array.from(subset.nodeIndices,i=>corpus!.meta.nodes[i]):[]}
  function* getVisibleNodeIds(){if(!corpus||!subset)return;for(const i of subset.nodeIndices)yield corpus.meta.nodes[i].id}
  let down:{id:number;x:number;y:number;moved:boolean}|null=null,multi=false,previousHits='',cycle=0,hoverRequest=0,hoverX=0,hoverY=0;
  const pointers=new Set<number>();
  const xy=(e:PointerEvent)=>{const r=canvas.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}};
  const downFn=(e:PointerEvent)=>{pointers.add(e.pointerId);if(pointers.size>1){multi=true;down=null;return}
    if(e.button!==0||e.ctrlKey||e.shiftKey)return;const p=xy(e);down={id:e.pointerId,...p,moved:false};tip.hidden=true};
  const moveFn=(e:PointerEvent)=>{const p=xy(e);
    if(down&&down.id===e.pointerId){if(Math.hypot(p.x-down.x,p.y-down.y)>4)down.moved=true;return}
    if(e.buttons||e.pointerType==='touch'||!renderer||!inView)return;
    hoverX=p.x;hoverY=p.y;if(hoverRequest)return;
    hoverRequest=requestAnimationFrame(()=>{hoverRequest=0;if(disposed||down)return;const hit=pick(hoverX,hoverY,active==='universe'?6:12)[0];
      canvas.classList.toggle('over-point',!!hit);tip.hidden=!hit;if(hit){const n=nodes[hit.i];tip.textContent=n.label+' · '+(n.kind==='passage'?(n.testament==='OT'?'Greek OT':'Greek NT'):n.kind==='lemma'?'Greek lemma':'Book');
        tip.style.left=Math.min(Math.max(4,hoverX+13),width-tip.offsetWidth-6)+'px';tip.style.top=Math.max(4,hoverY-28)+'px'}
    });
  };
  const upFn=(e:PointerEvent)=>{pointers.delete(e.pointerId);const d=down;down=null;if(multi){if(!pointers.size)multi=false;return}
    if(!d||d.id!==e.pointerId||d.moved||e.button!==0)return;const p=xy(e);if(Math.hypot(p.x-d.x,p.y-d.y)>4)return;
    const hits=pick(p.x,p.y,e.pointerType==='touch'?13:active==='universe'?7:12);
    if(hits.length){
      const key=hits.map(s=>s.i).join(',');cycle=e.altKey&&key===previousHits?(cycle+1)%hits.length:0;previousHits=key;
      const n=nodes[hits[cycle].i];highlight(n.id);onNode(n.id);
    }else{const edge=nearEdge(p.x,p.y);if(edge){highlight(edge);onEdge(edge)}}
  };
  const leaveFn=()=>{tip.hidden=true;canvas.classList.remove('over-point');if(hoverRequest){cancelAnimationFrame(hoverRequest);hoverRequest=0}};
  const cancelFn=(e:PointerEvent)=>{pointers.delete(e.pointerId);down=null;if(!pointers.size)multi=false;leaveFn()};
  const lost=(e:Event)=>{e.preventDefault();el.dataset.renderer='lost';unavailable.hidden=false;flight=null};
  const restored=()=>{el.dataset.renderer='webgl2';unavailable.hidden=true;invalidate(true)};
  canvas.addEventListener('pointerdown',downFn,{capture:true});canvas.addEventListener('pointermove',moveFn);canvas.addEventListener('pointerup',upFn,{capture:true});canvas.addEventListener('pointerleave',leaveFn);canvas.addEventListener('pointercancel',cancelFn);
  canvas.addEventListener('webglcontextlost',lost);canvas.addEventListener('webglcontextrestored',restored);
  function dispose(){if(disposed)return;disposed=true;lifetime.abort();if(frame)cancelAnimationFrame(frame);if(hoverRequest)cancelAnimationFrame(hoverRequest);
    ro.disconnect();io.disconnect();document.removeEventListener('visibilitychange',visible);controls?.removeEventListener('change',controlChange);controls?.removeEventListener('start',stopFlight);controls?.dispose();
    canvas.removeEventListener('pointerdown',downFn,true);canvas.removeEventListener('pointerup',upFn,true);canvas.removeEventListener('pointermove',moveFn);canvas.removeEventListener('pointerleave',leaveFn);canvas.removeEventListener('pointercancel',cancelFn);
    canvas.removeEventListener('webglcontextlost',lost);canvas.removeEventListener('webglcontextrestored',restored);
    [nGeo,cGeo,lGeo,sGeo].forEach(g=>g.dispose());guides.children.forEach(o=>(o as THREE.Line).geometry.dispose());
    [guideMat,pMat,cMat,lMat,sMat].forEach(m=>m.dispose());renderer?.dispose();renderer?.forceContextLoss();scene.clear();
    delete (el as HTMLElement&{biblemapGraph?:unknown}).biblemapGraph;canvas.remove();overlay.remove();unavailable.remove();bins.clear();corpus=undefined;subset=undefined;lookup.clear();nodes=[];local=null;
  }
  size();
  const api={render,fit,highlight,zoom,dispose,loadUniverse,setUniverse,focus,project,setAppearance,
    get mode(){return active},getUniverseStats(){return corpus?.meta.stats},getUniverseNode(id:string){const i=corpus?.ids.get(id);return i===undefined?undefined:corpus!.meta.nodes[i]},
    getUniverseNodes(){return corpus?.meta.nodes??[]},getVisibleNodes,getVisibleNodeIds,
    getUniverseProjection(f:Filters){if(!corpus)return {nodes:[] as UniverseNode[],edges:0};const p=filterUniverse(corpus.meta,corpus.cross,corpus.lex,f);return {nodes:Array.from(p.nodeIndices,i=>corpus!.meta.nodes[i]),edges:(p.cross.length+p.lex.length)/2}},
    getDiagnostics(){return {mode:active,renderer:el.dataset.renderer,nodes:indices.length,edges:(currentCross.length+currentLex.length)/2,
      drawCalls:renderer?.info.render.calls??0,camera:camera.position.toArray(),target:controls?.target.toArray(),selected}}};
  (el as HTMLElement&{biblemapGraph?:typeof api}).biblemapGraph=api;return api;
}
