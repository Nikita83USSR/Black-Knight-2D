(function(root,factory){const api=factory(root);if(typeof module!=='undefined'&&module.exports)module.exports=api;root.BlackKnightCrystalPenitentAI=api;})(globalThis,function(root){
'use strict';
const PRESET=Object.freeze({
 id:'crystal-penitent',name:'Кристальный кающийся',aggressionMode:'aggressive',
 detectionRadiusTiles:7,viewAngle:360,requiresLineOfSight:true,reactionDelayMs:220,targetMemoryMs:5000,
 moveSpeedFactor:0.65,maxHp:300,widthTiles:2,heightTiles:2,bodyWidthFactor:0.68,bodyHeightFactor:0.68,
 comboDamage:3,comboCooldownMs:2850,lowHealthComboCooldownMs:2150,comboDurationMs:1312,comboFrameDurationMs:82,
 comboHitFrames:Object.freeze([Object.freeze({start:4,end:5,index:0}),Object.freeze({start:10,end:11,index:1})]),
 comboRangeTiles:1.55,comboWidthTiles:0.95,
 slamDamage:5,slamRadiusTiles:2.0,slamTriggerRangeTiles:2.6,slamMinimumRangeTiles:1.05,
 slamCooldownMs:8000,lowHealthSlamCooldownMs:6200,slamImpactFrame:5,slamFrameDurationMs:200,
 slamDurationMs:1800,slamWaveDurationMs:520,slamWaveBandWidth:18,
 slideDamage:4,slideFinisherDamage:5,slideMinimumRangeTiles:2.65,slideMaximumRangeTiles:4.75,
 slideMaximumDistanceTiles:4.45,slideStopOffsetTiles:0.36,slideSpeedFactor:1.75,
 slideCooldownMs:7600,lowHealthSlideCooldownMs:5600,slideWindupMs:320,
 slideFinisherDurationMs:680,slideFinisherRangeTiles:1.15,slideFinisherWidthTiles:1.05,
 slideLaneWidthTiles:1.1,slideLaneFadeMs:220,
 lowHealthRatio:0.35,stepSoundIntervalMs:360,presenceSoundIntervalMs:3600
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
 if(!room||!Number.isFinite(room.x)||!Number.isFinite(room.y)||!Number.isFinite(room.w)||!Number.isFinite(room.h))throw new TypeError('Crystal Penitent requires its portal-room bounds.');
 return {
  id:PRESET.id+'-'+nextBossId++,presetId:PRESET.id,name:PRESET.name,preset:PRESET,
  aggressionMode:PRESET.aggressionMode,provoked:false,x,y,width:tileSize*2,height:tileSize*2,visualScale:2,
  spawnX:x,spawnY:y,roomBounds:{x:room.x,y:room.y,w:room.w,h:room.h},
  moveSpeed:playerMoveSpeed*PRESET.moveSpeedFactor,detectionRadius:PRESET.detectionRadiusTiles*tileSize,
  hp:PRESET.maxHp,maxHp:PRESET.maxHp,canReceiveDamage:true,isDead:false,hitFlashMs:0,enraged:false,
  direction:'south',currentAnimation:'idle',currentFrame:0,animTime:0,visualAnimationKey:'',
  state:'idle',stateTimerMs:0,lastKnownTarget:null,targetMemoryRemainingMs:0,
  path:[],pathIndex:0,pathRefreshMs:0,pathTargetKey:'',
  comboCooldownRemainingMs:0,comboElapsedMs:0,comboHitFlags:[false,false],comboSoundFlags:[false,false],attackDirection:'south',
  slamCooldownRemainingMs:0,slamElapsedMs:0,slamResolved:false,slamHitPlayer:false,slamCenterX:x+tileSize,slamCenterY:y+tileSize,
  slideCooldownRemainingMs:0,slidePhase:'',slidePhaseRemainingMs:0,slideElapsedMs:0,slideFinisherElapsedMs:0,
  slideStartX:x+tileSize,slideStartY:y+tileSize,slideEndX:x+tileSize,slideEndY:y+tileSize,
  slideDirectionX:0,slideDirectionY:0,slideTravelDistance:0,slideTravelled:0,slideHitPlayer:false,
  slideLaneRemainingMs:0,slideFinisherHit:false,slideFinisherSoundPlayed:false,
  reinforcementsSpawned:false,
  stepSoundRemainingMs:0,presenceSoundRemainingMs:0,
  hitboxes:{body:{width:tileSize*2*PRESET.bodyWidthFactor,height:tileSize*2*PRESET.bodyHeightFactor},
   combo:{range:tileSize*PRESET.comboRangeTiles,crossWidth:tileSize*PRESET.comboWidthTiles,originAtCenter:true}}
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
  for(const [ox,oy] of offsets){const nx=cx+ox,ny=cy+oy;if(!isFootprintWalkable(grid,nx,ny,entity,world))continue;const next=ny*w+nx;if(previous[next]!==-1)continue;previous[next]=current;queue[tail++]=next;}
 }
 if(reached<0)return null;
 const path=[];let cursor=reached;while(cursor!==start){path.push({x:cursor%w,y:Math.floor(cursor/w)});cursor=previous[cursor];}
 path.push({x:sx,y:sy});path.reverse();return {path,target:targetKeys.get(reached)};
}
function findFootprintPath(grid,sx,sy,tx,ty,entity,world){return findPathToAnyFootprint(grid,sx,sy,[{x:tx,y:ty}],entity,world)?.path||[];}
function createApproachCandidates(target,size){
 const px=cellOf(target.x+target.width/2,size),py=cellOf(target.y+target.height/2,size);
 const raw=[{x:px-2,y:py-1},{x:px-2,y:py},{x:px+1,y:py-1},{x:px+1,y:py},{x:px-1,y:py-2},{x:px,y:py-2},{x:px-1,y:py+1},{x:px,y:py+1}],unique=new Map();
 for(const p of raw)unique.set(p.x+':'+p.y,p);return [...unique.values()];
}
function moveTowardsTarget(m,target,dt,world){
 const size=world.tileSize,cx=cellOf(m.x,size),cy=cellOf(m.y,size);
 const tx=cellOf(target.x+target.width/2,size),ty=cellOf(target.y+target.height/2,size),key=tx+':'+ty;
 m.pathRefreshMs-=dt;
 if(m.pathRefreshMs<=0||m.pathTargetKey!==key){
  const result=findPathToAnyFootprint(world.grid,cx,cy,createApproachCandidates(target,size),m,world);
  m.path=result?.path||[];m.pathIndex=Math.min(1,Math.max(0,m.path.length-1));m.pathTargetKey=key;m.pathRefreshMs=350;
 }
 if(m.path.length<=1||m.pathIndex>=m.path.length)return false;
 let waypoint=m.path[m.pathIndex],wx=waypoint.x*size,wy=waypoint.y*size,dx=wx-m.x,dy=wy-m.y,distance=Math.hypot(dx,dy);
 if(distance<=size*0.16&&m.pathIndex<m.path.length-1){m.pathIndex++;waypoint=m.path[m.pathIndex];wx=waypoint.x*size;wy=waypoint.y*size;dx=wx-m.x;dy=wy-m.y;distance=Math.hypot(dx,dy);}
 if(distance<0.5)return false;
 faceTarget(m,wx+m.width/2,wy+m.height/2);
 const step=Math.min(distance,m.moveSpeed*dt/1000);dx=dx/distance*step;dy=dy/distance*step;
 let movement={x:m.x+dx,y:m.y+dy};
 if(world.collision?.moveWithWallSlide)movement=world.collision.moveWithWallSlide(m,{dx,dy},world.grid,{tileSize:size,epsilon:world.epsilon||0.001,upperWallSegments:world.upperWallSegments||[]});
 const moved=Math.hypot(movement.x-m.x,movement.y-m.y)>0.001;m.x=movement.x;m.y=movement.y;if(!moved)m.pathRefreshMs=0;return moved;
}
function getPlayerCenter(p){return {x:p.x+p.width/2,y:p.y+p.height/2};}
function getCenterDistance(m,p){const t=getPlayerCenter(p);return Math.hypot(m.x+m.width/2-t.x,m.y+m.height/2-t.y);}
function makeResult(extra={}){return Object.assign({seesPlayer:false,attackHitbox:null,attackHitIndex:-1,attackDamage:PRESET.comboDamage,slamCircle:null,moved:false},extra);}
function beginCombo(m,p){
 const t=getPlayerCenter(p);faceTarget(m,t.x,t.y);m.attackDirection=m.direction;m.state='combo';m.currentAnimation='combo';
 m.comboElapsedMs=0;m.comboHitFlags=[false,false];m.comboSoundFlags=[false,false];
 m.comboCooldownRemainingMs=m.enraged?PRESET.lowHealthComboCooldownMs:PRESET.comboCooldownMs;m.pathRefreshMs=0;
 return makeResult({seesPlayer:true,comboStarted:true});
}
function beginSlam(m,p){
 const t=getPlayerCenter(p);faceTarget(m,t.x,t.y);m.attackDirection=m.direction;m.state='slam';m.currentAnimation='slam';
 m.slamElapsedMs=0;m.slamResolved=false;m.slamHitPlayer=false;m.slamCenterX=m.x+m.width/2;m.slamCenterY=m.y+m.height/2;
 m.slamCooldownRemainingMs=m.enraged?PRESET.lowHealthSlamCooldownMs:PRESET.slamCooldownMs;m.pathRefreshMs=0;
 return makeResult({seesPlayer:true,slamStarted:true,slamCenterX:m.slamCenterX,slamCenterY:m.slamCenterY,slamRadius:PRESET.slamRadiusTiles*(m.width/PRESET.widthTiles)});
}
function updateCombo(m,dt){m.comboElapsedMs+=dt;if(m.comboElapsedMs>=PRESET.comboDurationMs){m.state='chase';m.currentAnimation='idle';m.pathRefreshMs=0;}return makeResult({seesPlayer:true});}
function beginSlide(m,p,world){
 const target=getPlayerCenter(p),centerX=m.x+m.width/2,centerY=m.y+m.height/2;
 let dx=target.x-centerX,dy=target.y-centerY,distance=Math.hypot(dx,dy);
 if(distance<0.001)return makeResult();
 dx/=distance;dy/=distance;faceTarget(m,target.x,target.y);
 const tile=world.tileSize,travelDistance=Math.max(tile*0.7,Math.min(tile*PRESET.slideMaximumDistanceTiles,distance-tile*PRESET.slideStopOffsetTiles));
 m.attackDirection=m.direction;m.slideDirectionX=dx;m.slideDirectionY=dy;
 m.slideStartX=centerX;m.slideStartY=centerY;
 m.slideEndX=centerX+dx*travelDistance;m.slideEndY=centerY+dy*travelDistance;
 m.slideTravelDistance=travelDistance;m.slideTravelled=0;m.slideElapsedMs=0;
 m.slidePhase='windup';m.slidePhaseRemainingMs=PRESET.slideWindupMs;m.slideFinisherElapsedMs=0;
 m.slideHitPlayer=false;m.slideLaneRemainingMs=0;m.slideFinisherHit=false;m.slideFinisherSoundPlayed=false;
 m.slideCooldownRemainingMs=m.enraged?PRESET.lowHealthSlideCooldownMs:PRESET.slideCooldownMs;
 m.state='slide';m.currentAnimation='idle';m.currentFrame=0;m.animTime=0;m.visualAnimationKey='';m.pathRefreshMs=0;
 const durationMs=PRESET.slideWindupMs+travelDistance/(Math.max(1,m.moveSpeed*PRESET.slideSpeedFactor))*1000+PRESET.slideFinisherDurationMs+PRESET.slideLaneFadeMs;
 return makeResult({seesPlayer:true,slideStarted:true,slidePath:{
  x1:m.slideStartX,y1:m.slideStartY,x2:m.slideEndX,y2:m.slideEndY,
  width:tile*PRESET.slideLaneWidthTiles,durationMs
 }});
}
function beginSlideFinisher(m){
 m.slidePhase='finisher';m.state='slide-finisher';m.slideFinisherElapsedMs=0;
 m.slideLaneRemainingMs=PRESET.slideLaneFadeMs;
 m.currentAnimation='slideFinisher';m.currentFrame=0;m.animTime=0;m.visualAnimationKey='';
 m.pathRefreshMs=0;
 return makeResult({seesPlayer:true,slideFinisherStarted:true});
}
function updateSlide(m,dt,world){
 if(m.slidePhase==='windup'){
  m.slidePhaseRemainingMs=Math.max(0,m.slidePhaseRemainingMs-dt);
  if(m.slidePhaseRemainingMs<=0){
   m.slidePhase='travel';m.currentAnimation='slide';m.currentFrame=0;m.animTime=0;m.visualAnimationKey='';
   return makeResult({seesPlayer:true,slideTravelStarted:true});
  }
  return makeResult({seesPlayer:true});
 }
 if(m.slidePhase!=='travel')return beginSlideFinisher(m);
 m.slideElapsedMs+=dt;
 const remaining=Math.max(0,m.slideTravelDistance-m.slideTravelled);
 const step=Math.min(remaining,m.moveSpeed*PRESET.slideSpeedFactor*dt/1000);
 if(step>0.01){
  const dx=m.slideDirectionX*step,dy=m.slideDirectionY*step;
  let movement={x:m.x+dx,y:m.y+dy};
  if(world.collision?.moveWithWallSlide)movement=world.collision.moveWithWallSlide(m,{dx,dy},world.grid,{tileSize:world.tileSize,epsilon:world.epsilon||0.001,upperWallSegments:world.upperWallSegments||[]});
  const actualX=movement.x-m.x,actualY=movement.y-m.y;
  const along=actualX*m.slideDirectionX+actualY*m.slideDirectionY;
  const across=Math.abs(actualX*m.slideDirectionY-actualY*m.slideDirectionX);
  const blocked=along<step*0.38||across>Math.max(2.5,step*0.28);
  if(!blocked&&along>0.01){m.x=movement.x;m.y=movement.y;m.slideTravelled=Math.min(m.slideTravelDistance,m.slideTravelled+along);}
  else return beginSlideFinisher(m);
 }
 const finished=m.slideTravelled>=m.slideTravelDistance-1||m.slideElapsedMs>1250;
 if(finished)return beginSlideFinisher(m);
 return makeResult({seesPlayer:true,moved:step>0.01,slideTraveling:true});
}
function updateSlideFinisher(m,dt){
 m.slideFinisherElapsedMs+=dt;m.slideLaneRemainingMs=Math.max(0,m.slideLaneRemainingMs-dt);
 if(m.slideFinisherElapsedMs>=PRESET.slideFinisherDurationMs){
  m.state='chase';m.slidePhase='';m.currentAnimation='idle';m.pathRefreshMs=0;
 }
 return makeResult({seesPlayer:true});
}
function getSlideLane(m){
 if(!m||m.isDead)return null;
 const traveling=m.state==='slide'&&m.slidePhase==='travel';
 const lingering=m.state==='slide-finisher'&&m.slideLaneRemainingMs>0;
 if(!traveling&&!lingering)return null;
 const centerX=m.x+m.width/2,centerY=m.y+m.height/2;
 return {x1:m.slideStartX,y1:m.slideStartY,x2:centerX,y2:centerY,width:m.width/PRESET.widthTiles*PRESET.slideLaneWidthTiles,damage:PRESET.slideDamage};
}
function getSlideFinisherAttack(m,world){
 if(!m||m.isDead||m.state!=='slide-finisher'||!world?.combat||m.currentFrame<1||m.currentFrame>2||m.slideFinisherHit)return null;
 return {attackHitbox:world.combat.createDirectionalAttackHitbox(m,m.attackDirection,{
  range:world.tileSize*PRESET.slideFinisherRangeTiles,
  crossWidth:world.tileSize*PRESET.slideFinisherWidthTiles,originAtCenter:true
 }),attackDamage:PRESET.slideFinisherDamage,soundStarted:!m.slideFinisherSoundPlayed};
}
function markSlideHit(m){if(!m||m.slideHitPlayer)return false;m.slideHitPlayer=true;return true;}
function markSlideFinisherHit(m){if(!m||m.slideFinisherHit)return false;m.slideFinisherHit=true;return true;}
function updateSlam(m,dt){m.slamElapsedMs+=dt;if(m.slamElapsedMs>=PRESET.slamDurationMs){m.state='chase';m.currentAnimation='idle';m.pathRefreshMs=0;}return makeResult({seesPlayer:true});}
function getComboAttack(m,p,world){
 if(!m||m.isDead||m.state!=='combo'||!world?.combat)return null;
 const hit=PRESET.comboHitFrames.find(entry=>m.currentFrame>=entry.start&&m.currentFrame<=entry.end);
 if(!hit||m.comboHitFlags[hit.index])return null;
 const soundStarted=!m.comboSoundFlags[hit.index];m.comboSoundFlags[hit.index]=true;
 return {attackHitbox:world.combat.createDirectionalAttackHitbox(m,m.attackDirection,{range:world.tileSize*PRESET.comboRangeTiles,crossWidth:world.tileSize*PRESET.comboWidthTiles,originAtCenter:true}),attackHitIndex:hit.index,attackDamage:PRESET.comboDamage,soundStarted};
}
function resolveSlamImpact(m){
 if(!m||m.isDead||m.state!=='slam'||m.slamResolved||m.currentAnimation!=='slam'||m.currentFrame<PRESET.slamImpactFrame)return null;
 m.slamResolved=true;return {x:m.slamCenterX,y:m.slamCenterY,radius:(m.width/PRESET.widthTiles)*PRESET.slamRadiusTiles,durationMs:PRESET.slamWaveDurationMs,halfWidth:PRESET.slamWaveBandWidth};
}
function canSeePlayer(m,p,world){
 const shared=root.BlackKnightMonsterAI,t=getPlayerCenter(p),cx=m.x+m.width/2,cy=m.y+m.height/2;
 if(Math.hypot(t.x-cx,t.y-cy)>m.detectionRadius)return false;
 // A boss tracks the player in every direction; its pathfinding may turn its
 // back while routing around pillars, so facing must never erase aggro.
 if(shared?.hasLineOfSight&&world?.grid){
  return shared.hasLineOfSight(world.grid,cellOf(cx,world.tileSize),cellOf(cy,world.tileSize),
   cellOf(t.x,world.tileSize),cellOf(t.y,world.tileSize));
 }
 return true;
}
function updateBoss(m,p,deltaMs,world){
 if(!m)return makeResult();if(m.isDead){m.state='dead';m.currentAnimation='death';return makeResult();}
 const dt=clamp(deltaMs,0,100);
 m.comboCooldownRemainingMs=Math.max(0,m.comboCooldownRemainingMs-dt);m.slamCooldownRemainingMs=Math.max(0,m.slamCooldownRemainingMs-dt);m.slideCooldownRemainingMs=Math.max(0,m.slideCooldownRemainingMs-dt);
 m.stepSoundRemainingMs=Math.max(0,m.stepSoundRemainingMs-dt);m.presenceSoundRemainingMs=Math.max(0,m.presenceSoundRemainingMs-dt);
 if(m.hitFlashMs>0)m.hitFlashMs=Math.max(0,m.hitFlashMs-dt);
 let enteredEnrage=false;
 if(!m.enraged&&m.hp/m.maxHp<=PRESET.lowHealthRatio){m.enraged=true;enteredEnrage=true;m.comboCooldownRemainingMs=Math.min(m.comboCooldownRemainingMs,PRESET.lowHealthComboCooldownMs);m.slamCooldownRemainingMs=Math.min(m.slamCooldownRemainingMs,PRESET.lowHealthSlamCooldownMs);m.slideCooldownRemainingMs=Math.min(m.slideCooldownRemainingMs,PRESET.lowHealthSlideCooldownMs);}
 const finish=result=>{if(enteredEnrage)result.enteredEnrage=true;return result;};
 if(m.state==='combo')return finish(updateCombo(m,dt));if(m.state==='slam')return finish(updateSlam(m,dt));
 if(m.state==='slide')return finish(updateSlide(m,dt,world));if(m.state==='slide-finisher')return finish(updateSlideFinisher(m,dt));
 const sees=canSeePlayer(m,p,world);if(sees){m.lastKnownTarget=getPlayerCenter(p);m.targetMemoryRemainingMs=PRESET.targetMemoryMs;}else m.targetMemoryRemainingMs=Math.max(0,m.targetMemoryRemainingMs-dt);
 if(sees&&m.state==='idle'){const t=getPlayerCenter(p);faceTarget(m,t.x,t.y);m.state='alert';m.stateTimerMs=0;m.currentAnimation='idle';return finish(makeResult({seesPlayer:true,awakened:true}));}
 if(m.state==='alert'){if(!sees){m.state=m.targetMemoryRemainingMs>0?'search':'idle';m.stateTimerMs=0;}else{const t=getPlayerCenter(p);faceTarget(m,t.x,t.y);m.stateTimerMs+=dt;if(m.stateTimerMs<PRESET.reactionDelayMs)return finish(makeResult({seesPlayer:true}));m.state='chase';}}
 if(m.state==='search'&&(!m.lastKnownTarget||m.targetMemoryRemainingMs<=0))m.state='idle';
 const hasTarget=sees||(m.targetMemoryRemainingMs>0&&m.lastKnownTarget);if(!hasTarget){m.state='idle';m.currentAnimation='idle';return finish(makeResult());}
 const target=sees?p:{x:m.lastKnownTarget.x-p.width/2,y:m.lastKnownTarget.y-p.height/2,width:p.width,height:p.height};
 const distance=getCenterDistance(m,target),gap=world.combat.gapBetween(world.combat.getBodyHitbox(m),world.combat.getBodyHitbox(target));
 if(sees&&m.slideCooldownRemainingMs<=0&&distance>=world.tileSize*PRESET.slideMinimumRangeTiles&&distance<=world.tileSize*PRESET.slideMaximumRangeTiles)return finish(beginSlide(m,p,world));
 if(sees&&m.slamCooldownRemainingMs<=0&&distance>=world.tileSize*PRESET.slamMinimumRangeTiles&&distance<=world.tileSize*PRESET.slamTriggerRangeTiles)return finish(beginSlam(m,p));
 if(sees&&m.comboCooldownRemainingMs<=0&&gap<=world.tileSize*0.38)return finish(beginCombo(m,p));
 const moved=moveTowardsTarget(m,target,dt,world);m.currentAnimation=moved?'walk':'idle';
 const stepSound=Boolean(moved&&m.stepSoundRemainingMs<=0);if(stepSound)m.stepSoundRemainingMs=PRESET.stepSoundIntervalMs;
 const presenceSound=Boolean(m.state==='chase'&&m.presenceSoundRemainingMs<=0);if(presenceSound)m.presenceSoundRemainingMs=PRESET.presenceSoundIntervalMs;
 return finish(makeResult({seesPlayer:sees,moved,stepSound,presenceSound}));
}
function provoke(m,attacker){
 if(!m||m.isDead)return false;m.provoked=true;
 if(attacker&&Number.isFinite(attacker.x)&&Number.isFinite(attacker.y)){const t=getPlayerCenter(attacker);m.lastKnownTarget=t;m.targetMemoryRemainingMs=PRESET.targetMemoryMs;if(m.state==='idle')m.state='chase';if(!['combo','slam','slide','slide-finisher'].includes(m.state))faceTarget(m,t.x,t.y);}
 return true;
}
function markComboHit(m,index){if(!m||!Array.isArray(m.comboHitFlags)||(index!==0&&index!==1))return false;m.comboHitFlags[index]=true;return true;}
function clampPoint(value,min,max){return Math.max(min,Math.min(max,value));}
function intersectsCircleAabb(circle,target){
 if(!circle||!target||!(circle.radius>0))return false;
 const x=clampPoint(circle.x,target.x,target.x+target.width),y=clampPoint(circle.y,target.y,target.y+target.height);
 const dx=circle.x-x,dy=circle.y-y;return dx*dx+dy*dy<=circle.radius*circle.radius;
}
function intersectsSlideLane(lane,target){
 if(!lane||!target||!(lane.width>0))return false;
 const pad=lane.width/2,left=target.x-pad,right=target.x+target.width+pad,top=target.y-pad,bottom=target.y+target.height+pad;
 const dx=lane.x2-lane.x1,dy=lane.y2-lane.y1;let tMin=0,tMax=1;
 const clip=(p,q)=>{if(Math.abs(p)<1e-9)return q>=0;const r=q/p;if(p<0){if(r>tMax)return false;if(r>tMin)tMin=r;}else{if(r<tMin)return false;if(r<tMax)tMax=r;}return true;};
 return clip(-dx,lane.x1-left)&&clip(dx,right-lane.x1)&&clip(-dy,lane.y1-top)&&clip(dy,bottom-lane.y1)&&tMax>=tMin;
}
function intersectsExpandingWave(wave,target){
 if(!wave||!target||!(wave.radius>=0)||!(wave.halfWidth>0))return false;
 const cx=Number(wave.x),cy=Number(wave.y),left=target.x,right=target.x+target.width,top=target.y,bottom=target.y+target.height;
 const dx=Math.max(left-cx,0,cx-right),dy=Math.max(top-cy,0,cy-bottom),nearest=Math.hypot(dx,dy);
 const farthest=Math.max(Math.hypot(left-cx,top-cy),Math.hypot(right-cx,top-cy),Math.hypot(left-cx,bottom-cy),Math.hypot(right-cx,bottom-cy));
 const inner=Math.max(0,(Number(wave.previousRadius)||0)-wave.halfWidth);return nearest<=wave.radius+wave.halfWidth&&farthest>=inner;
}
return Object.freeze({PRESET,createBoss,updateBoss,provoke,markComboHit,getComboAttack,resolveSlamImpact,getSlideLane,getSlideFinisherAttack,markSlideHit,markSlideFinisherHit,isFootprintWalkable,findFootprintPath,createApproachCandidates,intersectsCircleAabb,intersectsSlideLane,intersectsExpandingWave});
});