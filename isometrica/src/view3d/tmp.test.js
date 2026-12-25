import { writeFileSync } from "node:fs";
import { it } from "vitest";
import Terrain from "../core/terrain";
import { makeEarth } from "../terragen/earth.js";
import { makeGround } from "../terragen/ground.js";
import { solidOf } from "./solidmesh";
it("m", () => {
  const G = makeGround(makeEarth()), colours = new Uint8Array(50*50*3), out=[];
  const t = new Terrain({ buildingService: { get: () => null } }); t.rock = () => 1;
  t.getGridPointHeight = (i, y) => y === undefined ? G.pointHeight(i & 0xffff, i >>> 16) : G.pointHeight(i, y);
  const X=32664,Y=32824;
  for (const m of [3,2,1]) { Terrain.MAX_SLOPE=m; const g=solidOf(t,X,Y,48,48,colours); if(!g){out.push(m+" tiles' mesh");continue}
    const p=g.positions, used=new Set(); for(let i=0;i<g.cast;i++)used.add(g.indices[i]);
    let whole=0; const frac={}, ex=[];
    for(const v of used){const x=p[v*3],h=p[v*3+1]*4,z=p[v*3+2]; const f=Math.abs(h-Math.round(h)); if(f<.01)whole++; else {const k=(h-Math.floor(h)).toFixed(2); frac[k]=(frac[k]||0)+1;
      if(ex.length<14&&Math.abs(x-24)<10&&Math.abs(z-24)<10){const own=[];for(const [a,b,n] of [[-1,-1,3],[0,-1,2],[-1,0,1],[0,0,0]])own.push(t.tileCorners(Terrain.convertToIndex(X+Math.round(x)+a,Y+Math.round(z)+b),[0,0,0,0])[n]);ex.push([x.toFixed(2),z.toFixed(2),h.toFixed(2),"corners here",own.join("/")].join(" "))}}}
    out.push("slope "+m+" whole "+whole+" fractional "+JSON.stringify(frac), ...ex);
    // the walls' heights between tiles by the edge's two ends
    const w={}; for(let y=1;y<46;y++)for(let x=1;x<46;x++){const T=(a,b)=>t.tileCorners(Terrain.convertToIndex(X+a,Y+b),[0,0,0,0]).slice();const a=T(x,y),r=T(x+1,y),d=T(x,y+1);for(const e of [[Math.abs(a[1]-r[0]),Math.abs(a[3]-r[2])],[Math.abs(a[2]-d[0]),Math.abs(a[3]-d[1])]]){if(!e[0]&&!e[1])continue;const k=e.sort().join("-");w[k]=(w[k]||0)+1}}
    out.push("walls by the heights of their ends "+JSON.stringify(w)); }
  writeFileSync("/tmp/out/frac.txt", out.join("\n"));
}, 100000);
