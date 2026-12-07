/**
 * Virtual-ceiling UV layout for generated rooms and three-tile corridors.
 * Float RGBA per tile: room=[x,y,width,height], corridor=[along,across,length,-1/-2].
 */
(function attachCeilingReflectionLayout(root) {
    'use strict';
    const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
    function buildLayoutMap(grid,rooms,connections,width,height) {
        if(!Array.isArray(grid)||!Array.isArray(rooms)||!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1)
            throw new TypeError('A valid dungeon grid, rooms and map dimensions are required.');
        const data=new Float32Array(width*height*4), roomCells=new Uint8Array(width*height);
        for(const room of rooms) {
            const x0=Number(room.x),y0=Number(room.y),w=Number(room.w),h=Number(room.h);
            if(![x0,y0,w,h].every(Number.isFinite)||w<=0||h<=0)continue;
            for(let y=Math.max(0,Math.floor(y0));y<Math.min(height,Math.ceil(y0+h));y++)
                for(let x=Math.max(0,Math.floor(x0));x<Math.min(width,Math.ceil(x0+w));x++) {
                    if(grid[y]?.[x]!==1)continue;
                    const cell=y*width+x,offset=cell*4;
                    data[offset]=x0;data[offset+1]=y0;data[offset+2]=w;data[offset+3]=h;roomCells[cell]=1;
                }
        }
        const segments=[];
        for(const connection of Array.isArray(connections)?connections:[]) {
            const route=connection?.route;if(!Array.isArray(route))continue;
            for(let i=1;i<route.length;i++) {
                const a=route[i-1],b=route[i];if(!a||!b)continue;
                const dx=Number(b.x)-Number(a.x),dy=Number(b.y)-Number(a.y);
                if((Math.abs(dx)<1e-6)===(Math.abs(dy)<1e-6))continue;
                if(Math.abs(dy)<1e-6)segments.push({
                    horizontal:true,min:Math.min(a.x,b.x)+.5,max:Math.max(a.x,b.x)+.5,
                    center:a.y+.5,along:Math.min(a.x,b.x)+.5,across:a.y-1,length:Math.abs(dx)
                });
                else segments.push({
                    horizontal:false,min:Math.min(a.y,b.y)+.5,max:Math.max(a.y,b.y)+.5,
                    center:a.x+.5,along:Math.min(a.y,b.y)+.5,across:a.x-1,length:Math.abs(dy)
                });
            }
        }
        for(let y=0;y<height;y++)for(let x=0;x<width;x++) {
            const cell=y*width+x;if(grid[y]?.[x]!==1||roomCells[cell])continue;
            const cx=x+.5,cy=y+.5;let nearest=null,best=Infinity;
            for(const segment of segments) {
                const along=segment.horizontal?cx:cy;
                const da=along-clamp(along,segment.min,segment.max);
                const dc=(segment.horizontal?cy:cx)-segment.center;
                const distance=da*da+dc*dc;
                if(distance<best){best=distance;nearest=segment;}
            }
            if(!nearest||best>2.25)continue;
            const offset=cell*4;
            data[offset]=nearest.along;data[offset+1]=nearest.across;data[offset+2]=nearest.length;
            data[offset+3]=nearest.horizontal?-1:-2;
        }
        return data;
    }
    function getRoomUv(localX,localY,roomWidth,roomHeight,textureAspect) {
        const w=Math.max(roomWidth,1e-6),h=Math.max(roomHeight,1e-6),ratio=w/h,aspect=Math.max(textureAspect,1e-6);
        if(ratio>1.15)return {u:localX/w,v:localY/h,orientation:'horizontal'};
        if(ratio<.85)return {u:localY/h,v:1-localX/w,orientation:'vertical'};
        return {u:.5+(localX-w*.5)/h/aspect,v:localY/h,orientation:'square'};
    }
    function getCorridorUv(gridX,gridY,entry) {
        const length=Math.max(entry[2],1e-6);
        return entry[3]>-1.5
            ? {u:(gridX-entry[0])/length,v:(gridY-entry[1])/3,orientation:'horizontal'}
            : {u:(gridY-entry[0])/length,v:(gridX-entry[1])/3,orientation:'vertical'};
    }
    const api=Object.freeze({buildLayoutMap,getRoomUv,getCorridorUv});
    root.BlackKnightCeilingReflectionLayout=api;
    if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
