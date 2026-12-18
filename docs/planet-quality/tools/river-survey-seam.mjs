// Two neighbouring 41 km surveys over the same land, 20 km apart, as AsteriaRivers
// builds them. They should agree where they overlap. Needs AsteriaDrainage.js from
// claude/rivers-and-sun:
//   node docs/planet-quality/tools/river-survey-seam.mjs path/to/AsteriaDrainage.js
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const { surveyDrainage, finish, carve } = await import( pathToFileURL( resolve( process.argv[ 2 ] || 'examples/jsm/asteria/AsteriaDrainage.js' ) ) );
const n=512,spacing=80,stride=20000,half=n/2,planet=4242;
for(const [name,land] of [['plain at 120 m',(x,z)=>120+25*Math.sin(x/31000)+20*Math.cos(z/27000)],['upland at 500 m',(x,z)=>500+160*Math.sin(x/31000)+120*Math.cos(z/27000)],['coast',(x,z)=>(x+z)/60+160*Math.sin(z/19000)]]){
 const build=(i,j,face=0)=>{const heights=new Float32Array(n*n);for(let b=0;b<n;b++)for(let a=0;a<n;a++)heights[b*n+a]=Math.round(land(i*stride+(a-half)*spacing,j*stride+(b-half)*spacing)*1000)/1000;
  const key=Math.imul(i,73856093)^Math.imul(j,19349663)^Math.imul(face+1,83492791);return finish(surveyDrainage({heights,n,spacing,guard:null,seed:planet^key}));};
 const t=performance.now(),A=build(0,0),ms=performance.now()-t,B=build(1,0);
 const d=[];for(let q=0;q<40000;q++){const x=7000+Math.random()*6000,z=(Math.random()-.5)*16000,h=land(x,z);
  const ha=carve(A,x/spacing+half,z/spacing+half,h),hb=carve(B,(x-stride)/spacing+half,z/spacing+half,h);d.push(Math.abs(ha-hb));}
 d.sort((a,b)=>a-b);console.log(name,'| survey',Math.round(ms),'ms | difference between neighbours, 7 to 13 km from A: median',d[20000].toFixed(1),'m, 95th',d[38000].toFixed(1),'m, worst',d.at(-1).toFixed(1),'m');
}
