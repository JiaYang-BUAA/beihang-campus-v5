// Local site materials. No photographs, billboards or remote assets.
// Each finish is attached to a distinct mesh in the GLB and remains movable in 3D.
export function createPhotoLighting(THREE,renderer,scene,camera,sun,hemi,fill,sky){
 const dry={value:0};
 const saved={sky:sky.material.fragmentShader};
 const common=[
 'varying vec3 vSite;',
 'uniform float uAutumn;',
 'float siteHash(vec2 p){vec3 h=fract(p.xyx*vec3(.1031,.1030,.0973));h+=dot(h,h.yzx+33.33);return fract((h.x+h.y)*h.z);}',
 'float grain(vec2 p){vec2 a=floor(p),t=fract(p);t=t*t*(3.-2.*t);return mix(mix(siteHash(a),siteHash(a+vec2(1.,0.)),t.x),mix(siteHash(a+vec2(0.,1.)),siteHash(a+1.),t.x),t.y);}',
 'float siteGrid(vec2 p,float w){vec2 aa=max(fwidth(p),vec2(.0001));vec2 d=abs(fract(p-.5)-.5);vec2 g=clamp((w+aa*.5-d)/aa,0.,1.)*min(vec2(1.),w*2./aa);return max(g.x,g.y);}'
 ].join('\n')+'\n';
 const finishes={
 stonewall:[
 'vec3 N=abs(inverseTransformDirection(normalize(vNormal),viewMatrix));',
 'vec2 uv=N.y>.8?vSite.xz:(N.x>N.z?vSite.zy:vSite.xy);',
 'float fade=1.-smoothstep(.025,.29,length(fwidth(uv)));',
 'float shade=(grain(uv*vec2(.59,1.72))-.5)*.087+fade*(grain(uv*vec2(4.,15.))-.5)*.119;',
 'shade+=fade*(grain(uv*27.)-.5)*.107+(grain(uv*3.7)-.5)*.054;',
 'shade+=(siteHash(floor(uv*vec2(1.3,.87)))-.5)*.043;',
 'diffuseColor.rgb*=1.+shade;'
 ].join('\n'),
 asphalt:[
 'vec2 uv=vSite.xz;float fog=1.-smoothstep(.016,.11,length(fwidth(uv)));',
 'float grit=siteHash(floor(uv*177.))-.5;float h=grain(uv*7.59)-.5;',
 'diffuseColor.rgb*=1.+fog*(.46*grit+.24*(grain(uv*57.)-.5))+.12*h+.117*(grain(uv*.75)-.5);'
 ].join('\n'),
 pavement:[
 'vec2 uv=vSite.xz;float d=length(fwidth(uv));',
 'vec2 q=uv*vec2(.84,1.35);q.x+=.5*mod(floor(q.y),2.);',
 'float j=siteGrid(q,.005);float val=(siteHash(floor(q))-.5)*.092;',
 'val+=.084*(grain(uv*57.)-.5)*(1.-smoothstep(.013,.14,d));',
 'diffuseColor.rgb*=(1.+val-.44*j);'
 ].join('\n'),
 grass:[
 'vec2 uv=vSite.xz;float k=.11*(grain(uv*.52)-.5)+.21*(grain(uv*5.)-.5)+.25*(grain(uv*33.)-.5);',
 'diffuseColor.rgb*=1.+k; diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.18,.807,.45),uAutumn*.8);'
 ].join('\n'),
 basin:[
 // Unequal rounded pebbles in world coordinates. Elliptical lighting, a small contact shadow
 // and a second scale of roughness keep the bed continuous at eye height and in overhead views.
 'vec2 uv=vSite.xz*vec2(6.26,6.88);mat2 turn=mat2(.972,.235,-.235,.972);uv=turn*uv;',
 'vec2 b=floor(uv),f=fract(uv),best=vec2(0.);float d0=30.,d1=30.,value=.0;',
 'for(int k=-1;k<=1;k++){ for(int l=-1;l<=1;l++){',
 'vec2 s=vec2(float(k),float(l));vec2 c=b+s;vec2 dd=f-s-vec2(.13)-.74*vec2(siteHash(c),siteHash(c+57.));',
 'float h=dot(dd,dd);if(h<d0){d1=d0;d0=h;best=dd;value=siteHash(c+333.);}else d1=min(d1,h);}}',
 'float proximity=smoothstep(.004,.218,d1-d0);float r=clamp(sqrt(d0)*1.81,0.,1.);',
 'float shine=max(0.,dot(normalize(vec3(best*1.85,sqrt(max(.01,1.-r*r)))),normalize(vec3(-.68,.48,.78))));',
 'float lit=(.56+1.05*shine+.18*(1.-r))*(.59+.41*proximity)*(.68+.91*value);',
 'vec3 hue=mix(vec3(.69,.61,.59),vec3(1.39,1.1,.925),siteHash(floor(uv-best)+122.));',
 'float fade=1.-smoothstep(1.4,6.65,length(fwidth(uv)));',
 'diffuseColor.rgb*=mix(vec3(.87),hue*lit*vec3(1.42,1.31,1.32),fade);'
 ].join('\n'),
 trees:[
 'float branch=step(diffuseColor.g,diffuseColor.r*1.08);',
 'float v=grain(vSite.xz*.42+vSite.yy*.142)*.55+grain(vSite.xy*1.41)*.28+siteHash(floor(vSite.zx*4.))*.17;',
 'float m=clamp((v-.162)*1.53,0.,1.);',
 'vec3 leaf=mix(vec3(.072,.007,.003),vec3(.91,.315,.024),m)*clamp(.57+diffuseColor.g*2.15,.51,1.24);',
 'vec3 bark=mix(diffuseColor.rgb,vec3(.6,.527,.41),1.-smoothstep(1.72,2.14,vSite.y));',
 'vec3 green=diffuseColor.rgb*vec3(1.26,1.14,1.24);',
 'float dapple=grain(vSite.xy*10.4+vSite.zz*7.2)*.86+grain(vSite.zy*23.)*.42; diffuseColor.rgb=mix(mix(green,leaf,uAutumn)*(.54+.63*dapple),bark,branch);'
 ].join('\n'),
 survey:[
 // Very subtle material variation for the unclassified solid stone and paving batch.
 'vec3 N=abs(inverseTransformDirection(normalize(vNormal),viewMatrix));',
 'vec2 uv=N.y>.75?vSite.xz:(N.x>N.z?vSite.zy:vSite.xy);',
 'float bright=smoothstep(.16,.34,diffuseColor.r);',
 'float tame=1.-smoothstep(.055,.43,length(fwidth(uv)));',
 'diffuseColor.rgb*=1.+bright*tame*(.058*(grain(uv*12.9)-.5)+.055*(grain(uv*vec2(1.35,3.57))-.5));'
 ].join('\n')
 };
 let panes=null,pass=null,rails=[],wet=[],campus='',current=false,modeDry=false,drawFacade=null;
 const mirrorUniforms={uBuff:{value:null},uFMat:{value:new THREE.Matrix4()},uFace:{value:0}};
 sky.material.uniforms.uAutumn=dry;
 sky.material.fragmentShader='uniform float uAutumn;\n'+saved.sky.replace('float g=pow(',[
  'float alt=clamp(d.y*1.49+.172,0.,1.);',
  'vec3 frost=mix(vec3(.158,.407,.943),vec3(.022,.109,.507),pow(alt,.856));',
  'col=mix(col,frost,uAutumn);',
  'float g=pow('].join('\n'));
 sky.material.needsUpdate=true;
 function define(mat,tag,edit,light=''){
   mat.onBeforeCompile=s=>{
    s.uniforms.uAutumn=dry;
    if(tag==='mirrorpanel')Object.assign(s.uniforms,mirrorUniforms);
    if(tag==='returnGlass')Object.assign(s.uniforms,court);
    s.vertexShader='varying vec3 vSite;\n'+s.vertexShader.replace('#include <project_vertex>',[
     '#include <project_vertex>','vec4 site=vec4(transformed,1.);',
     '#ifdef USE_INSTANCING','site=instanceMatrix*site;','#endif','vSite=(modelMatrix*site).xyz;'].join('\n'));
    const vary=tag==='returnGlass'?returnVars:tag==='mirrorpanel'?'uniform sampler2D uBuff;uniform mat4 uFMat;uniform float uFace;\n':'';
    s.fragmentShader=common+vary+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+edit)
     .replace('#include <opaque_fragment>',light+'\n#include <opaque_fragment>');
   };
   mat.customProgramCacheKey=()=>'campus-surface-5-'+campus+'-'+tag;
 }
 // Two narrow return walls on the upper D court face each other. Their
 // reflection planes are perpendicular to the main curtain wall. Build only
 // near D, sample the actual opposite wall through the cut, and dispose by campus.
 let courtEnabled=false,returns=[];
 const court={uWear:{value:0},uWest:{value:null},uEast:{value:null},uWMatrix:{value:new THREE.Matrix4()},uEMatrix:{value:new THREE.Matrix4()}};
 const returnVars='uniform sampler2D uWest;uniform sampler2D uEast;uniform float uWear;uniform mat4 uWMatrix;uniform mat4 uEMatrix;\n';
 function setupD(mat){
  const daylight=mat.onBeforeCompile;
  define(mat,'returnGlass','',[
   'if(abs(vSite.x-387.5)<112.&&vSite.z>50.0&&vSite.z<229.){',
   ' float lumaD=dot(outgoingLight,vec3(.26,.62,.12));',
   ' outgoingLight=mix(outgoingLight,vec3(lumaD),.34);',
   ' if(uWear>.001&&abs(abs(vSite.x-387.5)-12.124)<.003&&vSite.z>196.22&&vSite.z<209.2&&vSite.y>13.){',
   '  bool westD=vSite.x<387.5;',
   '  vec4 dd=(westD?uWMatrix:uEMatrix)*vec4(vSite,1.);',
   '  vec2 st=dd.xy/max(.00001,dd.w)*.5+.5;',
   '  float trim=min(min(st.x,1.-st.x),min(st.y,1.-st.y));',
   '  float wobble=(siteHash(floor(vSite.zy*vec2(.76,.88)))-.5)*.00094;',
   '  vec2 ct=clamp(st+vec2(wobble,wobble*.45),.001,.999);',
   '  vec3 mD=westD?texture2D(uWest,ct).rgb:texture2D(uEast,ct).rgb;',
   '  float fD=.36+.17*pow(1.-abs(normalize(cameraPosition-vSite).x),2.);',
   '  vec3 glazing=mD*vec3(.57,.62,.65)+diffuseColor.rgb*.25;',
   '  outgoingLight=mix(outgoingLight,glazing,uWear*smoothstep(.0,.024,trim)*(.48+fD));',
   ' }',
   '}'
  ].join('\n'));
  const reflected=mat.onBeforeCompile;
  mat.onBeforeCompile=(s,r)=>{daylight.call(mat,s,r);reflected.call(mat,s,r)}
 }
 function reflectCourt(){
  if(!courtEnabled)return;
  const p=camera.position;
  court.uWear.value=0;
  if(p.y<11||p.y>55||p.z<166||p.z>212||p.x<375.45||p.x>399.55)return;
  if(!returns.length){
   const w=Math.min(1152,Math.max(512,hostWidth()));
   returns=[[375.376,1,court.uWMatrix],[399.624,-1,court.uEMatrix]].map(([x,n,m])=>({
     x,m,clip:[new THREE.Plane(new THREE.Vector3(n,0,0),-n*x-.143)],
     rc:new THREE.PerspectiveCamera(),tex:new THREE.WebGLRenderTarget(w,Math.round(w*.71),{depthBuffer:true,generateMipmaps:false})
   }));
  }
  const fr=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  if(!returns.some(o=>fr.intersectsBox(new THREE.Box3(new THREE.Vector3(o.x,13.,196.25),new THREE.Vector3(o.x,45.7,209.12)))))return;
  const old=renderer.getRenderTarget(),planes=renderer.clippingPlanes,need=renderer.shadowMap.needsUpdate;
  court.uWest.value=court.uEast.value=null;
  const dl=camera.getWorldDirection(new THREE.Vector3());dl.x*=-1;
  try{
   renderer.shadowMap.needsUpdate=false;
   for(const {x,m,clip,rc,tex} of returns){
    rc.position.copy(p);rc.position.x=2*x-p.x;
    rc.up.set(0,1,0).applyQuaternion(camera.quaternion);rc.up.x*=-1;
    rc.lookAt(rc.position.clone().add(dl));rc.near=camera.near;rc.far=camera.far;
    rc.projectionMatrix.copy(camera.projectionMatrix);rc.projectionMatrixInverse.copy(camera.projectionMatrixInverse);rc.updateMatrixWorld();
    m.value.multiplyMatrices(rc.projectionMatrix,rc.matrixWorldInverse);
    renderer.clippingPlanes=clip;renderer.setRenderTarget(tex);renderer.clear();renderer.render(scene,rc)
   }
  }finally{renderer.setRenderTarget(old);renderer.clippingPlanes=planes;renderer.shadowMap.needsUpdate=need}
  court.uWest.value=returns[0].tex.texture;court.uEast.value=returns[1].tex.texture;
  court.uWear.value=THREE.MathUtils.smoothstep(p.z,166,189)*THREE.MathUtils.smoothstep(p.y,11,21);
 }
 function installFacade(mesh){
   const width=Math.min(1536,Math.max(864,hostWidth()));
   const tex=new THREE.WebGLRenderTarget(width,Math.round(width*.67),{depthBuffer:true,type:THREE.UnsignedByteType,
     minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,generateMipmaps:false});
   const rc=new THREE.PerspectiveCamera(),eye=new THREE.Vector3(),look=new THREE.Vector3(),up=new THREE.Vector3();
   const north=campus==='xueyuan',faceDir=north?-1:1;
   const z=north?204.257:-144.19,clip=[new THREE.Plane(new THREE.Vector3(0,0,faceDir),-faceDir*z-.53)];
   meshFocus.set(...(north?[387.5,22,204.257]:[-5,25,-144]));
   mirrorUniforms.uBuff.value=tex.texture;
   panes=mesh;pass=tex;
   define(mesh.material,'mirrorpanel','',[
    'vec4 ndc=uFMat*vec4(vSite,1.); vec2 uv=ndc.xy/max(ndc.w,.0001)*.5+.5;',
    'float b=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));',
    'float w=uFace*smoothstep(.0,.037,b);',
    'float offset=(siteHash(floor(vSite.xy*vec2(1.37,.92)))-.5)*.00165;',
    'vec3 r=texture2D(uBuff,clamp(uv+vec2(offset,offset*.3),.001,.999)).rgb;',
    'float panelMask=1.-step(15.59,abs(vSite.x+5.));',
    'vec3 base=diffuseColor.rgb*vec3(.891,.98,1.03);',
    'vec3 skyTint=vec3(.245,.605,1.18)*(.75+base.g);',
    'vec3 reflectColour=r*vec3(.62,.84,1.10)+skyTint*clamp(r.b*.379,.001,.58);',
    'float strength=mix(.46,.29,panelMask);',
    // Convert display-referred pane medians to the renderer light domain. Reflections
    // remain a live contribution and grow towards glancing views and summer mode.
    'mat3 ai=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777);',
    'mat3 ao=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);',
    'vec3 q=clamp(inverse(ao)*diffuseColor.rgb,vec3(.001),vec3(.935));',
    'vec3 vA=1.-.983729*q;vec3 vB=.0245786-.432951*q;vec3 vC=-.000090537-.238081*q;',
    'vec3 linearChip=clamp(inverse(ai)*((sqrt(max(vec3(.0),vB*vB-4.*vA*vC))-vB)/(2.*vA))*.525,vec3(.003),vec3(2.3));',
    'float grazing=1.-abs(normalize(cameraPosition-vSite).z);',
    'float weight=clamp(.64+.28*uAutumn-.77*pow(grazing,1.43),.11,.94);',
    'vec3 plate=mix(base*mix(.38,.535,panelMask)+reflectColour*strength,linearChip,weight);',
    north?'outgoingLight=mix(outgoingLight,base*vec3(.25,.43,.64)+r*vec3(.316,.475,.69),w);':
    'outgoingLight=mix(outgoingLight,plate,w);'
   ].join('\n'));
   drawFacade=(r,sc,cam)=>{
    if(cam!==camera||!mesh.visible)return;
    const a=THREE.MathUtils.clamp(((cam.position.z-z)*faceDir-2)/9,0,1)*THREE.MathUtils.clamp((210-cam.position.y)/73,0,1)*THREE.MathUtils.clamp((465-cam.position.distanceTo(meshFocus))/156,0,1);
    mirrorUniforms.uFace.value=a;if(a<.002)return;
    eye.copy(cam.position);eye.z=2*z-cam.position.z;
    cam.getWorldDirection(look);look.z=-look.z;look.add(eye);
    up.set(0,1,0).applyQuaternion(cam.quaternion);up.z=-up.z;
    rc.position.copy(eye);rc.up.copy(up);rc.lookAt(look);rc.near=cam.near;rc.far=cam.far;
    rc.projectionMatrix.copy(cam.projectionMatrix);rc.projectionMatrixInverse.copy(cam.projectionMatrixInverse);rc.updateMatrixWorld();
    mirrorUniforms.uFMat.value.multiplyMatrices(rc.projectionMatrix,rc.matrixWorldInverse);
    const old=r.getRenderTarget(),planes=r.clippingPlanes,need=r.shadowMap.needsUpdate;
    mesh.visible=false;r.clippingPlanes=clip;r.shadowMap.needsUpdate=false;
    try{r.setRenderTarget(tex);r.clear();r.render(sc,rc)}
    finally{r.setRenderTarget(old);r.clippingPlanes=planes;r.shadowMap.needsUpdate=need;mesh.visible=true}
   };
 }
 function hostWidth(){return renderer.domElement.clientWidth||window.innerWidth}
 const meshFocus=new THREE.Vector3(-5,25,-144);
 function defaults(){
   const active=current&&campus==='shahe',m=active&&modeDry;
   dry.value=m?1:0;
   for(const f of rails)f.visible=m;
   for(const f of wet)f.visible=!m;
   sun.target.position.set(0,0,0);
   if(current){
    sun.position.set(...(campus==='shahe'?[-604,688,492]:campus==='xueyuan'?[545,721,-445]:[570,864,578]));
    sun.intensity=m?4.01:(campus==='shahe'?3.32:2.83);sun.color.set(m?0xfff0df:0xfff2db);
    hemi.intensity=m?.89:1.51;fill.intensity=m?.31:.51;
    fill.position.set(...(campus==='xueyuan'?[-490,304,159]:[481,396,235]));
    renderer.toneMappingExposure=m?1.143:1.049;
   }else{
    sun.position.set(570,920,510);sun.color.set(0xfff1d8);sun.intensity=2.52;
    fill.intensity=.50;fill.position.set(500,450,-500);hemi.intensity=1.60;
    renderer.toneMappingExposure=.99;
   }
   renderer.shadowMap.needsUpdate=true;prior='';
 }
 let prior='';
 function refine(){
   // Refocus the shadow map on the part visible at walking distance. No animated shader loop.
   const p=camera.position;let key='',ft=[0,0,0],extent=873;
   if(current&&p.y<111){
    if(campus==='shahe'&&p.z<60&&p.z>-212&&Math.abs(p.x)<156){
     key='north';ft=[-7,14,-82];extent=181;
    }else if(campus==='shahe'&&p.x>81.5&&p.x<103.7&&p.z>286&&p.z<318&&p.y<21){
     // The ground photo shows a diagonal return shadow across the rear wall.
     // Use a local light volume so the wings and engraved plate cast short shadows.
     key='ship';ft=[92.5,8.5,280.3];extent=30.5;
    }else if(campus==='shahe'&&p.z>=61&&p.z<338&&p.x>-96&&p.x<271){
     key='classes';ft=[54,10,224];extent=181;
    }else if(campus==='shahe'&&p.z>337&&Math.abs(p.x)<126){
     key='south';ft=[-3.4,4,409];extent=107;
    }else if(campus==='xueyuan'&&p.x>411&&p.z<-191&&p.z>-381){
     key='oldgate';ft=[494,4,-280];extent=117;
    }else if(campus==='xueyuan'&&p.x>234&&p.z>-109&&p.z<285){
     key='hall';ft=[387,11,115];extent=206;
    }else if(campus==='hangzhou'&&Math.abs(p.x)<160&&p.z>228){
     key='gate';ft=[0,18,343];extent=212;
    }else if(campus==='hangzhou'&&p.z>-246&&p.z<228&&Math.abs(p.x)<312){
     key='roof';ft=[0,9,0];extent=386;
    }
   }
   if(prior===key+':'+current)return;prior=key+':'+current;
   const sh=sun.shadow.camera;
   sun.target.position.set(...ft);
   const dir=!current?[570,920,510]:campus==='xueyuan'?[545,721,-445]:campus==='shahe'?(key==='ship'?[-438,706,658]:key==='classes'?[-759,401,-232]:modeDry&&key==='north'?[-272,194,936]:[-604,688,492]):[570,864,578];
   sun.position.set(...dir.map((v,i)=>v+ft[i]));
   sun.target.updateMatrixWorld();sun.updateMatrixWorld();sun.shadow.normalBias=key==='ship'?.009:current&&key?(extent>300?.105:.048):.29;
   sun.shadow.bias=key==='ship'?-.000013:current&&key?(extent>300?-.00011:-.000052):-.00019;
   Object.assign(sh,{left:-extent,right:extent,top:extent,bottom:-extent,near:25,far:2460});
   sh.updateProjectionMatrix();renderer.shadowMap.needsUpdate=true;
 }
 function begin(c,m){
  campus=c;current=m!=='original';courtEnabled=c==='xueyuan'&&m==='lite';rails=[];wet=[];
 }
 function decorate(o){
  if(!current)return;
  const mat=o.material,layer=mat.userData?.layer;
  if(layer==='winterrail'||layer==='winterdetail'||layer==='runoff')rails.push(o);
  if(layer==='pool')wet.push(o);
  if(layer==='waterglass'){mat.roughness=.84;mat.metalness=.09}
  if(layer==='mirrorpanel')installFacade(o);
  else if(layer==='glass'&&campus==='xueyuan'){
   mat.roughness=.32;mat.metalness=.24;
   if(courtEnabled)setupD(mat);
  }else if(layer==='lobby'){
   mat.transparent=true;mat.depthWrite=false;mat.opacity=.58;mat.roughness=.46;mat.metalness=.06;mat.forceSinglePass=true;
   define(mat,'lobby','',[
    'float gleam=.2+.43*abs(normalize(cameraPosition-vSite).y);',
    'vec3 tone=vec3(.043,.070,.108)*(.91+.045*grain(vSite.zy*.35));',
    'outgoingLight=mix(min(outgoingLight,vec3(.118,.166,.217)),tone,gleam);'
   ].join('\n'));
  }else if(layer==='asphalt'||layer==='basin'||layer==='winterrail'){
    const tweak=layer==='basin'?'outgoingLight+=diffuseColor.rgb*.47;':layer==='asphalt'?'outgoingLight+=diffuseColor.rgb*.176;':'outgoingLight+=diffuseColor.rgb*.275;';
    define(mat,layer,finishes[layer]||'',tweak);
  }else if(Object.hasOwn(finishes,layer))define(mat,layer,finishes[layer]);
 }
 // Contact shade at recesses and along the edges of horizontal surfaces. Resolve
 // from the actual logarithmic camera depth. A single pass, no accumulation and
 // no animation when the user is idle. Use the standard path on smaller GPUs.
 let frame=null,post=null,quad=null,screen=null;
 const dims=new THREE.Vector2();
 const fx={uSource:{value:null},uZ:{value:null},uInv:{value:new THREE.Vector2()},uProj:{value:new THREE.Vector4()},uFar:{value:1}};
 function closeFrame(){
  if(frame){frame.dispose();frame=null}
  if(quad){quad.material.dispose();quad.geometry.dispose();quad=null;post=null;screen=null}
 }
 function drawMain(baseRender){
  if(!current||renderer.getRenderTarget()||hostWidth()<700||!renderer.extensions.has('EXT_color_buffer_float'))return false;
  renderer.getDrawingBufferSize(dims);
  if(dims.x<48||dims.y<48||dims.x*dims.y>16000000)return false;
  if(!post){
   post=new THREE.Scene();screen=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
   const mat=new THREE.ShaderMaterial({
    uniforms:fx,depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 vTex;void main(){vTex=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:[
     'varying vec2 vTex; uniform sampler2D uSource,uZ;uniform vec2 uInv;uniform vec4 uProj;uniform float uFar;',
     'vec3 worldAt(vec2 uv){float d=exp2(texture2D(uZ,uv).r*uFar)-1.;return vec3((2.*uv-1.+uProj.zw)*uProj.xy*d,-d);}',
     'float roughShade(vec3 pos){',
     'vec2 dx=vec2(uInv.x,0.),dy=vec2(0.,uInv.y);',
     'vec3 r=worldAt(vTex+dx)-pos,l=pos-worldAt(vTex-dx),u=worldAt(vTex+dy)-pos,d=pos-worldAt(vTex-dy);',
     'vec3 n=cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(d.z)?u:d);',
     'if(dot(n,n)<1.e-15)return 1.;n=normalize(n);',
     'float dep=-pos.z;float reg=clamp(dep*.038,.43,2.42);',
     'float pixel=dep*uProj.y*2.*uInv.y;',
     'float extent=clamp(reg/max(.0001,pixel),4.,62.);',
     'float noise=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));',
     'float az=noise*6.2831853;vec2 v=vec2(cos(az),sin(az));',
     'mat2 spin=mat2(-.737369,.67549,-.67549,-.737369);float shade=.0;',
     'for(int j=0;j<18;j++){float t=(float(j)+.53)/18.;',
     'vec2 w=vTex+v*uInv*(1.2+extent*t*t);v=spin*v;',
     'vec3 q=worldAt(w)-pos;float h=max(.0001,length(q));',
     'float occ=clamp((dot(q,n)-max(.004,pixel*.255))/h-.085,0.,1.);',
     'shade+=occ*(1.-smoothstep(reg*.27,reg*1.22,h));}',
     'float fall=1.-smoothstep(210.,455.,dep);return 1.-fall*min(.49,shade*.124);}',
     'void main(){vec3 col=texture2D(uSource,vTex).rgb;vec3 p=worldAt(vTex);',
     'bool exposed=texture2D(uZ,vTex).r>.999999;',
     'if(!exposed && -p.z<455.)col*=roughShade(p);gl_FragColor=vec4(col,1.);',
     'if(!exposed){',
     '#include <tonemapping_fragment>',
     '}',
     '#include <colorspace_fragment>',
     '}'].join('\n')
   });
   quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),mat);quad.frustumCulled=false;post.add(quad);
  }
  if(!frame||frame.width!==dims.x||frame.height!==dims.y){
   if(frame)frame.dispose();
   frame=new THREE.WebGLRenderTarget(dims.x,dims.y,{type:THREE.HalfFloatType,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,
     samples:dims.x>3000?2:4,depthBuffer:true,depthTexture:new THREE.DepthTexture(dims.x,dims.y,THREE.UnsignedIntType)});
   fx.uSource.value=frame.texture;fx.uZ.value=frame.depthTexture;
   fx.uInv.value.set(1/dims.x,1/dims.y);
  }
  const m=camera.projectionMatrix.elements;
  fx.uProj.value.set(1/m[0],1/m[5],m[8],m[9]);fx.uFar.value=Math.log2(camera.far+1);
  renderer.setRenderTarget(frame);
  try{baseRender(scene,camera)}finally{renderer.setRenderTarget(null)}
  baseRender(post,screen);return true;
 }

 function end(){
   closeFrame();
   drawFacade=null;
   for(const a of returns)a.tex.dispose();
   returns=[];courtEnabled=false;court.uWest.value=court.uEast.value=null;court.uWear.value=0;
   if(pass)pass.dispose();pass=null;panes=null;mirrorUniforms.uBuff.value=null;mirrorUniforms.uFace.value=0;
   wet=[];rails=[];
 }
 function setSeason(flag){modeDry=Boolean(flag);defaults();refine()}
 return {begin,decorate,defaults,refine,end,drawMain,setSeason,paintFacade(){if(drawFacade)drawFacade(renderer,scene,camera);reflectCourt()},get drained(){return modeDry},get active(){return current&&campus==='shahe'&&wet.length>0}};
}

