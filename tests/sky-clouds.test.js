const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const clouds=require('../sky-clouds.js');
const moon=require('../sky-moon.js');
function run(){
 assert.equal(clouds.CONFIG.initiallyVisible,true,'clouds must be enabled by default');
 assert.equal(clouds.CONFIG.textureCount,4);
 assert.ok(clouds.CONFIG.planeCoverage >= 1.05 && clouds.CONFIG.planeCoverage <= 1.2,
  'cloud surface must extend beyond the viewport without exposing its card edges');
 assert.ok(clouds.CONFIG.renderOrder > -999 && clouds.CONFIG.renderOrder < 0,
  'clouds must render after the Moon but remain depth-tested behind opaque dungeon surfaces');
 assert.ok(clouds.CLOUD_LAYOUT.every(layer=>layer.uvScaleX>=1.7&&layer.uvScaleX<=2.1&&layer.uvScaleY>=1.8&&layer.uvScaleY<=2.1),
  'each alpha mask must form a compact cloud bank rather than a screen-wide band');
 assert.ok(new Set(clouds.CLOUD_LAYOUT.map(layer=>layer.offsetX)).size===4&&
  new Set(clouds.CLOUD_LAYOUT.map(layer=>layer.offsetY)).size===4,
  'cloud banks must be spatially separated in both screen axes');
 assert.ok(clouds.CONFIG.cloudDepth < moon.CONFIG.depthBelowFloor - moon.CONFIG.radius,
  'the entire cloud plane must stay behind the Moon far-side extent to prevent a moving circular intersection');
 assert.ok(clouds.CONFIG.cloudDepth > -520,
  'clouds must remain in front of the distant star layers');
 assert.ok(clouds.CLOUD_LAYOUT.every(layer=>Math.abs(layer.offsetX)>=0.25&&Math.abs(layer.offsetY)>=0.2),
  'each cloud bank must be offset away from the center so the formations do not merge into one strip');
 assert.equal(clouds.TEXTURE_PATHS.length,4);
 assert.equal(clouds.CLOUD_LAYOUT.length,4);
 assert.ok(clouds.CLOUD_LAYOUT.every(layer=>layer.opacity>0&&layer.opacity<0.5&&layer.uvScaleY>=1.7),
  'cloud banks remain translucent and compact instead of forming one continuous screen-wide band');
 const angle=clouds.getCloudPlaneRotation(900,520);
 assert.ok(angle < -1.0 && angle > -1.3,'cloud plane must face the angled camera, not point upward');
 assert.equal(clouds.getCloudPlaneRotation(0,520),null);
 assert.ok(clouds.TEXTURE_PATHS.every(url=>url.startsWith('./assets/sky/clouds/')&&!url.startsWith('http')));
 const source=fs.readFileSync(path.join(__dirname,'..','sky-clouds.js'),'utf8');
 assert.ok(source.includes('THREE.TextureLoader'));
 assert.ok(source.includes('THREE.ClampToEdgeWrapping'));
 assert.ok(source.includes('lessThan(uv,vec2(0.0))')&&source.includes('greaterThan(uv,vec2(1.0))'),
  'out-of-range UVs must be discarded instead of stretching alpha edge pixels into visible bands');
 assert.ok(!source.includes('THREE.RepeatWrapping'),
  'the alpha maps must not create repeat seams across the horizon');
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
