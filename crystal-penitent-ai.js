(function(root,factory){const api=factory(root);if(typeof module!=='undefined'&&module.exports)module.exports=api;root.BlackKnightCrystalPenitentAI=api;})(globalThis,function(root){
'use strict';
const PRESET=Object.freeze({
 id:'crystal-penitent',name:'Кристальный кающийся',aggressionMode:'aggressive',
 detectionRadiusTiles:5,viewAngle:155,requiresLineOfSight:true,reactionDelayMs:260,targetMemoryMs:2800,
 moveSpeedFactor:0.55,maxHp:300,widthTiles:2,heightTiles:2,bodyWidthFactor:0.68,bodyHeightFactor:0.68,
 comboDamage:3,comboCooldownMs:3200,comboDurationMs:1420,
 comboWindows:Object.freeze([Object.freeze({start:300,end:520,index:0}),Object.freeze({start:780,end:1020,index:1})]),
 comboRangeTiles:1.55,comboWidthTiles:0.95,slamDamage:5,slamRadiusTiles:1.65,
 slamTriggerRangeTiles:2.6,slamMinimumRangeTiles:1.05,slamCooldownMs:9000,slamImpactMs:1000,slamDurationMs:1900
});
let nextBossId=1;
function clamp(v,min,max){return Math.max(min,Math.min(max,Number(v)||0));}
function cellOf(v,size){return Math.floor(v/size);}
function faceTarget(m,x,y){
 const dx=x-(m.x+m.width/2),dy=y-(m.y+m.height/2);
 if(Math.abs(dx)>Math.abs(dy))m.direction=dx>=0?'east':'west';
 else if(Math.abs(dx)+Math.abs(dy)>0.001)m.direction=dy>=0?'south':'north';
 return m.direction;
}
function createBoss(x,y,options={}){
 const tileSize=Number(options.tileSize)||64,playerMoveSpeed=Number(options.playerMoveSpeed)||300,room=options.room;
 if(!room||!Number.isFinite(room.x)||!Number.isFinite(room.y)||!Number.isFinite(room.w)||!Number.isFinite(room.h))
  throw new TypeError('Crystal Penitent requires its portal-room bounds.');
 return {
  id:PRESET.id+'-'+nextBossId++,presetId:PRESET.id,name:PRESET.name,preset:PRESET,
  aggressionMode:PRESET.aggressionMode,provoked:false,x,y,width:tileSize*2,height:tileSize*2,visualScale:2,
  spawnX:x,spawnY:y,roomBounds:{x:room.x,y:room.y,w:room.w,h:room.h},
  moveSpeed:playerMoveSpeed*PRESET.moveSpeedFactor,detectionRadius:PRESET.detectionRadiusTiles*tileSize,
  hp:PRESET.maxHp,maxHp:PRESET.maxHp,canReceiveDamage:true,isDead:false,hitFlashMs:0,
  direction:'south',currentAnimation:'idle',currentFrame:0,animTime:0,visualAnimationKey:'',
  state:'idle',stateTimerMs:0,lastKnownTarget:null,targetMemoryRemainingMs:0,
  path:[],pathIndex:0,pathRefreshMs:0,pathTargetKey:'',
  comboCooldownRemainingMs:0,comboElapsedMs:0,comboHitFlags:[false,false],attackDirection:'south',
  slamCooldownRemainingMs:0,slamElapsedMs:0,slamResolved:false,slamCenterX:x+tileSize,slamCenterY:y+tileSize,
  hitboxes:{
   body:{width:tileSize*2*PRESET.bodyWidthFactor,height:tileSize*2*PRESET.bodyHeightFactor},
   combo:{range:tileSize*PRESET.comboRangeTiles,crossWidth:tileSize*PRESET.comboWidthTiles,originAtCenter:true}
  }
 };
}
function getFootprint(entity,tileSize){return {width:Math.max(1,Math.ceil(entity.width/tileSize)),height:Math.max(1,Math.ceil(entity.height/tileSize))};}
function isFootprintWalkable(grid,x,y,entity,world){
 if(!Array.isArray(grid)||!grid.length)return false;
 const size=Number(world?.tileSize)||64,fp=getFootprint(entity,size),width=grid[0]?.length||0,height=grid.length;
 if(x<0||y<0||x+fp.width>width||y+fp.height>height)return false;
 const room=world?.room||entity.roomBounds;
 if(room&&(x<room.x||y<room.y||x+fp.width>room.x+room.w||y+fp.height>room.y+room.h))return false;
 for(let oy=0;oy<fp.height;oy++)for(let ox=0;ox<fp.width;ox++)if(grid[y+oy]?.[x+ox]!==1)return false;
 return true;
}
function findPathToAnyFootprint(grid,sx,sy,targets,entity,world){
 if(!Array.isArray(grid)||!grid.length||!Array.isArray(targets)||!targets.length||!isFootprintWalkable(grid,sx,sy,entity,world))return null;
 const h=grid.length,w=grid[0]?.length||0,total=w*h,previous=new Int32Array(total);previous.fill(-1);
 const queue=new Int32Array(total),targetKeys=new Map();
 for(const t of targets)if(Number.isInteger(t?.x)&&Number.isInteger(t?.y)&&isFootprintWalkable(grid,t.x,t.y,entity,world))targetKeys.set(t.y*w+t.x,t);
 if(!targetKeys.size)return null;
 const start=sy*w+sx;let head=0,tail=0,reached=-1;queue[tail++]=start;previous[start]=start;
 const offsets=[[0,-1],[1,0],[0,1],[-1,0]];
 while(head<tail){
  const current=queue[head++];if(targetKeys.has(current)){reached=current;break;}
  const cx=current%w,cy=Math.floor(current/w);
  for(const [ox,oy] of offsets){
   const nx=cx+ox,ny=cy+oy;if(!isFootprintWalkable(grid,nx,ny,entity,world))continue;
   const next=ny*w+nx;if(previous[next]!==-1)continue;previous[next]=current;queue[tail++]=next;
  }
 }
 if(reached<0)return null;
 const path=[];let cursor=reached;
 while(cursor!==start){path.push({x:cursor%w,y:Math.floor(cursor/w)});cursor=previous[cursor];}
 path.push({x:sx,y:sy});path.reverse();return {path,target:targetKeys.get(reached)};
}
function findFootprintPath(grid,sx,sy,tx,ty,entity,world){
 return findPathToAnyFootprint(grid,sx,sy,[{x:tx,y:ty}],entity,world)?.path||[];
}
function createApproachCandidates(target,size){
 const px=cellOf(target.x+target.width/2,size),py=cellOf(target.y+target.height/2,size);
 const raw=[
  {x:px-2,y:py-1},{x:px-2,y:py},{x:px+1,y:py-1},{x:px+1,y:py},
  {x:px-1,y:py-2},{x:px,y:py-2},{x:px-1,y:py+1},{x:px,y:py+1}
 ],unique=new Map();
 for(const p of raw)unique.set(p.x+':'+p.y,p);
 return [...unique.values()];
}
function moveTowardsTarget(m,target,dt,world){
 const size=world.tileSize,cx=cellOf(m.x,size),cy=cellOf(m.y,size);
 const tx=cellOf(target.x+target.width/2,size),ty=cellOf(target.y+target.height/2,size),key=tx+':'+ty;
 m.pathRefreshMs-=dt;
 if(m.pathRefreshMs<=0||m.pathTargetKey!==key){
  const result=findPathToAnyFootprint(world.grid,cx,cy,createApproachCandidates(target,size),m,world);
  m.path=result?.path||[];m.pathIndex=Math.min(1,Math.max(0,m.path.length-1));
  m.pathTargetKey=key;m.pathRefreshMs=350;
 }
 if(m.path.length<=1||m.pathIndex>=m.path.length)return false;
 let waypoint=m.path[m.pathIndex],wx=waypoint.x*size,wy=waypoint.y*size,dx=wx-m.x,dy=wy-m.y,distance=Math.hypot(dx,dy);
 if(distance<=size*0.16&&m.pathIndex<m.path.length-1){
  m.pathIndex++;waypoint=m.path[m.pathIndex];wx=waypoint.x*size;wy=waypoint.y*size;
  dx=wx-m.x;dy=wy-m.y;distance=Math.hypot(dx,dy);
 }
 if(distance<0.5)return false;
 faceTarget(m,wx+m.width/2,wy+m.height/2);
 const step=Math.min(distance,m.moveSpeed*dt/1000);dx=dx/distance*step;dy=dy/distance*step;
 let movement={x:m.x+dx,y:m.y+dy};
 if(world.collision?.moveWithWallSlide)movement=world.collision.moveWithWallSlide(m,{dx,dy},world.grid,{
  tileSize:size,epsilon:world.epsilon||0.001,upperWallSegments:world.upperWallSegments||[]
 });
 const moved=Math.hypot(movement.x-m.x,movement.y-m.y)>0.001;m.x=movement.x;m.y=movement.y;
 if(!moved)m.pathRefreshMs=0;return moved;
}
function getPlayerCenter(p){return {x:p.x+p.width/2,y:p.y+p.height/2};}
function getCenterDistance(m,p){const t=getPlayerCenter(p);return Math.hypot(m.x+m.width/2-t.x,m.y+m.height/2-t.y);}
function beginCombo(m,p){
 const t=getPlayerCenter(p);faceTarget(m,t.x,t.y);m.attackDirection=m.direction;m.state='combo';m.currentAnimation='combo';
 m.comboElapsedMs=0;m.comboHitFlags=[false,false];m.comboCooldownRemainingMs=PRESET.comboCooldownMs;m.pathRefreshMs=0;
 return {seesPlayer:true,attackHitbox:null,attackHitIndex:-1,attackDamage:PRESET.comboDamage,slamCircle:null,moved:false};
}
function beginSlam(m,p){
 const t=getPlayerCenter(p);faceTarget(m,t.x,t.y);m.attackDirection=m.direction;m.state='slam';m.currentAnimation='slam';
 m.slamElapsedMs=0;m.slamResolved=false;m.slamCenterX=m.x+m.width/2;m.slamCenterY=m.y+m.height/2;
 m.slamCooldownRemainingMs=PRESET.slamCooldownMs;m.pathRefreshMs=0;
 return {seesPlayer:true,attackHitbox:null,attackHitIndex:-1,slamCircle:null,moved:false};
}
function updateCombo(m,dt,world){
 m.comboElapsedMs+=dt;let hitIndex=-1;
 for(const w of PRESET.comboWindows)if(m.comboElapsedMs>=w.start&&m.comboElapsedMs<=w.end&&!m.comboHitFlags[w.index]){hitIndex=w.index;break;}
 const hitbox=hitIndex>=0?world.combat.createDirectionalAttackHitbox(m,m.attackDirection,{
  range:world.tileSize*PRESET.comboRangeTiles,crossWidth:world.tileSize*PRESET.comboWidthTiles,originAtCenter:true
 }):null;
 if(m.comboElapsedMs>=PRESET.comboDurationMs){m.state='chase';m.currentAnimation='idle';m.pathRefreshMs=0;}
 return {seesPlayer:true,attackHitbox:hitbox,attackHitIndex:hitIndex,attackDamage:PRESET.comboDamage,slamCircle:null,moved:false};
}
function updateSlam(m,dt){
 m.slamElapsedMs+=dt;let slamCircle=null;
 if(!m.slamResolved&&m.slamElapsedMs>=PRESET.slamImpactMs){
  m.slamResolved=true;const size=m.width/PRESET.widthTiles;
  slamCircle={x:m.slamCenterX,y:m.slamCenterY,radius:size*PRESET.slamRadiusTiles};
 }
 if(m.slamElapsedMs>=PRESET.slamDurationMs){m.state='chase';m.currentAnimation='idle';m.pathRefreshMs=0;}
 return {seesPlayer:true,attackHitbox:null,attackHitIndex:-1,slamCircle,slamDamage:PRESET.slamDamage,moved:false};
}
function canSeePlayer(m,p,world){
 const shared=root.BlackKnightMonsterAI;
 if(shared?.isPlayerVisible)return shared.isPlayerVisible(m,p,world.grid,world.tileSize);
 return getCenterDistance(m,p)<=m.detectionRadius;
}
function updateBoss(m,p,deltaMs,world){
 if(!m)return {seesPlayer:false,attackHitbox:null,attackHitIndex:-1,slamCircle:null,moved:false};
 if(m.isDead){m.state='dead';m.currentAnimation='death';return {seesPlayer:false,attackHitbox:null,attackHitIndex:-1,slamCircle:null,moved:false};}
 const dt=clamp(deltaMs,0,100);
 m.comboCooldownRemainingMs=Math.max(0,m.comboCooldownRemainingMs-dt);
 m.slamCooldownRemainingMs=Math.max(0,m.slamCooldownRemainingMs-dt);
 if(m.hitFlashMs>0)m.hitFlashMs=Math.max(0,m.hitFlashMs-dt);
 if(m.state==='combo')return updateCombo(m,dt,world);
 if(m.state==='slam')return updateSlam(m,dt);
 const sees=canSeePlayer(m,p,world);
 if(sees){m.lastKnownTarget=getPlayerCenter(p);m.targetMemoryRemainingMs=PRESET.targetMemoryMs;}
 else m.targetMemoryRemainingMs=Math.max(0,m.targetMemoryRemainingMs-dt);
 if(sees&&m.state==='idle'){
  const target=getPlayerCenter(p);faceTarget(m,target.x,target.y);m.state='alert';m.stateTimerMs=0;m.currentAnimation='idle';
  return {seesPlayer:sees,attackHitbox:null,attackHitIndex:-1,slamCircle:null,moved:false};
 }
 if(m.state==='alert'){
  if(!sees){m.state=m.targetMemoryRemainingMs>0?'search':'idle';m.stateTimerMs=0;}
  else{
   const target=getPlayerCenter(p);faceTarget(m,target.x,target.y);m.stateTimerMs+=dt;
   if(m.stateTimerMs<PRESET.reactionDelayMs)return {seesPlayer:sees,attackHitbox:null,attackHitIndex:-1,slamCircle:null,moved:false};
   m.state='chase';
  }
 }
 if(m.state==='search'&&(!m.lastKnownTarget||m.targetMemoryRemainingMs<=0))m.state='idle';
 const hasTarget=sees||(m.targetMemoryRemainingMs>0&&m.lastKnownTarget);
 if(!hasTarget){m.state='idle';m.currentAnimation='idle';return {seesPlayer:sees,attackHitbox:null,attackHitIndex:-1,slamCircle:null,moved:false};}
 const target=sees?p:{x:m.lastKnownTarget.x-p.width/2,y:m.lastKnownTarget.y-p.height/2,width:p.width,height:p.height};
 const distance=getCenterDistance(m,target);
 const gap=world.combat.gapBetween(world.combat.getBodyHitbox(m),world.combat.getBodyHitbox(target));
 if(sees&&m.slamCooldownRemainingMs<=0&&distance>=world.tileSize*PRESET.slamMinimumRangeTiles&&distance<=world.tileSize*PRESET.slamTriggerRangeTiles)return beginSlam(m,p);
 if(sees&&m.comboCooldownRemainingMs<=0&&gap<=world.tileSize*0.38)return beginCombo(m,p);
 const moved=moveTowardsTarget(m,target,dt,world);m.currentAnimation=moved?'walk':'idle';
 return {seesPlayer:sees,attackHitbox:null,attackHitIndex:-1,slamCircle:null,moved};
}
function provoke(m,attacker){
 if(!m||m.isDead)return false;m.provoked=true;
 if(attacker&&Number.isFinite(attacker.x)&&Number.isFinite(attacker.y)){
  const target=getPlayerCenter(attacker);m.lastKnownTarget=target;m.targetMemoryRemainingMs=PRESET.targetMemoryMs;
  if(m.state==='idle')m.state='chase';
  // Keep the committed attack direction stable while a punch or ground-slam tell is playing.
  if(m.state!=='combo'&&m.state!=='slam')faceTarget(m,target.x,target.y);
 }
 return true;
}
function markComboHit(m,index){
 if(!m||!Array.isArray(m.comboHitFlags)||(index!==0&&index!==1))return false;
 m.comboHitFlags[index]=true;return true;
}
function intersectsCircleAabb(circle,target){
 if(!circle||!target||!(circle.radius>0))return false;
 const x=clamp(circle.x,target.x,target.x+target.width),y=clamp(circle.y,target.y,target.y+target.height);
 const dx=circle.x-x,dy=circle.y-y;return dx*dx+dy*dy<=circle.radius*circle.radius;
}
return Object.freeze({PRESET,createBoss,updateBoss,provoke,markComboHit,isFootprintWalkable,findFootprintPath,createApproachCandidates,intersectsCircleAabb});
});