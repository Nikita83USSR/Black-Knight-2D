const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const clouds=require('../sky-clouds.js');
const moon=require('../sky-moon.js');
function run(){
 assert.equal(clouds.CONFIG.initiallyVisible,false,'clouds must start disabled');
 assert.equal(clouds.CONFIG.textureCount,4);
 assert.ok(clouds.CONFIG.planeCoverage >= 1 && clouds.CONFIG.planeCoverage <= 1.2,
  'cloud surface must span the full visible sky area');
 assert.ok(clouds.CONFIG.renderOrder > -999 && clouds.CONFIG.renderOrder < 0,
  'clouds must appear in front of the Moon and behind opaque dungeon surfaces');
 assert.ok(clouds.CLOUD_LAYOUT.every(layer=>layer.uvScaleX>=1&&layer.uvScaleX<=1.2),
  'each cloud alpha map must span almost the full screen width');
 assert.ok(clouds.CONFIG.cloudDepth < 0 &&
  clouds.CONFIG.cloudDepth > moon.CONFIG.depthBelowFloor + moon.CONFIG.radius,
  'cloud plane must stay behind dungeon geometry but in front of the Moon near-side limb');
 const horizontalOffsets=clouds.CLOUD_LAYOUT.map(layer=>layer.offsetX);
 assert.ok(Math.max(...horizontalOffsets)-Math.min(...horizontalOffsets)>=0.7,
  'cloud banks must be spread across the visible horizon');
 assert.equal(clouds.TEXTURE_PATHS.length,4);
 assert.equal(clouds.CLOUD_LAYOUT.length,4);
 assert.ok(clouds.CLOUD_LAYOUT.every(layer=>layer.opacity>0&&layer.opacity<0.5&&layer.uvScaleY>layer.uvScaleX),
  'cloud layers remain translucent and vertically compressed into distant side-view bands');
 const angle=clouds.getCloudPlaneRotation(900,520);
 assert.ok(angle < -1.0 && angle > -1.3,'cloud plane must face the angled camera, not point upward');
 assert.equal(clouds.getCloudPlaneRotation(0,520),null);
 assert.ok(clouds.TEXTURE_PATHS.every(url=>url.startsWith('./assets/sky/clouds/')&&!url.startsWith('http')));
 const source=fs.readFileSync(path.join(__dirname,'..','sky-clouds.js'),'utf8');
 assert.ok(source.includes('THREE.TextureLoader'));
 assert.ok(source.includes('THREE.RepeatWrapping'));
 assert.ok(source.includes('texture.wrapT=THREE.ClampToEdgeWrapping'),
  'horizontal tiling must not introduce vertical texture-edge bands');
 assert.ok(source.includes('transparent:true'));
 assert.ok(source.includes('depthTest:true')&&source.includes('depthWrite:false'));
 assert.ok(source.includes('fbm(')&&source.includes('fineWarp'),'cloud silhouettes must morph rather than scroll as rigid cards');
 assert.ok(source.includes('smoothstep(0.01,0.68,rawDensity)'),
  'cloud alpha threshold must preserve medium-opacity detail instead of erasing it');
 assert.ok(source.includes('uMoonUv')&&source.includes('moonGlow')&&source.includes('facing'));
 assert.ok(source.includes('CONFIG.renderOrder+index')&&source.includes('CONFIG.cloudDepth'));
 for(const name of ['fx-cloudalpha-01.png','fx-cloudalpha-04.png','fx-cloudalpha-07.png','fx-cloudalpha-10.png']){
  assert.ok(fs.statSync(path.join(__dirname,'..','assets','sky','clouds',name)).size>100000,'missing cloud texture '+name);
 }
}
run();
console.log('Sky clouds tests passed.');
