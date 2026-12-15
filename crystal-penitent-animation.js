(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;root.BlackKnightCrystalPenitentAnimation=api;})(globalThis,function(){
'use strict';
const IDLE_DIRECTIONS=Object.freeze(['south','south-east','east','north-east','north','north-west','west','south-west']);
const CARDINAL_DIRECTIONS=Object.freeze(['south','east','north','west']);
function makeFrames(row,count,w,h){return Array.from({length:count},(_,column)=>({x:column*w,y:row*h,w,h}));}
function createAnimationSet(manifest){
 const character=manifest?.character,sheet=manifest?.spritesheet,w=Number(sheet?.cell_size?.width),h=Number(sheet?.cell_size?.height),cols=Number(sheet?.columns),rows=sheet?.rows;
 if(character?.size?.width!==64||character?.size?.height!==64||!sheet?.path||w!==84||h!==84||cols!==16||!Array.isArray(rows)||rows.length!==17||sheet.sheet_size?.width!==cols*w||sheet.sheet_size?.height!==rows.length*h)throw new Error('Crystal Penitent atlas has unsupported dimensions.');
 const rotationRowIndex=rows.findIndex(row=>row.type==='rotations'),rotation=rows[rotationRowIndex];
 if(!rotation||rotation.frame_count!==8||!Array.isArray(rotation.directions)||rotation.directions.length!==8||IDLE_DIRECTIONS.some((d,i)=>rotation.directions[i]!==d))throw new Error('Crystal Penitent atlas must contain all eight idle rotations.');
 const animations={
  idle:{byDirection:{},length:1,speed:180,loop:true},
  walk:{byDirection:{},length:8,speed:105,loop:true},
  combo:{byDirection:{},length:16,speed:82,loop:false},
  slide:{byDirection:{},length:6,speed:60,loop:false},
  slideFinisher:{byDirection:{},length:7,speed:82,loop:false},
  slam:{byDirection:{},length:9,speed:200,loop:false},
  death:{byDirection:{},length:9,speed:120,loop:false}
 };
 IDLE_DIRECTIONS.forEach((d,i)=>{animations.idle.byDirection[d]=[{x:i*w,y:rotationRowIndex*h,w,h}];});
 const definitions=[
  {kind:'death',matches:s=>/stagger backward|collapse flat/i.test(s),count:9},
  {kind:'walk',matches:s=>/^walking$/i.test(s),count:8},
  {kind:'slam',matches:s=>/smash both fists/i.test(s),count:9},
  {kind:'combo',matches:s=>/^two punch combo$/i.test(s),count:16}
 ];
 for(const def of definitions){
  const by=animations[def.kind].byDirection;
  rows.forEach((row,index)=>{
   if(row.type!=='animation'||!def.matches(String(row.animation||'')))return;
   if(!CARDINAL_DIRECTIONS.includes(row.direction)||Number(row.frame_count)!==def.count)throw new Error('Crystal Penitent '+def.kind+' row is invalid.');
   if(by[row.direction])throw new Error('Duplicate Crystal Penitent '+def.kind+' row for '+row.direction+'.');
   by[row.direction]=makeFrames(index,def.count,w,h);
  });
  for(const d of CARDINAL_DIRECTIONS)if(!by[d])throw new Error('Crystal Penitent atlas is missing '+def.kind+' for '+d+'.');
 }
 for(const d of CARDINAL_DIRECTIONS){
  animations.slide.byDirection[d]=animations.combo.byDirection[d].slice(0,6);
  animations.slideFinisher.byDirection[d]=animations.combo.byDirection[d].slice(9,16);
 }
 return Object.freeze({animations,events:Object.freeze({
  comboHits:Object.freeze([{frame:4,endFrame:5},{frame:10,endFrame:11}]),
  slideFirstPunchFrames:Object.freeze([0,1,2,3,4,5]),
  slideFinisherFrames:Object.freeze([9,10,11,12,13,14,15]),
  slamImpactFrame:5
 }),cellWidth:w,cellHeight:h,artworkWidth:character.size.width,artworkHeight:character.size.height});
}
function advance(entity,set,deltaMs){
 const animations=set?.animations;if(!entity||!animations)return null;
 const kind=animations[entity.currentAnimation]?entity.currentAnimation:'idle';
 const direction=IDLE_DIRECTIONS.includes(entity.direction)?entity.direction:(CARDINAL_DIRECTIONS.includes(entity.direction)?entity.direction:'south');
 const clip=animations[kind],frames=clip.byDirection[direction]||clip.byDirection.south;if(!frames?.length)return null;
 const key=kind+':'+direction;
 if(entity.visualAnimationKey!==key){entity.visualAnimationKey=key;entity.currentFrame=0;entity.animTime=0;}
 if(frames.length>1){
  entity.animTime=Math.max(0,Number(entity.animTime)||0)+Math.max(0,Number(deltaMs)||0);
  let steps=0;
  while(entity.animTime>=clip.speed&&steps<frames.length*2){
   if(entity.currentFrame<frames.length-1)entity.currentFrame++;
   else if(clip.loop)entity.currentFrame=0;
   else{entity.animTime=0;break;}
   entity.animTime-=clip.speed;steps++;
  }
 }else{entity.currentFrame=0;entity.animTime=0;}
 return frames[Math.min(entity.currentFrame,frames.length-1)];
}
return Object.freeze({IDLE_DIRECTIONS,CARDINAL_DIRECTIONS,createAnimationSet,advance});
});