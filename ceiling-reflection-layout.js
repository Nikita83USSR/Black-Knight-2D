(function(root){'use strict';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),half=v=>clamp(v,-.5,.5),kind=v=>v>0?1:v<0?-1:0;
function buildLayoutMap(grid,rooms,connections,width,height){
 if(!Array.isArray(grid)||!Array.isArray(rooms)||!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1)throw new TypeError('Invalid dungeon layout.');
 const data=new Float32Array(width*height*4),roomCells=new Uint8Array(width*height);
 for(const r of rooms){const x=+r.x,y=+r.y,w=+r.w,h=+r.h;if(![x,y,w,h].every(Number.isFinite)||w<=0||h<=0)continue;
  for(let gy=Math.max(0,Math.floor(y));gy<Math.min(height,Math.ceil(y+h));gy++)for(let gx=Math.max(0,Math.floor(x));gx<Math.min(width,Math.ceil(x+w));gx++)if(grid[gy]?.[gx]===1){const c=gy*width+gx,o=c*4;data[o]=x;data[o+1]=y;data[o+2]=w;data[o+3]=h;roomCells[c]=1;}}
 const seg=[];
 for(const con of Array.isArray(connections)?connections:[]){const route=con?.route;if(!Array.isArray(route))continue;for(let i=1;i<route.length;i++){const a=route[i-1],b=route[i];if(!a||!b)continue;const dx=+b.x-(+a.x),dy=+b.y-(+a.y);if((Math.abs(dx)<1e-6)===(Math.abs(dy)<1e-6))continue;
  if(Math.abs(dy)<1e-6)seg.push({h:1,min:Math.min(a.x,b.x)+.5,max:Math.max(a.x,b.x)+.5,center:a.y+.5,along:Math.min(a.x,b.x)+.5,across:a.y-1,len:Math.abs(dx)});
  else seg.push({h:0,min:Math.min(a.y,b.y)+.5,max:Math.max(a.y,b.y)+.5,center:a.x+.5,along:Math.min(a.y,b.y)+.5,across:a.x-1,len:Math.abs(dy)});}}
 for(let gy=0;gy<height;gy++)for(let gx=0;gx<width;gx++){const c=gy*width+gx;if(grid[gy]?.[gx]!==1||roomCells[c])continue;const cx=gx+.5,cy=gy+.5;let best=Infinity,near=null;for(const s of seg){const a=s.h?cx:cy,da=a-clamp(a,s.min,s.max),dc=(s.h?cy:cx)-s.center,d=da*da+dc*dc;if(d<best){best=d;near=s;}}if(!near||best>2.25)continue;const o=c*4;data[o]=near.along;data[o+1]=near.across;data[o+2]=near.len;data[o+3]=near.h?-1:-2;}
 return data;}
function same(data,a,b){const ka=kind(data[a*4+3]),kb=kind(data[b*4+3]);if(ka===0&&kb===0)return true;if(ka!==kb)return false;for(let i=0;i<4;i++)if(Math.abs(data[a*4+i]-data[b*4+i])>1e-5)return false;return true;}
function buildTransitionMask(grid,data,width,height){if(!Array.isArray(grid)||!data||data.length!==width*height*4||!Number.isInteger(width)||!Number.isInteger(height))throw new TypeError('Invalid ceiling transition data.');const mask=new Uint8Array(width*height*4),dirs=[[-1,0,0],[1,0,1],[0,-1,2],[0,1,3]];
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){const c=y*width+x;if(grid[y]?.[x]!==1||kind(data[c*4+3])===0)continue;for(const [dx,dy,k] of dirs){const nx=x+dx,ny=y+dy;if(nx<0||nx>=width||ny<0||ny>=height||grid[ny]?.[nx]!==1)continue;if(!same(data,c,ny*width+nx))mask[c*4+k]=255;}}return mask;}
function getRoomUv(x,y,w,h,a,cx=w*.5,cy=h*.5,p=.3){
 w=Math.max(w,1e-6);h=Math.max(h,1e-6);a=Math.max(a,1e-6);
 const r=w/h,s=1-clamp(p,0,1),ox=half((cx-w*.5)/w),oy=half((cy-h*.5)/h),edge=v=>clamp(v,0,1);
 // The full usable texture area spans the room; sampling stops at the image boundary.
 if(r>1.15)return{u:edge(x/w-ox*s),v:edge(y/h-oy*s),orientation:'horizontal'};
 if(r<.85)return{u:edge(y/h-oy*s),v:edge(1-x/w+ox*s),orientation:'vertical'};
 return{u:edge(.5+(x-w*.5)/h/a-ox*r/a*s),v:edge(y/h-oy*s),orientation:'square'};
}
function getCorridorUv(x,y,e,cx=e[3]>-1.5?e[0]+e[2]*.5:e[1]+1.5,cy=e[3]>-1.5?e[1]+1.5:e[0]+e[2]*.5,p=.3){
 const n=Math.max(e[2],1e-6),s=1-clamp(p,0,1),edge=v=>clamp(v,0,1);
 // Clamp-to-edge behavior: when the image reaches the room boundary it stops scrolling.
 if(e[3]>-1.5){const a=half((cx-e[0]-n*.5)/n),b=half((cy-e[1]-1.5)/3);return{u:edge((x-e[0])/n-a*s),v:edge((y-e[1])/3-b*s),orientation:'horizontal'};}
 const a=half((cy-e[0]-n*.5)/n),b=half((cx-e[1]-1.5)/3);
 return{u:edge((y-e[0])/n-a*s),v:edge((x-e[1])/3-b*s),orientation:'vertical'};
}
function getTransitionFade(x,y,e,w=.16){let d=1;if(e?.[0])d=Math.min(d,x);if(e?.[1])d=Math.min(d,1-x);if(e?.[2])d=Math.min(d,y);if(e?.[3])d=Math.min(d,1-y);const t=clamp(d/Math.max(w,1e-6),0,1);return t*t*(3-2*t);}
const api=Object.freeze({buildLayoutMap,buildTransitionMask,getRoomUv,getCorridorUv,getTransitionFade});root.BlackKnightCeilingReflectionLayout=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);