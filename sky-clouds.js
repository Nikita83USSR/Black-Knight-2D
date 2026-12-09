/* Black Knight — distant, moonlit cloud bank. CC0 alpha maps + slow shader morphing. */
(function attachBlackKnightClouds(root) {
    const CONFIG = Object.freeze({
        cloudDepth: -56, parallax: 0.055, planeCoverage: 1.12,
        // After the Moon, before opaque dungeon surfaces.
        renderOrder: -980, initiallyVisible: false, textureCount: 4
    });
    const TEXTURE_PATHS = Object.freeze([
        './assets/sky/clouds/fx-cloudalpha-01.png?v=cloud-separated-banks-no-dpr-stripe-05',
        './assets/sky/clouds/fx-cloudalpha-04.png?v=cloud-separated-banks-no-dpr-stripe-05',
        './assets/sky/clouds/fx-cloudalpha-07.png?v=cloud-separated-banks-no-dpr-stripe-05',
        './assets/sky/clouds/fx-cloudalpha-10.png?v=cloud-separated-banks-no-dpr-stripe-05'
    ]);
    const CLOUD_LAYOUT = Object.freeze([
        // Four compact banks are deliberately distributed over the view instead of
        // stacking four viewport-sized alpha masks into one continuous horizontal strip.
        Object.freeze({ texture: 2, uvScaleX: 1.78, uvScaleY: 1.88, offsetX: 0.31, offsetY: -0.27, opacity: 0.29, drift: 0.0026, phase: 0.6, z: 0.00 }),
        Object.freeze({ texture: 0, uvScaleX: 1.88, uvScaleY: 1.98, offsetX: -0.33, offsetY: 0.29, opacity: 0.25, drift: -0.0020, phase: 1.9, z: 0.12 }),
        Object.freeze({ texture: 1, uvScaleX: 1.96, uvScaleY: 1.82, offsetX: 0.35, offsetY: 0.24, opacity: 0.26, drift: 0.0022, phase: 3.3, z: 0.24 }),
        Object.freeze({ texture: 3, uvScaleX: 1.86, uvScaleY: 2.04, offsetX: -0.29, offsetY: -0.31, opacity: 0.23, drift: -0.0018, phase: 4.7, z: 0.36 })
    ]);
    const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
    function getCloudPlaneRotation(cameraHeight, cameraDepth) {
        if (![cameraHeight, cameraDepth].every(Number.isFinite) || cameraHeight <= 0 || cameraDepth <= 0) return null;
        return -Math.atan2(cameraHeight, cameraDepth);
    }
    function progress(value, start, end) {
        const range = end - start;
        return range <= 1e-6 ? 0 : clamp((value - start) / range, 0, 1);
    }
    const VERTEX_SHADER = [
        'varying vec2 vUv;',
        'void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }'
    ].join('\n');
    const FRAGMENT_SHADER = [
        'uniform sampler2D uCloudMap;',
        'uniform float uTime, uOpacity, uPhase, uMoonEnabled;',
        'uniform vec2 uUvScale, uUvOffset, uMoonUv, uPlaneAspect;',
        'uniform vec3 uShadowColor, uMoonColor;',
        'varying vec2 vUv;',
        'float hash21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }',
        'float noise2d(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); f=f*f*(3.0-2.0*f); float a=hash21(i); float b=hash21(i+vec2(1.0,0.0)); float c=hash21(i+vec2(0.0,1.0)); float d=hash21(i+vec2(1.0,1.0)); return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }',
        'float fbm(vec2 p){ float v=0.0; float a=0.5; for(int i=0;i<3;i++){v+=noise2d(p)*a;p=p*2.03+vec2(13.7,9.2);a*=0.5;} return v; }',
        'void main(){',
        ' float t=uTime; vec2 domain=(vUv-0.5)*vec2(4.3,6.1);',
        ' vec2 warp=vec2(fbm(domain+vec2(t*0.028+uPhase,-uPhase*0.4)),fbm(domain+vec2(uPhase*0.7,-t*0.022)))-0.5;',
        ' vec2 fineWarp=vec2(fbm(domain*2.1+vec2(-t*0.046,uPhase+4.0)),fbm(domain*2.3+vec2(uPhase+8.0,t*0.039)))-0.5;',
        ' vec2 uv=(vUv-0.5)*uUvScale+0.5+uUvOffset+warp*vec2(0.055,0.070)+fineWarp*vec2(0.014,0.020);',
        ' if(any(lessThan(uv,vec2(0.0)))||any(greaterThan(uv,vec2(1.0)))) discard;',
        ' float rawDensity=texture2D(uCloudMap,uv).a;',
        ' float d=smoothstep(0.01,0.68,rawDensity); d=clamp(d*1.22,0.0,1.0); if(d<0.004) discard;',
        ' vec2 texel=vec2(0.006,0.009);',
        ' float l=texture2D(uCloudMap,clamp(uv-vec2(texel.x,0.0),vec2(0.0),vec2(1.0))).a; float r=texture2D(uCloudMap,clamp(uv+vec2(texel.x,0.0),vec2(0.0),vec2(1.0))).a;',
        ' float b=texture2D(uCloudMap,clamp(uv-vec2(0.0,texel.y),vec2(0.0),vec2(1.0))).a; float u=texture2D(uCloudMap,clamp(uv+vec2(0.0,texel.y),vec2(0.0),vec2(1.0))).a;',
        ' vec2 grad=vec2(r-l,u-b)*uUvScale; vec2 toMoon=(uMoonUv-vUv)*uPlaneAspect;',
        ' float moonGlow=uMoonEnabled*exp(-dot(toMoon,toMoon)*26.0);',
        ' float edge=smoothstep(0.025,0.20,length(grad));',
        ' float facing=max(dot(normalize(grad+vec2(0.00001)),normalize(toMoon+vec2(0.00001))),0.0);',
        ' float silver=clamp(0.28+moonGlow*0.72+edge*facing*moonGlow*1.05,0.0,1.0);',
        ' vec3 color=mix(uShadowColor,uMoonColor,silver); gl_FragColor=vec4(color,d*uOpacity);',
        '}'
    ].join('\n');

    function createMaterial(THREE, texture, layout) {
        return new THREE.ShaderMaterial({
            uniforms: {
                uCloudMap:{value:texture}, uTime:{value:0}, uOpacity:{value:layout.opacity}, uPhase:{value:layout.phase},
                uUvScale:{value:new THREE.Vector2(layout.uvScaleX,layout.uvScaleY)},
                uUvOffset:{value:new THREE.Vector2(layout.offsetX,layout.offsetY)},
                uMoonUv:{value:new THREE.Vector2(0.5,0.5)},
                uPlaneAspect:{value:new THREE.Vector2(1.6,1)}, uMoonEnabled:{value:0},
                uShadowColor:{value:new THREE.Color(0x536176)},
                uMoonColor:{value:new THREE.Color(0xdce8f7)}
            },
            vertexShader:VERTEX_SHADER, fragmentShader:FRAGMENT_SHADER,
            transparent:true, depthTest:true, depthWrite:false, side:THREE.DoubleSide, toneMapped:false
        });
    }
    function unavailable() {
        return Object.freeze({available:false,ready:Promise.resolve(false),update(){},setVisible(){return false;},dispose(){},
            getStatus:()=>({available:false,loaded:false,visible:false,textureCount:0})});
    }
    function create(THREE,parent,camera,options={}) {
        if(!THREE||!parent||!camera) return unavailable();
        const grid=Array.isArray(options.grid)?options.grid:[];
        if(!grid.length) return unavailable();
        const tileSize=Math.max(1,Number(options.tileSize)||64);
        const gridWidth=Math.max(0,...grid.map(row=>Array.isArray(row)?row.length:0));
        const worldWidth=gridWidth*tileSize, worldDepth=grid.length*tileSize;
        const cameraHeight=Math.max(1,Number(options.cameraHeight)||900);
        const cameraDepth=Math.max(1,Number(options.cameraDepth)||520);
        const cameraDistance=Math.hypot(cameraHeight,cameraDepth);
        const initial=options.initialTarget||{};
        const halfW=Math.max(1,Math.abs(camera.right-camera.left)*0.5);
        const halfH=Math.max(1,Math.abs(camera.top-camera.bottom)*0.5);
        const halfD=halfH*cameraDistance/cameraHeight;
        const minX=halfW, maxX=Math.max(minX,worldWidth-halfW);
        const minZ=halfD, maxZ=Math.max(minZ,worldDepth-halfD);
        const startX=clamp(Number.isFinite(initial.x)?initial.x:worldWidth*0.5,minX,maxX);
        const startZ=clamp(Number.isFinite(initial.z)?initial.z:worldDepth*0.5,minZ,maxZ);

        const group=new THREE.Group();
        group.name='Black Knight — distant moonlit cloud bank';
        group.rotation.x=getCloudPlaneRotation(cameraHeight,cameraDepth);
        group.position.set(startX,CONFIG.cloudDepth,startZ+CONFIG.cloudDepth*cameraDepth/cameraHeight);
        group.visible=false; parent.add(group);

        let disposed=false, requestedVisible=false, loaded=false, failed=false, time=0;
        let geometry=null, planeWidth=0, planeHeight=0;
        const textures=[], layers=[];
        let resolveReady;
        const ready=new Promise(resolve=>{resolveReady=resolve;});

        function ensureGeometry(){
            const width=Math.max(1,Math.abs(camera.right-camera.left)*CONFIG.planeCoverage);
            const height=Math.max(1,Math.abs(camera.top-camera.bottom)*CONFIG.planeCoverage);
            if(geometry&&Math.abs(width-planeWidth)<0.5&&Math.abs(height-planeHeight)<0.5)return;
            const next=new THREE.PlaneGeometry(width,height);
            for(const layer of layers) layer.mesh.geometry=next;
            geometry?.dispose(); geometry=next; planeWidth=width; planeHeight=height;
        }
        function configureTexture(texture){
            if(THREE.SRGBColorSpace) texture.colorSpace=THREE.SRGBColorSpace;
            texture.wrapS=THREE.ClampToEdgeWrapping; texture.wrapT=THREE.ClampToEdgeWrapping;
            texture.magFilter=THREE.LinearFilter; texture.minFilter=THREE.LinearMipmapLinearFilter;
            texture.generateMipmaps=true; texture.needsUpdate=true; return texture;
        }
        function setVisible(enabled){
            if(disposed)return false;
            requestedVisible=Boolean(enabled); group.visible=requestedVisible&&loaded; return true;
        }
        function update(targetXValue,targetZValue,deltaMs=0,moonWorldPosition=null){
            if(disposed||!loaded)return;
            const tx=Number(targetXValue),tz=Number(targetZValue);
            if(!Number.isFinite(tx)||!Number.isFinite(tz))return;
            ensureGeometry();
            const hw=Math.abs(camera.right-camera.left)*0.5, hh=Math.abs(camera.top-camera.bottom)*0.5;
            const hd=hh*cameraDistance/cameraHeight;
            const px=progress(tx,startX,Math.max(hw,worldWidth-hw));
            const pz=progress(tz,startZ,Math.max(hd,worldDepth-hd));
            const sx=hw*CONFIG.parallax*px, sy=hh*CONFIG.parallax*pz;
            group.position.set(tx+sx,CONFIG.cloudDepth,tz+(sy*cameraDistance+CONFIG.cloudDepth*cameraDepth)/cameraHeight);
            if(!group.visible)return;
            time+=clamp(Number.isFinite(deltaMs)?deltaMs:0,0,80)/1000;
            group.updateMatrixWorld(true);
            let moonX=0.5,moonY=0.5,moonVisible=false;
            if(moonWorldPosition&&[moonWorldPosition.x,moonWorldPosition.y,moonWorldPosition.z].every(Number.isFinite)){
                const local=new THREE.Vector3(moonWorldPosition.x,moonWorldPosition.y,moonWorldPosition.z);
                group.worldToLocal(local);
                moonX=0.5+local.x/planeWidth; moonY=0.5+local.y/planeHeight;
                moonVisible=moonX>-0.05&&moonX<1.05&&moonY>-0.05&&moonY<1.05;
            }
            const aspect=planeWidth/Math.max(1,planeHeight);
            for(const layer of layers){
                const u=layer.material.uniforms, spec=layer.layout;
                const swell=Math.sin(time*0.045+spec.phase)*0.018;
                const sway=Math.sin(time*0.032+spec.phase*1.7)*0.012;
                u.uTime.value=time;
                u.uUvOffset.value.set(spec.offsetX+time*spec.drift,spec.offsetY+sway);
                u.uUvScale.value.set(spec.uvScaleX*(1+swell),spec.uvScaleY*(1-swell*0.7));
                u.uMoonUv.value.set(moonX,moonY);
                u.uPlaneAspect.value.set(aspect,1);
                u.uMoonEnabled.value=moonVisible?1:0;
            }
        }
        function dispose(){
            if(disposed)return; disposed=true; parent.remove(group);
            for(const layer of layers)layer.material.dispose();
            geometry?.dispose(); for(const texture of textures)texture.dispose();
        }

        Promise.all(TEXTURE_PATHS.map(url=>new Promise(resolve=>{
            new THREE.TextureLoader().load(url,
                texture=>resolve(configureTexture(texture)),undefined,
                error=>{console.warn('[BlackKnightClouds] Could not load cloud map:',url,error);resolve(null);});
        }))).then(loadedTextures=>{
            const good=loadedTextures.filter(Boolean);
            if(!good.length||disposed){failed=true;resolveReady(false);return;}
            textures.push(...good); ensureGeometry();
            CLOUD_LAYOUT.forEach((layout,index)=>{
                const texture=loadedTextures[layout.texture]||good[index%good.length];
                const material=createMaterial(THREE,texture,layout);
                const mesh=new THREE.Mesh(geometry,material);
                mesh.name='Distant cloud stratum '+(index+1);
                mesh.position.z=layout.z; mesh.renderOrder=CONFIG.renderOrder+index;
                mesh.frustumCulled=false; group.add(mesh); layers.push({mesh,material,layout});
            });
            loaded=true; group.visible=requestedVisible; resolveReady(true);
        }).catch(error=>{failed=true;resolveReady(false);console.warn('[BlackKnightClouds] Initialization failed.',error);});

        return Object.freeze({
            available:true,ready,update,setVisible,dispose,
            getStatus:()=>Object.freeze({available:!disposed,loaded,failed,visible:group.visible,
                textureCount:textures.length,layerCount:layers.length,view:'distant side-on cloud bank',parallax:CONFIG.parallax})
        });
    }
    const api=Object.freeze({CONFIG,TEXTURE_PATHS,CLOUD_LAYOUT,getCloudPlaneRotation,create});
    root.BlackKnightClouds=api;
    if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
