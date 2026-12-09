const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const clouds=require('../sky-clouds.js');
function run(){
 assert.equal(clouds.CONFIG.initiallyVisible,false,'clouds must start disabled');
 assert.equal(clouds.CONFIG.textureCount,4);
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
 assert.ok(source.includes('THREE.ClampToEdgeWrapping'));
 assert.ok(source.includes('transparent:true'));
 assert.ok(source.includes('depthTest:true')&&source.includes('depthWrite:false'));
 assert.ok(source.includes('fbm(')&&source.includes('fineWarp'),'cloud silhouettes must morph rather than scroll as rigid cards');
 assert.ok(source.includes('uMoonUv')&&source.includes('moonGlow')&&source.includes('moonFacing'));
 assert.ok(source.includes('CONFIG.renderOrder+index')&&source.includes('CONFIG.cloudDepth'));
 for(const name of ['fx-cloudalpha-01.png','fx-cloudalpha-04.png','fx-cloudalpha-07.png','fx-cloudalpha-10.png']){
  assert.ok(fs.statSync(path.join(__dirname,'..','assets','sky','clouds',name)).size>100000,'missing cloud texture '+name);
 }
}
run();
console.log('Sky clouds tests passed.');
