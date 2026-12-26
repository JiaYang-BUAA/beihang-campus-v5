import {createNavigation} from './navigation.js';
import {setupArtwork} from './artwork.js';
import {createPhotoLighting} from './photo-light.js';
const $=id=>document.getElementById(id);
const showBootError=error=>{$('loading-title').textContent='三维浏览暂时无法启动';$('loading-detail').textContent='请使用支持 WebGL 2 的较新浏览器，并检查站点资源是否完整。'+(error?.message?' '+error.message:'');$('retry').hidden=false;$('retry').onclick=()=>location.reload();document.querySelector('.loader-mark').hidden=true;console.error(error)};
Promise.all([import('three'),import('three/addons/controls/OrbitControls.js'),import('three/addons/loaders/GLTFLoader.js'),fetch('./assets/campuses.json').then(r=>{if(!r.ok)throw new Error('校园资料加载失败');return r.json()})]).then(([THREE,{OrbitControls},{GLTFLoader},data])=>start(THREE,OrbitControls,GLTFLoader,data)).catch(showBootError);

function start(THREE,OrbitControls,GLTFLoader,data){
  if(!('DecompressionStream' in window))throw new Error('当前浏览器不支持模型解压，请更新浏览器后重试。');
  const host=$('canvas-host'),viewer=$('viewer');
  let renderer;
  // Campus-wide views must still distinguish the model's closely layered surfaces.
  try{renderer=new THREE.WebGLRenderer({antialias:true,logarithmicDepthBuffer:true,alpha:false,powerPreference:'high-performance'});}catch(e){throw new Error('WebGL 2 不可用，请启用浏览器硬件加速。');}
  renderer.setClearColor(0xdfe7e6);renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.99;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;host.appendChild(renderer.domElement);
  renderer.domElement.setAttribute('aria-label','拖动旋转，滚轮或双指缩放，右键或双指平移，双击聚焦表面');
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(43,1,.1,15000);
  const controls=new OrbitControls(camera,renderer.domElement);
  controls.enableDamping=true;controls.maxPolarAngle=Math.PI*.79;controls.minPolarAngle=.03;
  controls.enablePan=true;controls.screenSpacePanning=true;controls.autoRotateSpeed=.5;
  controls.maxDistance=5000;controls.minDistance=.12;controls.zoomToCursor=true;
  // Keep all registered viewpoints at their original focal length.
  // Inside the former 3 m stop add optical magnification continuously.
  const macroStart=.48;
  const lensAt=d=>d<macroStart?1.2/Math.max(controls.minDistance,d):Math.sqrt(3/Math.min(3,d));
  const nearWeight=d=>1-THREE.MathUtils.smoothstep(Math.log(Math.max(controls.minDistance,d)),Math.log(4),Math.log(160));
  function tuneCamera(){
    const d=controls.getDistance(),k=nearWeight(d);
    const lens=lensAt(d),clip=Math.max(.004,Math.min(.1,d*.04));
    if(camera.zoom!==lens||camera.near!==clip){
      camera.zoom=lens;camera.near=clip;camera.updateProjectionMatrix();
    }
    // OrbitControls uses the unzoomed FOV for pan increments. Compensate
    // for the optical lens so one drag stays controllable at full zoom.
    controls.panSpeed=(1.22+1.13*k)/lens;
    controls.rotateSpeed=1.05+.36*k;
    controls.dampingFactor=.26+.18*k;
    controls.zoomSpeed=1.4+.36*k;
  }
  tuneCamera();
  const hemi=new THREE.HemisphereLight(0xd7e7ff,0xb8b6aa,1.60);scene.add(hemi);
  const sun=new THREE.DirectionalLight(0xfff1d8,2.52);sun.position.set(570,920,510);scene.add(sun);scene.add(sun.target);
  sun.castShadow=true;
  const side=Math.min(renderer.capabilities.maxTextureSize,innerWidth<700?2048:4096);
  sun.shadow.mapSize.set(side,side);
  Object.assign(sun.shadow.camera,{left:-860,right:860,bottom:-870,top:870,near:25,far:2450});sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias=.29;sun.shadow.bias=-.00019;sun.shadow.radius=2.4;
  const fill=new THREE.DirectionalLight(0xe7f3ff,.50);fill.position.set(500,450,-500);scene.add(fill);
  // A photographic daylight reference for glazing. The gradient follows the view,
  // while individual mullions, reveals and cornices remain shadow-casting geometry.
  const sky=new THREE.Mesh(new THREE.SphereGeometry(7800,32,18),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,depthTest:false,
    vertexShader:'varying vec3 dir; void main(){dir=position; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);}',
    fragmentShader:`varying vec3 dir;
     void main(){
      vec3 d=normalize(dir);
      float h=clamp(d.y*1.8,0.,1.);
      vec3 col=mix(vec3(.83,.906,.943),vec3(.225,.50,.89),pow(h,.61));
      float g=pow(max(0.,dot(d,normalize(vec3(.58,.91,.51)))),16.);
      gl_FragColor=vec4(col+g*vec3(.21,.18,.115),1.);
      #include <colorspace_fragment>
     }`}));
  sky.frustumCulled=false;sky.renderOrder=-1000;scene.add(sky);
  const photo=createPhotoLighting(THREE,renderer,scene,camera,sun,hemi,fill,sky);
  function season(flag){
    photo.setSeason(flag);
    const el=$('water-season');el.hidden=!photo.active;
    el.setAttribute('aria-pressed',String(photo.drained));
    el.lastElementChild.textContent=flag?'看倒影':'看池底';
    el.title=flag?'切回注水状态与水面倒影':'查看秋季池岸、喷头和护栏';
    el.setAttribute('aria-label',el.title);
    renderPending=true;
  }
  $('water-season').onclick=()=>season(!photo.drained);
  // Analytic sky and paving contributions for exposed bronze and brushed metal.
  // Preserve the underlying PBR colours on re-export, avoid black metals indoors.
  function metalDaylight(mat){
    mat.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 nWorld=inverseTransformDirection(normal,viewMatrix);
        vec3 refl=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
        float diffuse=.44+.48*smoothstep(-.7,.87,nWorld.y);
        vec3 skySpec=mix(vec3(.18,.14,.095),vec3(.34,.42,.49),smoothstep(-.23,.30,refl.y));
        float occ=clamp(.26+.67*max(nWorld.y,0.)+.055*nWorld.z,.16,1.);
        float edge=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
        vec3 baseColor=max(vec3(.003),diffuseColor.rgb);
        outgoingLight+=baseColor*diffuse*.73+skySpec*(occ+.33*edge)*(.145+baseColor*.47);
        outgoingLight+=vec3(.087,.075,.052)*pow(max(dot(refl,normalize(vec3(.19,.58,.62))),0.),26.);
        #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey=()=> 'sculptures-daylight';
  }
  function glazing(material,campus){
    material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
       vec3 reflected=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
       float h=clamp(reflected.y,0.0,1.0);
       float graz=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
       vec3 skyglow=mix(vec3(.31,.45,.575),vec3(.16,.38,.71),sqrt(h));
       skyglow*=.12+.88*smoothstep(-.035,.16,reflected.y);
       float day=clamp(dot(outgoingLight,vec3(.31,.5,.19))*4.,.11,.83);
       float neutral=clamp((diffuseColor.b-diffuseColor.r)*3.,0.,1.);
       float sheen=smoothstep(-.12,.085,reflected.y);
       vec3 point=(cameraPosition-inverseTransformDirection(normalize(vViewPosition),viewMatrix)*length(vViewPosition));
       float xycourtyard=${campus==='xueyuan'?'1.':'0.'}*step(276.,point.x)*step(point.x,498.)*step(49.,point.z)*step(point.z,229.);
       outgoingLight=outgoingLight*1.05+skyglow*(.24+graz*.56)*(.32+day)+vec3(.038,.083,.128)*neutral*sheen;
       outgoingLight*=mix(vec3(1.),vec3(.56,.924,1.30),xycourtyard);
       #include <opaque_fragment>`);
    };
  }
  // Planar reflection for the Sky Mirror only. Use the physical plane from the GLB.
  // Render to a compact linear HDR buffer on demand; no animation or idle redraw loop.
  let waterCache=null;
  // All auxiliary cameras finish before Three starts drawing the primary scene.
  // This prevents the reflected camera's clipping plane from reaching later surfaces.
  const renderDirect=renderer.render.bind(renderer);
  renderer.render=(sc,cam)=>{
    if(sc===scene&&cam===camera){
      cam.updateMatrixWorld();sc.updateMatrixWorld();
      photo.paintFacade();
      if(waterCache?.mesh.visible||waterCache?.residual?.visible)waterCache.paint(renderer,sc,cam);
      if(photo.drawMain(renderDirect))return;
    }
    renderDirect(sc,cam);
  };
  function releaseWater(){
    if(!waterCache)return;
    waterCache.mesh.onBeforeRender=()=>{};waterCache.buffer.dispose();waterCache=null;
  }
  function installWater(mesh){
    const mat=mesh.material;
    const world=mesh.geometry.attributes.position;
    const planeLevel=world.getY(0),isHangzhou=selected==='hangzhou';
    const width=Math.min(1024,Math.max(480,host.clientWidth));
    const buffer=new THREE.WebGLRenderTarget(width,Math.round(width*.67),{depthBuffer:true,type:THREE.UnsignedByteType,
      minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,generateMipmaps:false});
    const reflected=new THREE.PerspectiveCamera(),eye=new THREE.Vector3(),to=new THREE.Vector3();
    const plane=new THREE.Plane(new THREE.Vector3(0,1,0),-planeLevel+.006),planes=[plane];
    const sample={value:buffer.texture},strength={value:0},matrix={value:new THREE.Matrix4()};
    waterCache={mesh,buffer};
    mat.onBeforeCompile=source=>{
      Object.assign(source.uniforms,{uMirror:sample,uStrength:strength,uPlaneMatrix:matrix});
      source.vertexShader='uniform mat4 uPlaneMatrix; varying vec4 vMirror; varying vec3 vFlat;\n'+source.vertexShader.replace('#include <project_vertex>',`
       #include <project_vertex>
       vFlat=(modelMatrix*vec4(transformed,1.)).xyz;
       vMirror=uPlaneMatrix*vec4(vFlat,1.);`);
      source.fragmentShader='uniform sampler2D uMirror; uniform float uStrength; varying vec4 vMirror; varying vec3 vFlat;\n'+source.fragmentShader.replace('#include <opaque_fragment>',`
        vec2 uvR=vMirror.xy/max(.001,vMirror.w)*.5+.5;
        float wav=sin(vFlat.z*9.7+vFlat.x*.54+cos(vFlat.z*4.47))*sin(vFlat.z*7.21-vFlat.x*.88)+.35*sin(vFlat.x*4.+vFlat.z*29.);
        uvR+=vec2(.00022,.00075)*wav;
        vec3 ref=texture2D(uMirror,clamp(uvR,.002,.998)).rgb;
        float graze=1.-clamp(abs(dot(normalize(cameraPosition-vFlat),vec3(0.,1.,0.))),0.,1.);
        float sump=1.-step(.23,vFlat.y);
        vec3 lake=mix(outgoingLight*vec3(.36,.51,.45),vec3(.102,.067,.035),sump)+.011*wav;
        float amount=(.29+.61*pow(graze,2.6))*(1.-sump*.385);
        ref*=mix(vec3(1.),vec3(.94,.68,.43),sump);
        outgoingLight=mix(outgoingLight,mix(lake,ref*vec3(.69,.79,.81),amount),uStrength);
        #include <opaque_fragment>`);
    };
    mesh.castShadow=false;
    waterCache.paint=(r,sc,cam)=>{
      if(cam!==camera)return;
      const active=mesh.visible?mesh:waterCache.residual;
      const waterY=active.geometry.attributes.position.getY(0);plane.constant=-waterY+.006;
      const d=isHangzhou?Math.hypot(cam.position.x,cam.position.y,cam.position.z):Math.hypot(cam.position.x+5,cam.position.y,cam.position.z+35);
      const a=Math.max(0,Math.min(1,(410-d)/136,(210-cam.position.y)/79));
      strength.value=a;
      if(a<=.001||cam.position.y<waterY+.2)return;
      eye.copy(cam.position);eye.y=2*waterY-eye.y;
      cam.getWorldDirection(to);to.y=-to.y;to.add(eye);
      reflected.position.copy(eye);reflected.up.set(0,1,0).applyQuaternion(cam.quaternion);reflected.up.y*=-1;
      reflected.lookAt(to);reflected.near=cam.near;reflected.far=cam.far;
      reflected.projectionMatrix.copy(cam.projectionMatrix);
      reflected.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
      reflected.updateMatrixWorld();
      matrix.value.multiplyMatrices(reflected.projectionMatrix,reflected.matrixWorldInverse);
      const old=r.getRenderTarget(),prev=r.clippingPlanes,needs=r.shadowMap.needsUpdate;
      active.visible=false;r.clippingPlanes=planes;r.shadowMap.needsUpdate=false;
      try{r.setRenderTarget(buffer);r.clear();r.render(sc,reflected);}
      finally{r.setRenderTarget(old);r.clippingPlanes=prev;r.shadowMap.needsUpdate=needs;active.visible=true;}
    };
  }
  let selected='xueyuan',quality='lite',model=null,activeRequest=0,abort=null,radius=800,center=new THREE.Vector3(),cameraTween=null,renderPending=true,toastTimer=0,isBusy=false;
  const loader=new GLTFLoader(),reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const niceBytes=b=>b>=1e6?(b/1048576).toFixed(1)+' MB':Math.round(b/1024)+' KB';
  function toast(text){clearTimeout(toastTimer);$('toast').textContent=text;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,5000)}
  function onResize(){const w=host.clientWidth,h=host.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/h;const mobile=w<=650,closed=viewer.classList.contains('compact');
    const padding=closed?0:Math.min($('explorer').offsetWidth/2,w*.185);
    camera.setViewOffset(w,h,mobile?0:-padding,mobile&&!closed?-Math.min(55,h*.09):0,w,h);camera.updateProjectionMatrix();renderPending=true;}
  new ResizeObserver(onResize).observe(host);onResize();
  function disposeModel(obj){if(!obj)return;if(obj===model){releaseWater();photo.end()}obj.traverse(o=>{if(o.isMesh){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material]){for(const key of Object.keys(m)){if(m[key]?.isTexture)m[key].dispose();}m.dispose();}}});scene.remove(obj);renderer.renderLists.dispose();}
  function stopMotion(){
    controls.autoRotate=false;$('auto-rotate').setAttribute('aria-pressed','false');
    cameraTween=null;
    // OrbitControls retains its last angular and pan velocities even after autoRotate=false.
    const t=controls.target.clone(),p=camera.position.clone(),d=controls.enableDamping;
    controls.enableDamping=false;controls.update();controls.target.copy(t);camera.position.copy(p);
    controls.update();controls.enableDamping=d;
  }
  function moveTo(target,position,instant=false){lastHit=null;stopMotion();if(instant||reduceMotion){camera.position.copy(position);controls.target.copy(target);controls.update();cameraTween=null;renderPending=true;}else cameraTween={start:performance.now(),from:camera.position.clone(),to:position.clone(),targetFrom:controls.target.clone(),targetTo:target.clone()};}
  function loading(title,detail){$('loading').hidden=false;$('loading-title').textContent=title;$('loading-detail').textContent=detail;$('retry').hidden=true;document.querySelector('.loader-mark').hidden=false;$('progress').value=0;$('loading-percent').textContent='0%';}
  async function downloadModel(asset,request,signal){const total=asset.bytes;let loaded=0;
    async function* chunks(){for(const url of asset.parts||[asset.path]){const response=await fetch(url,{signal});if(!response.ok)throw new Error(`模型资源返回 HTTP ${response.status}`);if(!response.body)throw new Error('当前浏览器不支持流式模型读取，请更新浏览器。');const reader=response.body.getReader();try{for(;;){const {done,value}=await reader.read();if(done)break;if(request!==activeRequest)throw new DOMException('已切换校区','AbortError');loaded+=value.length;const p=total?Math.min(94,Math.round(loaded/total*94)):0;$('progress').value=p;$('loading-percent').textContent=total?Math.round(loaded/total*100)+'%':niceBytes(loaded);$('loading-detail').textContent='读取并解压 '+niceBytes(loaded)+' / '+niceBytes(total);yield value;}}finally{reader.releaseLock();}}}
    const iterator=chunks();const stream=new ReadableStream({async pull(controller){try{const {done,value}=await iterator.next();if(done)controller.close();else controller.enqueue(value);}catch(e){controller.error(e);}},cancel(){return iterator.return();}});
    const buffer=await new Response(stream.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();if(request!==activeRequest)throw new DOMException('已切换校区','AbortError');$('loading-detail').textContent='正在准备三维场景…';$('loading-percent').textContent='解析中';$('progress').value=96;const magic=new DataView(buffer).getUint32(0,true);if(magic!==0x46546c67)throw new Error('读取的 GLB 模型格式异常');return buffer;
  }

  const panel=$('explorer'),mobile=()=>host.clientWidth<=650;
  const v=a=>new THREE.Vector3(...a),byId=id=>data.campuses[selected].items.find(b=>b.id===id);
  let current=null,page='home',cameFrom='home',matching=[],outline=null,showOutline=false,clickStart=null;
  let lastCampus=null,baseSize=null,roofParts=[],roofHidden=false,isWhole=true;
  function setRoof(hidden){
    roofHidden=!!hidden&&roofParts.length>0;
    for(const part of roofParts)part.visible=!roofHidden;
    const b=$('canopy');b.hidden=!roofParts.length;
    b.setAttribute('aria-pressed',String(roofHidden));
    b.lastElementChild.textContent=roofHidden?'显屋盖':'隐屋盖';
    b.title=roofHidden?'显示中央大屋顶':'隐藏中央大屋顶';
    b.setAttribute('aria-label',b.title);
    renderer.shadowMap.needsUpdate=true;renderPending=true;
  }
  $('canopy').onclick=()=>setRoof(!roofHidden);
  function el(tag,text,klass=''){const e=document.createElement(tag);e.textContent=text;if(klass)e.className=klass;return e}
  function markHash(){
    const h='#'+selected+(current?'/'+encodeURIComponent(current.id):'');
    if(location.hash!==h)history.replaceState(null,'',h);
  }
  function modeTools(){
    document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===quality)));
    viewer.classList.toggle('base-mode',quality==='original');
    $('model-size').textContent=niceBytes(data.campuses[selected].assets[quality].bytes);
    $('model-size').title='当前模型压缩大小。切换版本时保持视角。';
  }
  function showPage(name){
    page=name;for(const s of ['home','directory','record'])$(s).hidden=s!==name;
    panel.dataset.page=name;panel.scrollTop=0;
    panel.classList.remove('expanded');$('expand').textContent='展开记录';$('expand').setAttribute('aria-expanded','false');
    fold(false);
  }
  function fold(value){
    viewer.classList.toggle('compact',value);
    $('hide-panel').setAttribute('aria-expanded',String(!value));
    $('hide-panel').textContent=value?'☰':'‹';$('hide-panel').title=value?'打开面板':'收起面板';
    $('hide-panel').setAttribute('aria-label',$('hide-panel').title);
    panel.inert=value;onResize();
  }
  function clearOutline(){
    if(outline){scene.remove(outline);outline.geometry.dispose();outline.material.dispose();outline=null;}
    showOutline=false;$('pin').setAttribute('aria-pressed','false');$('pin').textContent='标出轮廓';renderPending=true;
  }
  function plotOutline(){
    clearOutline();if(!current?.target)return;
    // Draw a 2D plan projection. Its elevated position is purely for visibility.
    const t=[];
    for(const p of current.foot)for(const r of [p.shell,...(p.holes||[])]){
      for(let k=0;k<r.length;k++){
        const [x,z]=r[k],[X,Z]=r[(k+1)%r.length];
        t.push(x,1.1,z,X,1.1,Z);
      }
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(t,3));
    const m=new THREE.LineBasicMaterial({color:0xffaf26,transparent:true,opacity:1,depthTest:false,depthWrite:false,toneMapped:false});
    outline=new THREE.LineSegments(g,m);outline.renderOrder=1000;scene.add(outline);showOutline=true;
    $('pin').setAttribute('aria-pressed','true');$('pin').textContent='隐藏轮廓';renderPending=true;
  }
  let previewId=null,landmarkReturn=null;
  function markPreview(id){
    previewId=id||null;
    for(const row of $('landmarks').children){
      const active=!!id&&row.dataset.id===id;
      row.classList.toggle('is-preview',active);
      row.querySelector('.landmark-view').setAttribute('aria-pressed',String(active));
    }
  }
  function home(restore=false){
    const saved=restore===true&&landmarkReturn;
    landmarkReturn=null;
    $('query').value='';$('level').value='';clearOutline();current=null;cameFrom='home';showPage('home');markHash();
    markPreview(saved?saved.id:null);
    if(saved){
      panel.scrollTop=saved.scroll;$('landmarks').scrollLeft=saved.left;
      saved.button.focus({preventScroll:true});
    }
  }
  function overview(instant=false){
    if(!model)return;
    camera.fov=43;camera.updateProjectionMatrix();
    // Fit the actual perspective projection of all four perimeter corners.
    // Resolve the available rectangle after the panels, including on narrow screens.
    isWhole=true;
    const W=host.clientWidth,H=host.clientHeight;
    const full=viewer.classList.contains('compact');
    const left=mobile()||full?10:panel.offsetLeft+panel.offsetWidth+31,right=W-(viewer.classList.contains('naming')?(mobile()?55:92):(mobile()?12:92));
    const up=viewer.classList.contains('naming')?(mobile()?67:89):(mobile()&&!full?132:23),bottom=H-(viewer.classList.contains('naming')?52:mobile()?80:76);
    const ox=W/2-camera.view.offsetX,oy=H/2-camera.view.offsetY;
    const f=H*.5/Math.tan(THREE.MathUtils.degToRad(camera.fov*.5));
    const dir=v(mobile()?[.20,1.89,1]:[.49,1.44,1]).normalize();
    const rt=v([dir.z,0,-dir.x]).normalize(),vert=dir.clone().cross(rt);
    const corners=[];
    for(const u of [-.5,.5])for(const w of [-.5,.5])for(const h of [-12,30]){
      const q=v([u*baseSize.x,h-center.y,w*baseSize.z]);
      corners.push([q.dot(rt),q.dot(vert),q.dot(dir)]);
    }
    function space(d){
      let l=-1e6,r=1e6,t=-1e6,b=1e6;
      for(const [x,y,z] of corners){
        const k=(d-z)/f;
        l=Math.max(l,x-k*(right-ox));r=Math.min(r,x-k*(left-ox));
        t=Math.max(t,y+k*(up-oy));b=Math.min(b,y+k*(bottom-oy));
      }
      return {ok:l<r&&t<b,x:(l+r)/2,y:(t+b)/2};
    }
    let a=radius*.91,b=radius*11;
    for(let i=0;i<24;i++){const d=(a+b)/2;if(space(d).ok)b=d;else a=d}
    const d=b*1.012,s=space(d);
    const aim=center.clone().addScaledVector(rt,s.x).addScaledVector(vert,s.y);
    const eye=aim.clone().addScaledVector(dir,d);
    aim.addScaledVector(dir,(center.y-aim.y)/dir.y);
    moveTo(aim,eye,instant);
  }
  function frame(target,eye,instant=false,subject=current){
    camera.fov=43;camera.updateProjectionMatrix();
    isWhole=false;let T=v(target),E=v(eye);
    const openWidth=host.clientWidth-(mobile()?32:panel.offsetWidth+63);
    const wanted=Math.max(1,1.24*host.clientHeight/Math.max(180,openWidth));
    if(subject?.id==='JK101' && Math.abs(E.x-396.24)<.1){
      camera.fov=Math.min(107,2*Math.atan(Math.tan(70.2*Math.PI/360)*Math.max(1,1.35*host.clientHeight/openWidth))*180/Math.PI);
      camera.updateProjectionMatrix();moveTo(T,E,instant);return;
    }
    // Preserve low-angle framing on the museum and both school entrances.
    if(subject?.id==='JK201-E'&&eye[2]>13 && Math.abs(eye[0]+5)<10){
      const span=245;
      const minRange=span*host.clientHeight/(Math.max(195,openWidth)*2*Math.tan(THREE.MathUtils.degToRad(43*.5)));
      if(!mobile()){
        const screenWidth=Math.max(320,openWidth-90);
        const vfov=2*Math.atan(span*host.clientHeight/(2*screenWidth*Math.abs(E.z+144)))*180/Math.PI;
        camera.fov=Math.max(43,Math.min(70,vfov));camera.updateProjectionMatrix();
        if(vfov>70){E.z=Math.min(127,Math.max(E.z,minRange*.685-144));E.y=12;}
      }else{E.set(48,91,152);T.set(-5,18,-109);}
    }
    // Low eye-level presets are inside courtyards. Do not fly through the opposite wall.
    if(E.y-T.y<7){
      if(mobile()){
        const ratio=E.distanceTo(T)<26?1.57:1.29;
        E.sub(T).multiplyScalar(ratio).add(T);E.y=Math.max(1.4,E.y);
      }
    }else{
      const max=mobile()?2.4:1.75;
      E.sub(T).multiplyScalar(Math.min(max,wanted)).add(T);
    }
    moveTo(T,E,instant);
  }
  function locate(b,instant=false){
    if(!b?.target||!model)return;
    if(b.feature&&quality==='original')toast('此处使用本次定位。早期版本可能没有这件地标。');
    if(roofHidden&&b.id==='ROOF')setRoof(false);
    if(b.view){frame(...b.view,instant);return;}
    let t=v(b.target);
    let dir=v([.50,1.26,.9]).normalize(),dist=b.distance;
    if(b.id.startsWith('C')&&selected==='hangzhou'){
      // Look towards the gallery through the nearest long side of the canopy.
      dir=v([b.target[0]>0?1:-1,.33,.21]).normalize();dist*=.88;
    }
    frame(t.toArray(),t.clone().addScaledVector(dir,dist).toArray(),instant);
  }
  function topView(){
    if(!model||isBusy)return;
    const aim=controls.target.clone();
    let d=camera.position.distanceTo(aim);isWhole=false;
    const subject=names.picked?.b||current||(page==='home'&&previewId?byId(previewId):null);
    if(subject?.bounds&&!names.picked?.short){
      const [x,z,X,Z]=subject.bounds;
      aim.set((x+X)/2,0,(z+Z)/2);
      const W=host.clientWidth-(mobile()?48:viewer.classList.contains('compact')?95:panel.offsetWidth+113);
      const H=host.clientHeight-(mobile()?224:112);
      d=Math.max((X-x)*host.clientHeight/Math.max(W,170),(Z-z)*host.clientHeight/Math.max(H,170),26)*1.46+subject.top;
    }else if(d>radius*1.65){
      aim.copy(center);d=radius*2.76*Math.max(1,host.clientHeight/(host.clientWidth-(mobile()?30:panel.offsetWidth+70)));
    }
    moveTo(aim,aim.clone().add(v([0,d,d*.031])));
  }
  const exhibits=setupArtwork(THREE,OrbitControls,loader,data.artwork,async id=>{
    if(isBusy)return;
    if(quality!=='lite')await loadCampus('shahe','lite');
    if(id==='SZ')detail(byId('SH-SZ'),'home',true,true);
    else{
      clearOutline();current=null;showPage('home');markHash();frame([93,7,215],[93,246,343],true);
      toast('教学楼群范围。校歌浮雕的具体墙面待核。');
    }
  });
  function interfaceFor(c){
    $('open-study').hidden=c!=='shahe';
    const info=data.campuses[c];
    $('campus-title').textContent=info.title;$('campus-description').textContent=info.description;
    $('count').textContent=info.items.length+' 项';$('where').textContent=info.title;
    document.querySelectorAll('[data-campus]').forEach(b=>{
      const active=b.dataset.campus===c;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));
    });
    document.title=info.title+' · 北航三校区 V5 楼名导览';
    $('landmarks').replaceChildren();previewId=null;landmarkReturn=null;
    info.landmarks.forEach((item,i)=>{
      const row=el('div','','landmark-row');
      row.dataset.id=item.id||'';
      const view=el('button','','landmark-view');
      view.type='button';view.setAttribute('aria-pressed','false');
      view.setAttribute('aria-label','定位到'+item.title);view.title='仅移动镜头';
      view.append(el('span',String(i+1).padStart(2,'0'),'number'),el('span',item.title));
      function fly(){
        if(item.id==='ROOF'&&roofHidden)setRoof(false);
        frame(item.target,item.eye,false,item.id?byId(item.id):null);
      }
      view.onclick=()=>{
        if(isBusy||!model)return;
        markPreview(item.id);fly();
      };
      row.append(view);
      if(item.id&&byId(item.id)){
        const more=el('button','↗','landmark-info');
        more.type='button';more.title='查看'+item.title+'详情';
        more.setAttribute('aria-label',more.title);more.setAttribute('aria-controls','record');
        more.onclick=()=>{
          if(isBusy||!model)return;
          const same=previewId===item.id;
          landmarkReturn={id:item.id,scroll:panel.scrollTop,left:$('landmarks').scrollLeft,button:more};
          markPreview(item.id);
          detail(byId(item.id),'home',false);
          if(!same)fly();
        };
        row.append(more);
      }
      $('landmarks').append(row);
    });
    $('level').replaceChildren(new Option('全部依据',''));
    if(info.items.some(b=>b.feature))$('level').add(new Option('校内地标 · '+info.items.filter(b=>b.feature).length,'feature'));
    $('marks').hidden=!info.items.some(b=>b.feature);
    for(const [code,text] of Object.entries(data.levels)){
      let n=info.items.filter(b=>b.level===code).length;
      if(n)$('level').add(new Option(text+' · '+n,code));
    }
    $('query').value='';$('level').value='';$('results').replaceChildren();matching=[];
  }
  function norm(text){
    let s=text.normalize('NFKC').toLowerCase().replace(/[\s_·（）()、.\/-]/gu,'');
    const n='零一二三四五六七八九';
    return s.replace(/[一二三四五六七八九]?十[一二三四五六七八九]?|[一二三四五六七八九]/g,t=>{
      if(!t.includes('十'))return String(n.indexOf(t));
      const [a,b]=t.split('十');return String((a?n.indexOf(a):1)*10+(b?n.indexOf(b):0));
    }).replace(/(\d+)号(?=公寓|楼|宿舍|馆)/g,'$1').replace(/第(?=\d)/g,'');
  }
  function refreshResults(){
    const q=norm($('query').value.trim()),level=$('level').value;
    const items=data.campuses[selected].items;
    matching=items.filter(b=>!level||(level==='feature'?b.feature:b.level===level)).map(b=>{
      const a=[b.id,b.name,b.old,b.status,...b.aliases||[]].map(norm);
      if(b.name.includes('公寓'))a.push(norm(b.name.replace('学生','')),norm(b.name.replace('学生','').replace('公寓','宿舍')));
      const rank=!q?0:a[1]===q ? 0.5 :a.includes(q)?1:a.some(x=>x.startsWith(q))?2:a.some(x=>x.includes(q))?3:0;
      return {b,rank};
    }).filter(x=>!q||x.rank).sort((a,b)=>a.rank-b.rank).map(x=>x.b);
    $('result-count').textContent=matching.length+' / '+items.length+' 项';
    const contents=document.createDocumentFragment();
    const wing=q&&data.campuses[selected].names.find(n=>n.short&&[n.title,...n.aliases].some(t=>norm(t)===q));
    for(const b of matching){
      const row=el('button','','result');row.dataset.id=b.id;
      row.append(el('span',b.name),el('small',b.id+' · '+data.levels[b.level]));
      if(b.id===current?.id)row.setAttribute('aria-current','true');
      if(wing&&wing.id===b.id){row.firstChild.textContent=wing.title;row.lastChild.textContent='定位 ↗';row.onclick=()=>names.jump(wing.key)}
      else row.onclick=()=>detail(b,'directory');contents.append(row);
    }
    const studies=exhibits.addLinks(selected,q,level,contents);
    if(studies)$('result-count').textContent=matching.length+' 项 · 另有 '+studies+' 件独立模型';
    if(!matching.length&&!studies)contents.append(el('p','本校区没有匹配项。可换用旧称、编号，或清除筛选。','empty'));
    $('results').replaceChildren(contents);$('results').scrollTop=0;
  }
  $('marks').onclick=()=>{$('query').value='';$('level').value='feature';directory(false);};
  $('find').addEventListener('click',()=>{ if($('level').value==='feature'){$('level').value='';refreshResults();} });
  let listScroll=0;
  function directory(focus=true){
    const before=current;
    clearOutline();showPage('directory');refreshResults();current=null;markHash();
    if(!focus&&before){$('results').scrollTop=listScroll;$('results').querySelector('[aria-current]')?.focus({preventScroll:true});}
    if(focus){$('query').focus({preventScroll:true});$('query').select();}
  }

  function detail(b,origin='home',zoom=true,instant=false){
    if(!b||!model||isBusy)return;
    if(names.active)names.set(false);
    if(b.id==='ROOF'&&roofHidden)setRoof(false);
    if(page==='directory')listScroll=$('results').scrollTop;
    clearOutline();current=b;cameFrom=origin;showPage('record');markHash();
    $('return').textContent=origin==='home'?'‹ 重点地标':'‹ 返回列表';
    $('list').textContent=origin==='home'?'查找建筑':'重点地标';
    $('building').textContent=b.name;$('ref-id').textContent=b.id;
    $('flags').replaceChildren(el('span',data.levels[b.level],b.level));
    if(b.status)$('flags').append(el('span',b.status,'caution'));
    $('go').hidden=$('pin').hidden=!b.target;
    const near=$('near');near.hidden=!b.near;near.replaceChildren();
    for(const [text,target,eye,lens] of b.near||[]){
      let button=el('button',text);button.onclick=()=>{
        for(const other of near.children)other.removeAttribute('aria-current');button.setAttribute('aria-current','true');
        clearOutline();if(b.id==='ROOF')setRoof(false);
        if(panel.classList.contains('expanded'))setExpanded();
        if(lens){
          if(photo.active&&typeof lens.dry==='boolean')season(lens.dry);
          const w=Math.max(220,host.clientWidth-(mobile()?0:(viewer.classList.contains('compact')?20:panel.offsetWidth+78)));
          const h=host.clientHeight;
          const field=2*Math.atan(Math.tan(lens.fov*Math.PI/360)*Math.max(1,lens.aspect*h/w))*180/Math.PI;
          camera.fov=Math.min(108,field);camera.updateProjectionMatrix();
          isWhole=false;moveTo(v(target),v(eye),false);
        }else frame(target,eye);
      };near.append(button);
    }
    let body=$('record-body');body.replaceChildren();
    function item(title,info,klass=''){
      if(!info)return;
      const sec=el('section','',klass);sec.append(el('h3',title),el('p',info));body.append(sec);
    }
    if(!b.target)item('现状待核','没有足够依据确认独立现存楼体。保留记录，不改变当前视角。','uncertain');
    item('位置与邻接',b.position);
    if(b.placement)item('位置差异复核',b.placement,'uncertain');
    if(b.old&&b.old!==b.name)item('旧图名称',b.old);
    item('本轮核对',b.review);
    if(b.id==='SH-SZ'){
      const btn=el('button','看雕塑单体与位置依据','study-result');btn.onclick=()=>exhibits.open(0);body.append(btn);
    }
    item('模型处理',b.work);
    if(b.mergedInto&&byId(b.mergedInto)){
      const parent=byId(b.mergedInto);
      const link=el('button','查看对应项 · '+parent.name,'back child-link');
      link.onclick=()=>detail(parent,origin);body.append(link);
    }
    item(b.feature?'外形与细节':'可见立面',b.facade);item('屋顶与庭院',b.roof);
    const dims=[b.floors?b.floors+' 层':'', b.height?b.height+' 米':''].filter(Boolean).join('  /  ');
    if(dims)item('资料中的尺寸 · '+dims,b.dimensions||'数字仅对应资料中可见的部分。');
    item('仍需确认',b.limits,'uncertain');
    const sources=el('details','');sources.id='sources';sources.append(el('summary','资料出处 · '+b.sourceIds.length+' 条'));
    sources.append(el('p','点击来源联网查看。全景可按场景名查找，日期沿用资料标注。','source-note'));
    const entries=b.sourceIds.map(k=>[k,data.campuses[selected].sources[k]]);
    // Bring a relevant ground or design view into easy reach ahead of generic indexes.
    const general=new Set(['XY.M','XY.S','XY.M0','XY.O','XY.VR','HZ.M','HZ.M2','HZ.S','SH-26','SH-20','SH-WI','SH-08']);
    entries.sort((a,b)=>Number(general.has(a[0]))-Number(general.has(b[0])));
    for(const [k,s] of entries){
      const a=el('a',s.title+' ↗');a.href=s.url;a.target='_blank';a.rel='noopener noreferrer';
      const row=el('div','','source');
      row.append(a,el('small',k+' · '+s.date),el('p',s.observation));sources.append(row);
    }
    body.append(sources);if(zoom)locate(b,instant);
  }
  function setExpanded(){
    const yes=panel.classList.toggle('expanded');
    $('expand').textContent=yes?'收起记录':'展开记录';$('expand').setAttribute('aria-expanded',String(yes));
    panel.scrollTop=0;
  }
  // Raycasting only on taps. Ignore trees, vehicles, lamp posts and the selection overlay.
  const ray=new THREE.Raycaster(),ndc=new THREE.Vector2();
  function contains(r,x,z){
    let odd=false;
    for(let i=0,j=r.length-1;i<r.length;j=i++){
      let [a,b]=r[i],[u,w]=r[j];
      if((b>z)!==(w>z)&&x<(u-a)*(z-b)/(w-b)+a)odd=!odd;
    }
    return odd;
  }
  function lookup({x,y,z}){
    const info=data.campuses[selected],picks=[];
    for(const b of info.items){
      if(!b.bounds||b.mergedInto)continue;
      const [a,d,A,D]=b.bounds,margin=1.45;
      if(x<a-margin||x>A+margin||z<d-margin||z>D+margin)continue;
      const inside=(u,w)=>b.foot.some(f=>contains(f.shell,u,w)&&!(f.holes||[]).some(r=>contains(r,u,w)));
      let offset=0;
      if(!inside(x,z)){
        if(![[1,0],[-1,0],[0,-1],[0,1]].some(([u,w])=>inside(x+margin*u,z+margin*w)))continue;
        offset=1;
      }
      if(b.id==='ROOF'&&roofHidden)continue;
      if(b.id==='ROOF'&&y>=25.5&&Math.abs(z)<65)return b;
      if(!b.feature&&y<1.6&&b.top>4&&b.id!=='SH-RES-12-17')continue;
      const t=Math.abs(z),sag=t<66.6?t*t:66.6*(2*t-66.6);
      const high=28+17/(66.6*(385-66.6))*sag;
      const hem=Math.max(0,.86*(Math.abs(x)-78)/6,(17*10/318.4+.60)*(t-192.5)/5);
      const maxRoof=b.id==='ROOF'?(quality==='lite'?high-hem:26.6+18.4/(66.6*(395-66.6))*sag):0;
      const rank=b.feature&&offset===0?-2:b.id==='ROOF'?(y>maxRoof-1.8?-1:5):offset;
      picks.push({b,rank});
    }
    picks.sort((a,b)=>a.rank-b.rank||a.b.area-b.b.area);
    return picks[0]?.b;
  }
  let lastHit=null;
  function focusSurface(point){
    const offset=camera.position.clone().sub(point);
    const d=offset.length();if(d<.001)return;
    isWhole=false;
    // Use the actual mesh intersection as the next pivot. The orbit stays
    // outside the clicked face on approach, even for a deep building.
    moveTo(point.clone(),point.clone().addScaledVector(offset,Math.max(controls.minDistance,d*.42)/d));
  }
  function pick(e){
    if(!model||isBusy)return;
    if(names.active){names.hit(e.clientX,e.clientY);lastHit=null;return}
    const recent=lastHit;lastHit=null;
    if(recent&&recent.request===activeRequest&&recent.type===e.pointerType&&
       e.timeStamp-recent.time<430&&Math.hypot(e.clientX-recent.x,e.clientY-recent.y)<12){
      focusSurface(recent.pt);return;
    }
    const r=renderer.domElement.getBoundingClientRect();
    ndc.set((e.clientX-r.x)*2/r.width-1,1-(e.clientY-r.y)*2/r.height);
    ray.setFromCamera(ndc,camera);
    const opaque=[];model.traverse(o=>{if(o.visible&&o.isMesh&&!o.isInstancedMesh)opaque.push(o)});
    const hit=ray.intersectObjects(opaque,false)[0];
    if(hit)lastHit={pt:hit.point.clone(),time:e.timeStamp,x:e.clientX,y:e.clientY,type:e.pointerType,request:activeRequest};
    const b=hit&&(roofParts.includes(hit.object)?byId('ROOF'):lookup(hit.point));
    if(b)detail(b,page==='directory'?'directory':'home',false);
    else if(hit&&hit.point.y>2.5)toast('此处没有单独的定位记录，可按名称查找。');
  }
  renderer.domElement.addEventListener('pointerdown',e=>{
    clickStart=e.isPrimary&&e.button===0?{id:e.pointerId,x:e.clientX,y:e.clientY}:null;
  });
  renderer.domElement.addEventListener('pointercancel',()=>clickStart=null);
  renderer.domElement.addEventListener('pointerup',e=>{
    const p=clickStart;clickStart=null;
    if(p&&p.id===e.pointerId&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<5)pick(e);else lastHit=null;
  });
  const pinVector=new THREE.Vector3();
  let beforeNames=false;
  const names=createNavigation({
    viewer,norm,redraw(){renderPending=true},
    project(labels,w,h){
      const points=[];
      const mat=camera.matrixWorldInverse.elements;
      for(const n of labels){
        if(roofHidden&&n.id==='ROOF')continue;
        const [x,y,z]=n.at;
        if(x*mat[2]+y*mat[6]+z*mat[10]+mat[14]>=-camera.near)continue;
        const t=pinVector.set(x,y+.65,z).project(camera);
        if(t.z>=1||t.z< -1)continue;
        points.push({n,x:(1+t.x)*w/2,y:(1-t.y)*h/2})
      }
      return points
    },
    change(on){
      if(on){
        beforeNames=viewer.classList.contains('compact');
        home();fold(true);setRoof(false);overview(true)
      }else fold(beforeNames);
      renderPending=true
    },
    go(n){
      const t=v(n.at),[x,z,X,Z]=n.b.bounds||[0,0,32,32];
      if(selected==='hangzhou'&&/^(C\d|HZ-C)/.test(n.id))setRoof(true);
      if(n.id==='ROOF')setRoof(false);
      const w=host.clientWidth,h=host.clientHeight;
      const a=n.wing?64:n.short?83:Math.max(49,X-x);
      const b=n.wing?56:n.short?83:Math.max(43,Z-z);
      const d=Math.max(85,1.26*a*h/Math.max(150,w-111),1.29*b*h/Math.max(155,h-188));
      const offset=v([.08,1.65,.86]).normalize().multiplyScalar(d);
      camera.fov=43;camera.updateProjectionMatrix();isWhole=false;
      moveTo(t,t.clone().add(offset))
    },
    details(n){names.set(false);detail(n.b,'home',false)}
  });
  $('names').onclick=()=>{if(!model||isBusy)return;names.set(!names.active)};
  function fullCampus(){
    if(!model||isBusy)return;
    if(names.active)names.clear();
    home();if(names.active)fold(true);
    setRoof(false);overview()
  }
  function syncPlan(c){
    for(const key of ['plan-link','plan-now'])$(key).href='map.html#'+c;
  }
  function link(){
    const [c,...tail]=location.hash.slice(1).split('/');
    let i='';try{i=decodeURIComponent(tail.join('/'))}catch{}
    const key=Object.hasOwn(data.campuses,c)?c:'xueyuan';
    if(i){const found=data.campuses[key].items.find(b=>b.id===i||norm(b.name)===norm(i)||(b.aliases||[]).some(n=>norm(n)===norm(i)));if(found)i=found.id;}
    return [key,i];
  }
  async function loadCampus(campus,mode='lite',building=''){
    const keepView=campus===selected&&!!model&&!building;
    const request=++activeRequest;abort?.abort();abort=new AbortController();cameraTween=null;isBusy=true;
    controls.autoRotate=false;$('auto-rotate').setAttribute('aria-pressed','false');
    stopMotion();
    syncPlan(campus);if(building&&names.active)names.set(false);
    if(!keepView){clearOutline();current=null;selected=campus;interfaceFor(campus);showPage('home');names.load(data.campuses[campus]);if(names.active)fold(true);}
    selected=campus;quality=mode;modeTools();
    window.campusViewer={selected:campus,quality,loaded:false};
    loading('正在载入'+data.campuses[campus].title,(mode==='lite'?'V5 楼名导览':mode==='previous'?'上次精校版':'原 V4')+' · 准备三维场景');
    const asset=data.campuses[campus].assets[mode];
    try{
      const buffer=await downloadModel(asset,request,abort.signal);if(request!==activeRequest)return;
      if(buffer.byteLength!==asset.rawBytes)throw new Error('模型长度与记录不符');
      const gltf=await loader.parseAsync(buffer,'./assets/models/');
      if(request!==activeRequest){disposeModel(gltf.scene);return;}
      disposeModel(model);model=gltf.scene;model.name=campus+'-'+mode;
      let meshCount=0,triangles=0,residual=null;roofParts=[];photo.begin(campus,mode);
      model.traverse(o=>{if(o.isMesh){
        if(o.material.userData?.layer==='glass')glazing(o.material,campus);
        photo.decorate(o);
        if(['metal','bronze'].includes(o.material.userData?.layer))metalDaylight(o.material);
        if(o.material.userData?.layer==='pool')installWater(o);
        if(o.material.userData?.layer==='runoff')residual=o;
        if(o.material.userData?.layer==='canopy'||o.material.name.startsWith('Central_Canopy_'))roofParts.push(o);
        o.castShadow=!o.material.transparent&&o.material.userData?.layer!=='pool';o.receiveShadow=true;meshCount++;
        triangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3*(o.isInstancedMesh?o.count:1);
      }});
      if(waterCache&&residual){
        residual.castShadow=false;waterCache.residual=residual;
        residual.material.onBeforeCompile=waterCache.mesh.material.onBeforeCompile;
        residual.material.customProgramCacheKey=()=> 'reservoir-reflection';
      }
      scene.add(model);setRoof(false);season(campus==='shahe'&&lastCampus==='shahe'&&photo.drained);renderer.shadowMap.needsUpdate=true;
      const box=new THREE.Box3().setFromObject(model);box.getCenter(center);
      const size=box.getSize(new THREE.Vector3());baseSize=size.clone();
      radius=Math.max(size.x,size.z)*.57;center.y=Math.min(18,size.y*.12);
      camera.far=Math.max(10000,radius*12);camera.updateProjectionMatrix();controls.maxDistance=radius*11;
      isBusy=false;
      if(!keepView){overview(true);if(building&&byId(building))detail(byId(building),'home',true,true);}
      const refPhoto=new URLSearchParams(location.search).get('photo');
      const refCamera=new URLSearchParams(location.search).get('detail');
      if(!keepView&&building&&current?.near&&(refCamera||(campus==='shahe'&&refPhoto===building))){
        const ix=current.near.findIndex(a=>refCamera?a[3]?.code===refCamera:a[0].includes('实拍机位'));
        if(ix>=0){
          const [,t,e,lens]=current.near[ix];
          if(photo.active)season(lens.dry===true);
          const open=Math.max(210,host.clientWidth-(mobile()?0:panel.offsetWidth+78));
          camera.fov=Math.min(108,2*Math.atan(Math.tan(lens.fov*Math.PI/360)*Math.max(1,lens.aspect*host.clientHeight/open))*180/Math.PI);
          camera.updateProjectionMatrix();isWhole=false;moveTo(v(t),v(e),true);
          $('near').children[ix].setAttribute('aria-current','true');
        }
      }
      photo.refine();renderer.render(scene,camera);$('progress').value=100;$('loading-percent').textContent='100%';
      $('loading').hidden=true;markHash();lastCampus=campus;
      window.campusViewer={selected:campus,quality:mode,meshCount,triangles,loaded:true};
      renderPending=true;
    }catch(error){
      if(request!==activeRequest||error.name==='AbortError')return;
      isBusy=false;$('loading-title').textContent='未能载入模型';
      $('loading-detail').textContent=error.message+'。请检查文件完整性后重试。';$('retry').hidden=false;
      document.querySelector('.loader-mark').hidden=true;$('loading-percent').textContent='加载中断';console.error(error);
      window.campusViewer={selected:campus,quality:mode,loaded:false,error:error.message};
      $('retry').onclick=()=>{if(lastCampus!==campus){disposeModel(model);model=null;}loadCampus(campus,mode,building)};
    }
  }

  $('find').onclick=()=>directory();$('query').oninput=$('level').onchange=refreshResults;
  $('query').addEventListener('keydown',e=>{
    if(e.isComposing)return;
    if(e.key==='Enter'&&matching.length){e.preventDefault();$('results').querySelector('button')?.click();}
    if(e.key==='Enter'&&!matching.length)$('results').querySelector('button')?.click();
    if(e.key==='ArrowDown'){$('results').querySelector('button')?.focus();e.preventDefault();}
  });
  $('return').onclick=()=>cameFrom==='directory'?directory(false):home(true);
  $('list').onclick=()=>cameFrom==='directory'?home():directory();
  document.querySelector('.home-link').onclick=home;
  $('hide-panel').onclick=()=>{if(names.active){names.set(false);fold(false)}else fold(!viewer.classList.contains('compact'))};
  $('expand').onclick=setExpanded;
  $('go').onclick=()=>{
    if(panel.classList.contains('expanded'))setExpanded();
    clearOutline();locate(current);
  };
  $('refs').onclick=()=>{
    if(mobile()&&!panel.classList.contains('expanded'))setExpanded();
    const sources=$('sources');sources.open=true;
    requestAnimationFrame(()=>{panel.scrollTop=sources.offsetTop-(mobile()?61:17);});
  };
  $('pin').onclick=()=>{if(showOutline)clearOutline();else{if(selected==='hangzhou'&&current.id!=='ROOF'&&/^(C\d|HZ-C)/.test(current.id))setRoof(true);plotOutline();topView()}};
  $('top').onclick=topView;$('reset').onclick=fullCampus;
  document.querySelectorAll('[data-campus]').forEach(b=>b.onclick=()=>{
    if(selected!==b.dataset.campus||!model||isBusy)loadCampus(b.dataset.campus,'lite');
    else fullCampus()
  });
  document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{
    if(!isBusy&&quality!==b.dataset.mode)loadCampus(selected,b.dataset.mode);
  });
  document.querySelector('.brand').onclick=e=>{e.preventDefault();if(selected==='xueyuan'&&model&&!isBusy){fullCampus()}else loadCampus('xueyuan')};
  // Wheel notches and the +/- buttons use the same reversible distance
  // scale. Near a detail, a notch covers a larger fraction of the view.
  function zoom(step,event){
    if(isBusy||!model)return;
    lastHit=null;isWhole=false;stopMotion();
    const delta=camera.position.clone().sub(controls.target),d=delta.length();
    // Match wheel travel across the optical close-up transition.
    const u=Math.log(d/18),edge=Math.log(macroStart/18);
    const t=(u>0?u*1.38:u<edge?edge+(u-edge)*1.35:u)+step;
    const logRadius=t>0?t/1.38:t<edge?edge+(t-edge)/1.35:t;
    const next=THREE.MathUtils.clamp(18*Math.exp(logRadius),controls.minDistance,controls.maxDistance);
    if(Math.abs(next-d)<1e-8)return;
    if(event){
      // Anchor the wheel on the orbit plane beneath the cursor, respecting
      // the asymmetric viewport when the left information panel is open.
      const box=renderer.domElement.getBoundingClientRect();
      ndc.set(2*(event.clientX-box.left)/box.width-1,1-2*(event.clientY-box.top)/box.height);
      camera.updateMatrixWorld(true);ray.setFromCamera(ndc,camera);
      const direction=ray.ray.direction;
      const reach= -d*d/direction.dot(delta);
      const cursor=delta.clone().addScaledVector(direction,reach);
      controls.target.addScaledVector(cursor,1-next*lensAt(d)/(d*lensAt(next)));
    }
    camera.position.copy(controls.target).addScaledVector(delta,next/d);
    controls.update();tuneCamera();renderPending=true;
  }
  // Handle only the wheel here. Touch and middle-button dolly still use
  // OrbitControls, with a gentler pinch curve than discrete wheel clicks.
  renderer.domElement.addEventListener('wheel',e=>{
    if(!controls.enabled||!controls.enableZoom||!model||isBusy||!e.deltaY)return;
    e.preventDefault();e.stopImmediatePropagation();
    const amount=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?100:e.ctrlKey?6:1);
    zoom(THREE.MathUtils.clamp(amount*.0025,-.68,.68),e);
  },{capture:true,passive:false});
  function zoomStep(sign){
    zoom(sign*.40);
  }
  $('zoom-in').onclick=()=>zoomStep(-1);$('zoom-out').onclick=()=>zoomStep(1);
  $('auto-rotate').onclick=()=>{if(!model)return;cameraTween=null;controls.autoRotate=!controls.autoRotate;$('auto-rotate').setAttribute('aria-pressed',String(controls.autoRotate));};
  controls.addEventListener('start',()=>{isWhole=false;cameraTween=null;controls.autoRotate=false;$('auto-rotate').setAttribute('aria-pressed','false')});
  controls.addEventListener('change',()=>{tuneCamera();renderPending=true});
  const about=$('about-dialog');
  $('about-button').onclick=$('info-short').onclick=()=>about.showModal();
  about.addEventListener('click',e=>{
    if(e.target===about){const r=about.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)about.close()}
  });
  document.addEventListener('keydown',e=>{
    if(about.open||$('study').open||e.isComposing||isBusy||e.ctrlKey||e.altKey||e.metaKey)return;
    if(e.key==='Escape'){
      e.preventDefault();
      if(names.active)names.set(false);
      else if(viewer.classList.contains('compact'))fold(false);
      else if(page==='record')$('return').click();else if(page==='directory')home();else fold(true);
    }
    if(e.key==='/'&&e.target.tagName!=='INPUT'){e.preventDefault();if(names.active)$('name-query').focus();else directory();}
  });
  renderer.domElement.addEventListener('webglcontextlost',e=>{
    e.preventDefault();abort?.abort();loading('图形资源暂时不足','请关闭其他占用图形资源的页面，再重新载入。');$('retry').hidden=false;$('retry').onclick=()=>location.reload();
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)controls.autoRotate=false;else renderPending=true;$('auto-rotate').setAttribute('aria-pressed',String(controls.autoRotate));});
  window.addEventListener('hashchange',()=>{
    const [c,i]=link();
    if(c!==selected||isBusy||!model)loadCampus(c,'lite',i);
    else if(byId(i))detail(byId(i));else fullCampus()
  });
  function tick(time){
    requestAnimationFrame(tick);if(document.hidden)return;
    if(cameraTween){
      const p=Math.min(1,Math.max(0,(time-cameraTween.start)/490)),t=p*p*(3-2*p);
      camera.position.lerpVectors(cameraTween.from,cameraTween.to,t);controls.target.lerpVectors(cameraTween.targetFrom,cameraTween.targetTo,t);
      if(p===1)cameraTween=null;renderPending=true;
    }
    controls.update();
    const floorY=Math.min(.732,controls.getDistance()*.14);
    if(camera.position.y<floorY){
      controls.target.y+=floorY-camera.position.y;camera.position.y=floorY;renderPending=true;
    }
    if(renderPending||controls.autoRotate){
      if(!window.__cinemaLive)photo.refine();renderer.render(scene,camera);
      const angle=Math.atan2(camera.position.x-controls.target.x,camera.position.z-controls.target.z);
      // The registered north vector in the local XZ plane is (sin α, -cos α).
      const azimuth=angle+THREE.MathUtils.degToRad(data.campuses[selected].north);
      if(names.active&&!isBusy)names.draw();
      $('compass-arrow').style.transform='rotate('+azimuth+'rad)';renderPending=false;
    }
  }
  if(new URLSearchParams(location.search).has('inspect')){
    window.inspectSeason=flag=>season(flag);
    window.inspectLens=()=>({zoom:camera.zoom,near:camera.near,minDistance:controls.minDistance,panSpeed:controls.panSpeed,rotateSpeed:controls.rotateSpeed});
    window.inspectPose=(target,eye,fov=43)=>{isWhole=false;cameraTween=null;controls.autoRotate=false;camera.fov=fov;camera.clearViewOffset();camera.updateProjectionMatrix();moveTo(v(target),v(eye),true);controls.update();photo.refine();renderer.render(scene,camera);renderPending=true;};
    window.getPose=()=>[controls.target.toArray(),camera.position.toArray()];
    window.poseReady=()=>!cameraTween&&!isBusy;
    window.projectPoint=(xyz)=>{camera.updateMatrixWorld();let p=v(xyz).project(camera);let r=renderer.domElement.getBoundingClientRect();return [r.left+r.width*(p.x+1)/2,r.top+r.height*(1-p.y)/2,p.z]};
    window.checkPlan=()=>data.campuses[selected].items.map(b=>({id:b.id,foot:b.foot.length,locatable:!!b.target,seen:b.foot.some(p=>p.shell.some((q,j)=>{let a=p.shell[(j+1)%p.shell.length];return lookup({x:(q[0]+a[0])/2,y:b.top,z:(q[1]+a[1])/2})?.id===(b.mergedInto||b.id)}))}));
  }
  new ResizeObserver(()=>{if(model&&isWhole&&!isBusy&&!current&&page==='home')overview(true)}).observe(host);
  requestAnimationFrame(tick);
  const [c,i]=link(), study=new URLSearchParams(location.search).get('study');
  loadCampus(c,'lite',i).then(()=>{
    // A study has no presumed campus position. Keep the navigation hash on
    // the whole campus and never use the spacecraft's lawn as a placeholder.
    const params=new URLSearchParams(location.search);
    if(!study&&!i&&selected===c&&model&&!isBusy&&params.has('names')){names.set(true);const key=params.get('names');if(key&&key!=='1')names.jump(key)}
    if(!study||i||c!=='shahe'||selected!==c||isBusy||!model)return;
    const ix=data.artwork.findIndex(a=>a.id===study);
    if(ix>=0)exhibits.open(ix);
  });
}
