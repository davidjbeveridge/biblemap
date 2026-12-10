import cytoscape from 'cytoscape';
import type {Core} from 'cytoscape';
import type {GraphResult} from './types';

const serif='Palatino Linotype, Book Antiqua, Palatino, Georgia, serif';
export function atlasGraph(el:HTMLElement,onNode:(id:string)=>void,onEdge:(id:string)=>void){
  const cy:Core=cytoscape({container:el,boxSelectionEnabled:false,minZoom:.12,maxZoom:3,autounselectify:true,
    style:[
      {selector:'node',style:{'label':'data(label)','font-family':serif,'font-size':16,'color':'#382f24','background-color':'#fcf8eb','border-color':'#ab9573','border-width':1.2,'width':'data(w)','height':36,'shape':'round-rectangle','text-valign':'center','text-halign':'center','text-wrap':'none','overlay-opacity':0}},
      {selector:'node[kind="lemma"]',style:{'background-color':'#eeedf2','color':'#383b60','border-color':'#8b8ca4','shape':'ellipse','font-style':'italic','height':40}},
      {selector:'node[kind="book"]',style:{'background-color':'#f3e7c8','border-color':'#aa873c','shape':'cut-rectangle'}},
      {selector:'edge',style:{'curve-style':'bezier','width':1.4,'line-color':'#ae976e','target-arrow-shape':'triangle','target-arrow-color':'#ae976e','arrow-scale':.65,'overlay-opacity':0}},
      {selector:'edge[kind="lexical"]',style:{'line-style':'dashed','line-dash-pattern':[4,4],'line-color':'#7e849b','target-arrow-shape':'none'}},
      {selector:'.seed',style:{'background-color':'#843d30','color':'#fff9e8','border-color':'#622e25','border-width':2.3,'height':52,'font-size':20}},
      {selector:'node.inspected',style:{'underlay-color':'#9d7242','underlay-opacity':.25,'underlay-padding':4}},
      {selector:'edge.inspected',style:{'width':3,'line-color':'#883e30','target-arrow-color':'#883e30'}},
    ]});
  const c=document.createElement('canvas').getContext('2d')!;
  let prevSeed='',previous=new Map<string,cytoscape.Position>(),prevShape='',selected='';
  let latest:{g:GraphResult;seed:string}|null=null;
  const narrow=()=>el.clientWidth<520;
  const fit=()=>{if(cy.elements().length){cy.resize();cy.fit(cy.elements(),narrow()?9:Math.min(46,el.clientWidth*.055));if(cy.zoom()>1.28){cy.zoom(1.28);cy.center()}}};
  const observer=new ResizeObserver(()=>{
    if(latest && prevShape!==String(narrow())){previous.clear();prevSeed='';render(latest.g,latest.seed)}
    else fit();
  });observer.observe(el);
  cy.on('tap','node',e=>onNode(e.target.id()));cy.on('tap','edge',e=>onEdge(e.target.id()));
  cy.on('dragfree','node',e=>previous.set(e.target.id(),{...e.target.position()}));
  function render(g:GraphResult,seed:string){
    latest={g,seed};
    const old=prevSeed===seed?previous:new Map<string,cytoscape.Position>();
    const positions=new Map<string,cytoscape.Position>();const made=new Set(g.nodes.map(n=>n.id));
    const shape=String(narrow());const keep=shape===prevShape;prevShape=shape;
    cy.startBatch();cy.elements().remove();
    cy.add(g.nodes.map((n,i)=>{c.font=(n.center?'20':'16')+'px '+serif;return {data:{...n,w:Math.ceil(c.measureText(n.label).width)+(n.center?56:32),rank:n.center?1000:100-Math.floor((i-(g.nodes.some(x=>x.center)?1:0))/10)},classes:n.center?'seed':''}}));
    cy.add(g.edges.filter(e=>made.has(e.source)&&made.has(e.target)).map(e=>({data:{...e}})));
    cy.endBatch();
    if(!g.nodes.length)return;
    const count=g.nodes.length;
    const hasCenter=g.nodes.some(n=>n.center);
    const layout=cy.layout({name:'concentric',animate:false,fit:false,padding:0,startAngle:-Math.PI/2,concentric:n=>n.data('rank'),levelWidth:()=>1,minNodeSpacing:24,avoidOverlap:true});
    layout.run();
    // Arrange the library's radial layout in the available page proportions.
    const bounds=cy.nodes().boundingBox({includeLabels:false});
    const cx=(bounds.x1+bounds.x2)/2,cy0=(bounds.y1+bounds.y2)/2;
    const xs=cy.nodes().map(n=>n.position('x')),ys=cy.nodes().map(n=>n.position('y'));
    const xr=Math.max(1,Math.max(...xs)-Math.min(...xs)),yr=Math.max(1,Math.max(...ys)-Math.min(...ys));
    const w=Math.max(360,el.clientWidth-200),h=Math.max(220,el.clientHeight-130);
    const scale=Math.max(1,Math.sqrt(count/12));let ix=0;
    // Pair neighboring labels on narrow screens and reserve a middle row for
    // the seed. The compact extent keeps their type and touch areas readable.
    const paired=narrow() && count<=16;
    const neighbors=g.nodes.filter(n=>!n.center);
    const rows=Math.ceil(neighbors.length/2);
    const upper=Math.ceil(rows/2);
    const rowHeight=56;
    cy.nodes().positions(n=>{let p={x:(n.position('x')-cx)*w/xr*scale,y:(n.position('y')-cy0)*h/yr*scale};
      if(count===2&&hasCenter)p={x:ix++?100:-100,y:0};
      if(paired){
        if(n.hasClass('seed'))p={x:0,y:0};
        else{
          const i=neighbors.findIndex(v=>v.id===n.id()),r=Math.floor(i/2);
          const y=(r-upper+(hasCenter&&r>=upper?1:0))*rowHeight;
          const x=i===neighbors.length-1&&i%2===0?0:(i%2?1:-1)*(Number(n.data('w'))/2+9);
          p={x,y};
        }
      }
      if(keep&&old.has(n.id()))p=old.get(n.id())!;
      if(!paired&&!old.has(n.id())&&[...positions.values(),...old.values()].some(pos=>Math.abs(p.x-pos.x)<100&&Math.abs(p.y-pos.y)<40)){
        // Newly revealed items keep a distinct position alongside retained nodes.
        while([...positions.values(),...old.values()].some(pos=>Math.abs(p.x-pos.x)<100&&Math.abs(p.y-pos.y)<40))p={x:p.x,y:p.y+54};
      }
      positions.set(n.id(),{...p});return p;});
    previous=positions;const changing=prevSeed!==seed;prevSeed=seed;if(changing)fit();cy.getElementById(selected).addClass('inspected');
  }
  return {render,fit,highlight(id:string){selected=id;cy.elements().removeClass('inspected');cy.getElementById(id).addClass('inspected')},zoom(factor:number){cy.zoom({level:cy.zoom()*factor,renderedPosition:{x:el.clientWidth/2,y:el.clientHeight/2}})},dispose(){observer.disconnect();cy.destroy()}};
}
