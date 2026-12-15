(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;root.BlackKnightCrystalPenitentEffects=api;})(globalThis,function(){
'use strict';
function clamp(value,min,max){return Math.max(min,Math.min(max,Number(value)||0));}
function getWaveRadius(progress,maxRadius){const t=clamp(progress,0,1);return Math.max(0,Number(maxRadius)||0)*(1-Math.pow(1-t,3));}
function intersectsExpandingWave(wave,target){
 if(!wave||!target||!(wave.radius>=0)||!(wave.halfWidth>0))return false;
 const cx=Number(wave.x),cy=Number(wave.y),left=target.x,right=target.x+target.width,top=target.y,bottom=target.y+target.height;
 const dx=Math.max(left-cx,0,cx-right),dy=Math.max(top-cy,0,cy-bottom),nearest=Math.hypot(dx,dy);
 const farthest=Math.max(Math.hypot(left-cx,top-cy),Math.hypot(right-cx,top-cy),Math.hypot(left-cx,bottom-cy),Math.hypot(right-cx,bottom-cy));
 return nearest<=wave.radius+wave.halfWidth&&farthest>=Math.max(0,(Number(wave.previousRadius)||0)-wave.halfWidth);
}
function isCrystalPixel(r,g,b,a){return a>28&&b>74&&g>56&&b>r*1.22&&g>r*1.16&&(b-g)<155;}
function extractShardTextures(THREE,atlasTexture){
 const image=atlasTexture?.image;if(!image?.width||!image?.height||typeof document==='undefined')return [];
 const cell=84,rows=[9,10,11,12],columns=[0,1,2,3,4,5,6,7,8],candidates=[];
 for(const row of rows)for(const column of columns){
  const source=document.createElement('canvas');source.width=cell;source.height=cell;
  const ctx=source.getContext('2d',{willReadFrequently:true});if(!ctx)continue;
  ctx.imageSmoothingEnabled=false;ctx.drawImage(image,column*cell,row*cell,cell,cell,0,0,cell,cell);
  let pixels;try{pixels=ctx.getImageData(0,0,cell,cell);}catch(_){continue;}
  const data=pixels.data,mask=new Uint8Array(cell*cell),visited=new Uint8Array(cell*cell);
  for(let i=0;i<cell*cell;i++){const p=i*4;if(isCrystalPixel(data[p],data[p+1],data[p+2],data[p+3]))mask[i]=1;}
  for(let start=0;start<mask.length;start++){
   if(!mask[start]||visited[start])continue;
   const stack=[start],points=[];visited[start]=1;let minX=cell,minY=cell,maxX=0,maxY=0;
   while(stack.length){
    const index=stack.pop(),x=index%cell,y=Math.floor(index/cell);points.push(index);
    minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);
    for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){
     if(!ox&&!oy)continue;const nx=x+ox,ny=y+oy;if(nx<0||ny<0||nx>=cell||ny>=cell)continue;
     const next=ny*cell+nx;if(mask[next]&&!visited[next]){visited[next]=1;stack.push(next);}
    }
   }
   const width=maxX-minX+1,height=maxY-minY+1,area=points.length,aspect=Math.max(width/height,height/width);
   if(area<7||width<3||height<7||width>50||height>66||aspect>5.5)continue;
   const output=document.createElement('canvas');output.width=width+4;output.height=height+4;const out=output.getContext('2d');if(!out)continue;
   const shardPixels=out.createImageData(output.width,output.height);
   for(const index of points){const x=index%cell-minX+2,y=Math.floor(index/cell)-minY+2,src=index*4,dst=(y*output.width+x)*4;shardPixels.data[dst]=data[src];shardPixels.data[dst+1]=data[src+1];shardPixels.data[dst+2]=data[src+2];shardPixels.data[dst+3]=data[src+3];}
   out.putImageData(shardPixels,0,0);
   const texture=new THREE.CanvasTexture(output);texture.colorSpace=THREE.SRGBColorSpace;texture.magFilter=THREE.NearestFilter;texture.minFilter=THREE.NearestFilter;texture.generateMipmaps=false;texture.needsUpdate=true;
   candidates.push({texture,score:area*(0.7+Math.min(3,aspect)*0.18)});
  }
 }
 candidates.sort((a,b)=>b.score-a.score);return candidates.slice(0,14).map(item=>item.texture);
}
function createRuntime(THREE,scene,options={}){
 if(!THREE||!scene)throw new TypeError('Crystal Penitent effects require THREE and a scene.');
 const tileSize=Number(options.tileSize)||64;let shardTextures=[],tell=null,wave=null;const fragments=[];
 const fragmentGeometry=new THREE.PlaneGeometry(1,1);
 const slideFillGeometry=new THREE.BufferGeometry();
 slideFillGeometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(18),3));
 const slideEdgeGeometry=new THREE.BufferGeometry();
 slideEdgeGeometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(12),3));
 const warningFillGeometry=new THREE.CircleGeometry(1,72),warningRingGeometry=new THREE.RingGeometry(0.965,1,88),warningInnerGeometry=new THREE.RingGeometry(0.72,0.735,88);
 const waveRingGeometry=new THREE.RingGeometry(0.86,1,96),waveInnerGeometry=new THREE.RingGeometry(0.65,0.675,96),discGeometry=new THREE.CircleGeometry(1,96);
 const warningFillMaterial=new THREE.MeshBasicMaterial({color:0x0e99b8,transparent:true,opacity:0.11,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
 const warningRingMaterial=new THREE.MeshBasicMaterial({color:0x55eaff,transparent:true,opacity:0.86,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
 const warningInnerMaterial=new THREE.MeshBasicMaterial({color:0x20bad6,transparent:true,opacity:0.48,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
 const waveRingMaterial=new THREE.MeshBasicMaterial({color:0x55edff,transparent:true,opacity:0.92,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
 const waveInnerMaterial=new THREE.MeshBasicMaterial({color:0x13b9e2,transparent:true,opacity:0.54,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
 const waveGlowMaterial=new THREE.MeshBasicMaterial({color:0x0d9eba,transparent:true,opacity:0.13,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
 const slideFillMaterial=new THREE.MeshBasicMaterial({color:0x087f9e,transparent:true,opacity:0.23,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
 const slideEdgeMaterial=new THREE.LineBasicMaterial({color:0x62efff,transparent:true,opacity:0.92,depthWrite:false,toneMapped:false});
 function makeFloorMesh(geometry,material,name){const mesh=new THREE.Mesh(geometry,material);mesh.rotation.x=-Math.PI/2;mesh.name=name;mesh.renderOrder=8.7;mesh.frustumCulled=false;return mesh;}
 const tellGroup=new THREE.Group();tellGroup.name='Crystal Penitent ground-slam warning area';tellGroup.visible=false;
 const tellFill=makeFloorMesh(warningFillGeometry,warningFillMaterial,'Ground-slam danger fill'),tellOuter=makeFloorMesh(warningRingGeometry,warningRingMaterial,'Ground-slam danger boundary'),tellInner=makeFloorMesh(warningInnerGeometry,warningInnerMaterial,'Ground-slam inner warning ring');
 tellGroup.add(tellFill,tellOuter,tellInner);scene.add(tellGroup);
 const waveGroup=new THREE.Group();waveGroup.name='Crystal Penitent expanding crystal shockwave';waveGroup.visible=false;
 const waveGlow=makeFloorMesh(discGeometry,waveGlowMaterial,'Crystal shockwave floor glow'),waveOuter=makeFloorMesh(waveRingGeometry,waveRingMaterial,'Expanding crystal shockwave front'),waveInner=makeFloorMesh(waveInnerGeometry,waveInnerMaterial,'Secondary crystal shockwave front');
 waveGroup.add(waveGlow,waveOuter,waveInner);scene.add(waveGroup);
 const slideGroup=new THREE.Group();slideGroup.name='Crystal Penitent straight-line slide strike';slideGroup.visible=false;
 const slideFill=new THREE.Mesh(slideFillGeometry,slideFillMaterial);slideFill.name='Crystal slide damage lane';
 const slideEdges=new THREE.LineSegments(slideEdgeGeometry,slideEdgeMaterial);slideEdges.name='Crystal slide lane borders';
 slideFill.renderOrder=8.82;slideEdges.renderOrder=8.86;slideFill.frustumCulled=false;slideEdges.frustumCulled=false;
 slideGroup.add(slideFill,slideEdges);scene.add(slideGroup);
 let slide=null;
 function setSlideGeometry(data){
  const x1=Number(data?.x1),z1=Number(data?.y1),x2=Number(data?.x2),z2=Number(data?.y2);
  const width=Math.max(1,Number(data?.width)||tileSize);
  const dx=x2-x1,dz=z2-z1,length=Math.hypot(dx,dz);
  if(!Number.isFinite(length)||length<0.01)return false;
  const px=-dz/length*width/2,pz=dx/length*width/2;
  const ax=x1+px,az=z1+pz,bx=x2+px,bz=z2+pz,cx=x2-px,cz=z2-pz,dx2=x1-px,dz2=z1-pz;
  const fill=slideFillGeometry.attributes.position.array;
  fill.set([ax,0,az,bx,0,bz,cx,0,cz,ax,0,az,cx,0,cz,dx2,0,dz2]);
  slideFillGeometry.attributes.position.needsUpdate=true;slideFillGeometry.computeVertexNormals();
  const edge=slideEdgeGeometry.attributes.position.array;
  edge.set([ax,0.002,az,bx,0.002,bz,dx2,0.002,dz2,cx,0.002,cz]);
  slideEdgeGeometry.attributes.position.needsUpdate=true;
  slideFillGeometry.computeBoundingSphere();slideEdgeGeometry.computeBoundingSphere();
  slideGroup.position.set(0,0.052,0);return true;
 }
 function setRadius(mesh,radius){mesh.scale.set(Math.max(0.001,radius),Math.max(0.001,radius),1);}
 function setAtlasTexture(texture){for(const old of shardTextures)old.dispose();shardTextures=extractShardTextures(THREE,texture);console.info('[Black Knight] Crystal Penitent extracted atlas fragments:',shardTextures.length);return shardTextures.length;}
 function beginTell(data){
  const radius=Number(data?.radius)||tileSize*1.65;if(!(radius>0))return false;if(wave)wave=null;
  tell={x:Number(data.x)||0,y:Number(data.y)||0,radius,durationMs:Number(data.durationMs)||1000,elapsedMs:0};
  tellGroup.position.set(tell.x,0.045,tell.y);tellGroup.visible=true;setRadius(tellFill,radius);setRadius(tellOuter,radius);setRadius(tellInner,radius);
  warningFillMaterial.opacity=0.1;warningRingMaterial.opacity=0.62;warningInnerMaterial.opacity=0.34;return true;
 }
 function cancelTell(){tell=null;tellGroup.visible=false;}
 function spawnFragments(x,z,count=34){
  if(!shardTextures.length)return;
  for(let index=0;index<count;index++){
   const angle=(index/count)*Math.PI*2+(Math.random()-0.5)*0.16,texture=shardTextures[Math.floor(Math.random()*shardTextures.length)];
   const material=new THREE.MeshBasicMaterial({map:texture,transparent:true,opacity:1,alphaTest:0.035,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
   const mesh=new THREE.Mesh(fragmentGeometry,material);mesh.name='Crystal Penitent atlas shard fragment';
   const startRadius=4+Math.random()*16,radialSpeed=88+Math.random()*100,tangent=(Math.random()-0.5)*48;
   const vx=Math.cos(angle)*radialSpeed-Math.sin(angle)*tangent,vz=Math.sin(angle)*radialSpeed+Math.cos(angle)*tangent;
   const width=7+Math.random()*13,height=15+Math.random()*28;
   mesh.position.set(x+Math.cos(angle)*startRadius,0.45+Math.random()*1.3,z+Math.sin(angle)*startRadius);
   mesh.rotation.set(-Math.PI/2,0,angle+(Math.random()-0.5)*0.9);mesh.scale.set(width,height,1);mesh.renderOrder=9.1;mesh.frustumCulled=false;scene.add(mesh);
   fragments.push({mesh,material,vx,vz,vy:38+Math.random()*85,spin:(Math.random()-0.5)*8,lifeMs:520+Math.random()*420,ageMs:0});
  }
 }
 function beginWave(data){
  cancelTell();const x=Number(data?.x)||0,z=Number(data?.y)||0,radius=Number(data?.radius)||tileSize*2.0;
  if(!(radius>0))return false;
  wave={x,z,radius,durationMs:Number(data?.durationMs)||380,halfWidth:Number(data?.halfWidth)||15,elapsedMs:0,previousRadius:0,currentRadius:0};
  waveGroup.position.set(x,0.065,z);waveGroup.visible=true;setRadius(waveGlow,1);setRadius(waveOuter,0.001);setRadius(waveInner,0.001);
  waveGlowMaterial.opacity=0.17;waveRingMaterial.opacity=0.96;waveInnerMaterial.opacity=0.55;spawnFragments(x,z,34);return true;
 }
 function beginSlide(data){
  if(!data||!setSlideGeometry(data))return false;
  slide={elapsedMs:0,finished:false,fadeRemainingMs:0,width:Number(data.width)||tileSize};
  slideGroup.visible=true;slideFillMaterial.opacity=0.2;slideEdgeMaterial.opacity=0.96;
  return true;
 }
 function updateSlide(lane){
  if(!slide||!lane)return false;
  return setSlideGeometry(lane);
 }
 function finishSlide(){
  if(!slide)return false;
  slide.finished=true;slide.fadeRemainingMs=220;
  return true;
 }
 function cancelSlide(){
  slide=null;slideGroup.visible=false;slideFillMaterial.opacity=0;slideEdgeMaterial.opacity=0;
 }
 function update(deltaMs){
  const dt=clamp(deltaMs,0,100);
  if(slide){
   slide.elapsedMs+=dt;
   if(slide.finished){
    slide.fadeRemainingMs=Math.max(0,slide.fadeRemainingMs-dt);
    const fade=slide.fadeRemainingMs/220;slideFillMaterial.opacity=0.2*fade;slideEdgeMaterial.opacity=0.96*fade;
    if(slide.fadeRemainingMs<=0)cancelSlide();
   }else{
    const pulse=0.5+0.5*Math.sin(slide.elapsedMs*0.022);
    slideFillMaterial.opacity=0.15+pulse*0.09;slideEdgeMaterial.opacity=0.72+pulse*0.25;
   }
  }
  if(tell){tell.elapsedMs+=dt;const progress=clamp(tell.elapsedMs/tell.durationMs,0,1),pulse=0.5+0.5*Math.sin(tell.elapsedMs*0.014);
   warningFillMaterial.opacity=0.07+progress*0.075+pulse*0.025;warningRingMaterial.opacity=0.54+progress*0.32+pulse*0.12;warningInnerMaterial.opacity=0.24+progress*0.3+pulse*0.08;tellGroup.visible=true;}
  if(wave){wave.previousRadius=wave.currentRadius;wave.elapsedMs+=dt;const progress=clamp(wave.elapsedMs/wave.durationMs,0,1);wave.currentRadius=getWaveRadius(progress,wave.radius);
   setRadius(waveOuter,wave.currentRadius);setRadius(waveInner,wave.currentRadius*0.74);setRadius(waveGlow,wave.currentRadius);
   const fade=1-progress;waveRingMaterial.opacity=0.9*fade;waveInnerMaterial.opacity=0.54*fade;waveGlowMaterial.opacity=0.15*fade;
   if(wave.elapsedMs>wave.durationMs+180){wave=null;waveGroup.visible=false;}}
  for(let index=fragments.length-1;index>=0;index--){const fragment=fragments[index];fragment.ageMs+=dt;const seconds=dt/1000;
   fragment.mesh.position.x+=fragment.vx*seconds;fragment.mesh.position.z+=fragment.vz*seconds;fragment.mesh.position.y=Math.max(0.08,fragment.mesh.position.y+fragment.vy*seconds);
   fragment.vy-=210*seconds;fragment.vx*=Math.pow(0.58,seconds);fragment.vz*=Math.pow(0.58,seconds);fragment.mesh.rotateZ(fragment.spin*seconds);
   const progress=clamp(fragment.ageMs/fragment.lifeMs,0,1);fragment.material.opacity=1-progress;
   if(progress>=1||(fragment.mesh.position.y<=0.081&&fragment.vy<0)){scene.remove(fragment.mesh);fragment.material.dispose();fragments.splice(index,1);}}
 }
 function getWave(){if(!wave||wave.elapsedMs>wave.durationMs+180)return null;return {x:wave.x,y:wave.z,radius:wave.currentRadius,previousRadius:wave.previousRadius,halfWidth:wave.halfWidth};}
 function getState(){return {tellVisible:tellGroup.visible,tellProgress:tell?clamp(tell.elapsedMs/tell.durationMs,0,1):0,waveActive:Boolean(getWave()),waveRadius:wave?.currentRadius||0,waveElapsedMs:wave?.elapsedMs||0,slideActive:Boolean(slide),slideFinished:Boolean(slide?.finished),slideFillOpacity:slideFillMaterial.opacity,slideEdgeOpacity:slideEdgeMaterial.opacity,fragmentCount:fragments.length,shardTextureCount:shardTextures.length};}
 function dispose(){cancelTell();cancelSlide();wave=null;waveGroup.visible=false;for(const f of fragments){scene.remove(f.mesh);f.material.dispose();}fragments.length=0;for(const t of shardTextures)t.dispose();shardTextures=[];scene.remove(tellGroup,waveGroup,slideGroup);warningFillGeometry.dispose();warningRingGeometry.dispose();warningInnerGeometry.dispose();waveRingGeometry.dispose();waveInnerGeometry.dispose();discGeometry.dispose();fragmentGeometry.dispose();slideFillGeometry.dispose();slideEdgeGeometry.dispose();warningFillMaterial.dispose();warningRingMaterial.dispose();warningInnerMaterial.dispose();waveRingMaterial.dispose();waveInnerMaterial.dispose();waveGlowMaterial.dispose();slideFillMaterial.dispose();slideEdgeMaterial.dispose();}
 return Object.freeze({setAtlasTexture,beginTell,beginWave,beginSlide,updateSlide,finishSlide,cancelSlide,cancelTell,update,getWave,getState,dispose});
}
return Object.freeze({getWaveRadius,intersectsExpandingWave,isCrystalPixel,extractShardTextures,createRuntime});
});