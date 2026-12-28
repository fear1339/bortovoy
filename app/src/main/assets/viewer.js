// One on-demand renderer for all garage views. All dimensions in metres.
(function (T) {
  'use strict';
  const PI = Math.PI;
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const defaults = {polo:'#858b92', kia:'#103366'};
  const views = {hero:[-.725,.118,.98], front:[-PI/2,.102,1],
    side:[0,.065,1], back:[PI/2,.134,1], rear:[.8,.18,1]};
  const inside = {hero:[-2.57,.69,1],front:[2.56,.72,1],
    side:[PI,.3,1],back:[PI,1.48,1]};

  // A virtual photo studio, in linear HDR. Long strip softboxes trace the shoulders
  // and roof, while dark flags give contrast to doors, chrome and tinted glass.
  function studioLighting(renderer) {
    const w=512,h=256, pixels=new Uint16Array(w*h*4);
    const half=T.DataUtils.toHalfFloat;
    for(let j=0,k=0;j<h;j++) {
      const el=(j/(h-1)-.5)*PI, y=Math.sin(el), r=Math.cos(el);
      for(let i=0;i<w;i++) {
        const az=(i/w-.5)*2*PI,x=r*Math.cos(az),z=r*Math.sin(az);
        const u=Math.abs(x),v=Math.abs(z);
        let cold=0, warm=0, l=y<0 ? .045+.06*(-y) : .24+.32*y;
        if(y>0){
          const wall=y/Math.max(.001,u,v);
          if(wall<.16) l=.018;
          if(wall>.18 && wall<.46) l=.54;
          if(wall>.48 && wall<.64) l=.07;
          if(wall>.65 && wall<1.01) l=.28;
          if(wall>1.05) l=.46;
          if(v>u && u/v<.92){
            if(wall>.38 && wall<.48) l+=1.3;
            if(wall>.87 && wall<1.25) cold+=1.35;
            if(wall>1.39 && wall<1.49) cold+=2.3;
          }
          if(u>=v && v/u<.87){
            if(wall>.76 && wall<1.35) warm+=.87;
            if(wall>.20 && wall<.28) cold+=1.9;
          }
          if(v/y<.52 && u/y<1.2) l=.83;
          if(v/y<.38 && u/y<1.2) l=.18;
          if(v/y<.08 && u/y<.85) l=1.3;
          if((x<0 && z>0) && wall>.5 && wall<1.2 && Math.abs(u-v)<.18) warm+=2;
        }
        pixels[k++]=half(.93*l+.77*cold+warm);
        pixels[k++]=half(.97*l+.89*cold+.955*warm);
        pixels[k++]=half(l+cold+.89*warm);
        pixels[k++]=half(1);
      }
    }
    const env=new T.DataTexture(pixels,w,h,T.RGBAFormat,T.HalfFloatType);
    env.mapping=T.EquirectangularReflectionMapping;
    env.needsUpdate=true;
    const generator=new T.PMREMGenerator(renderer);
    const target=generator.fromEquirectangular(env);
    generator.dispose(); env.dispose();
    return target;
  }

  // Model real studio strip lights with a finite distance to the body.
  // Their specular reflections move across the clear coat as the camera orbits.
  function clearCoat(shader){
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 wp=cameraPosition-inverseTransformDirection(normalize(vViewPosition),viewMatrix)*length(vViewPosition);
      vec3 n=inverseTransformDirection(normal,viewMatrix);
      vec3 dir=normalize(wp-cameraPosition);
      vec3 r=reflect(dir,n);
      float fres=0.07+.93*pow(clamp(1.+dot(dir,n),0.,1.),4.);
      vec3 hit=wp+r*((3.86-wp.y)/max(r.y,.001));
      float roofLight=1.-smoothstep(.043,.124,abs(abs(hit.z)-1.48));
      roofLight*=1.-smoothstep(3.2,3.55,abs(hit.x+.58));
      float keyLight=1.-smoothstep(.042,.112,abs(hit.x+2.42));
      keyLight*=1.-smoothstep(1.6,1.92,abs(hit.z));
      vec3 sideHit=wp+r*(4.4-sign(r.z)*wp.z)/max(.001,abs(r.z));
      float shoulder=(1.-smoothstep(.046,.124,abs(sideHit.y-1.42+.043*sideHit.x)))
           *(1.-smoothstep(5.3,5.75,abs(sideHit.x)));
      float strip=(1.-smoothstep(.095,.21,abs(sideHit.y-2.7+.13*sideHit.x)))
           *(1.-smoothstep(3.5,4.0,abs(sideHit.x-.23)));
      float flakes=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*4315.38);
      outgoingLight*=vec3(.99,.97,.94)*(.973+flakes*.054);
      outgoingLight+=vec3(.94,.96,1.)*fres*(1.6*roofLight+2.9*keyLight+2.4*shoulder+1.6*strip);
      #include <opaque_fragment>
    `);
  }

  // Screen-space backdrop. Intersect camera rays with the studio floor for
  // shadows and texture. The secondary camera renders a dim, satin reflection.
  function backdrop(){
    const material=new T.ShaderMaterial({
      uniforms:{
        eye:{value:new T.Vector3()},unproject:{value:new T.Matrix4()},
        reflection:{value:null},wheel:{value:new T.Vector3()},
        pixel:{value:new T.Vector2()},mirror:{value:1}
      },
      depthWrite:false, depthTest:false,
      vertexShader:`
        varying vec2 coord;
        void main(){coord=uv; gl_Position=vec4(position.xy,0.,1.);}
      `,
      fragmentShader:`
        varying vec2 coord;
        uniform vec3 eye, wheel;
        uniform mat4 unproject;
        uniform sampler2D reflection;
        uniform vec2 pixel;
        uniform float mirror;
        float noise(vec2 p){
          vec3 q=fract(vec3(p.xyx)*.1031);
          q+=dot(q,q.yzx+33.33);
          return fract((q.x+q.y)*q.z);
        }
        float oval(vec2 d){return exp(-dot(d,d));}
        void main(){
          vec2 uv=coord, screen=uv*2.-1.;
          vec4 wp=unproject*vec4(screen,.25,1.);
          vec3 ray=normalize(wp.xyz/wp.w-eye);
          vec2 p=eye.xz+ray.xz*(eye.y/max(-ray.y,.0001));
          float dist=length(p);
          float grain=noise(gl_FragCoord.xy)-.5;
          // Cool architectural cyclorama with a horizontal recessed light.
          vec3 wall=mix(vec3(.154,.161,.175),vec3(.398,.399,.41),
                        oval(vec2(screen.x*.96,(uv.y-.54)*2.15)));
          float panels=fract(uv.x*3.65+.14);
          wall-=.06*(1.-smoothstep(.002,.005,panels));
          wall+=.012*(panels-.5)+.011*(noise(floor(uv*vec2(360.,28.)))-.5);
          float led=abs(uv.y-.726);
          wall+=vec3(.66,.83,.21)*(.97*exp(-led*314.)+.105*exp(-led*39.));
          vec3 ground=mix(vec3(.153,.155,.16),vec3(.401,.393,.387),
                          oval((p+normalize(eye.xz)*1.4)*.21));
          float floorMask=1.-smoothstep(4.6,6.1,dist);
          ground+=.023*(noise(floor(uv*vec2(24.,419.)))-.5);
          vec2 floorPos=p*(wheel.z<0.?vec2(1.65,1.17):vec2(1.));
          float body=oval(floorPos/vec2(2.4,1.1));
          float under=1.-smoothstep(.74,1.32,length(max(abs(floorPos)-vec2(1.33,.38),vec2(0.)) / vec2(.82,.55)));
          vec2 d=vec2(min(abs(p.x-wheel.x),abs(p.x-wheel.y)),abs(abs(p.y)-wheel.z));
          float tyres=oval(d/vec2(.34,.20))*.8+oval(d/vec2(.19,.109))*.78;
          ground*=1.-min(.91,body*.52+under*.48+tyres);
          if(mirror>.5 && floorMask>.01) {
            vec2 q=vec2(uv.x,1.-uv.y);
            vec2 b=pixel*vec2(.55,1.3);
            q.y+=grain*pixel.y*2.;
            vec4 r=texture2D(reflection,q)*.20;
            r+=.10*(texture2D(reflection,q+b)+texture2D(reflection,q-b)+
                  texture2D(reflection,q+vec2(b.x,-b.y))+texture2D(reflection,q+vec2(-b.x,b.y))+
                  texture2D(reflection,q+2.*b)+texture2D(reflection,q-2.*b)+
                  texture2D(reflection,q+vec2(0.,2.8*b.y))+texture2D(reflection,q-vec2(0.,2.8*b.y)));
            ground=mix(ground,sqrt(max(r.rgb,vec3(0.))),.155*r.a);
          }
          vec3 rgb=mix(wall,ground,floorMask);
          rgb*=1.-.115*dot(screen,screen);
          rgb+=grain*(.008+.017*floorMask);
          gl_FragColor=vec4(rgb,1.);
        }
      `
    });
    const plane=new T.Mesh(new T.PlaneGeometry(2,2),material);
    plane.frustumCulled=false;
    return plane;
  }
  function releaseModel(group) {
    const seen=new Set();
    function release(o){if(o && !seen.has(o)){seen.add(o);o.dispose()}}
    group.traverse(mesh=>{
      release(mesh.geometry);
      if(mesh.material) for(const m of [].concat(mesh.material)){
        for(const v of Object.values(m)) if(v && v.isTexture)release(v);
        release(m);
      }
    });
  }
  let shared=null,active=null;
  function makeStage(){
    const renderer=new T.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true,powerPreference:'low-power'});
    renderer.autoClear=false;
    renderer.toneMapping=T.ACESFilmicToneMapping;
    renderer.toneMappingExposure=.97;
    const canvas=renderer.domElement;
    canvas.style.cssText='display:block;width:100%;height:100%;touch-action:none;cursor:grab;user-select:none;transform:translateZ(0)';
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(),refCam=camera.clone();
    const floor=backdrop(),uniform=floor.material.uniforms;
    const mirror=new T.WebGLRenderTarget(240,128);
    uniform.reflection.value=mirror.texture;
    let env=null,firstFrame=true;
    const light=(c,intensity,x,y,z)=>{
      const l=new T.DirectionalLight(c,intensity);l.position.set(x,y,z);scene.add(l);
    };
    light(0xfffaf3,1.12,-4,6,3);
    light(0xdceaff,1.6,2.4,3.8,-5.5);
    light(0xd2dfff,.82,-1,1,6);
    scene.add(new T.HemisphereLight(0xe4edff,0xa5abb2,.15));
    let car,key,outline,insideMode=false;
    function setup({model,paint,design,color,kit='stock',spoiler=false,trim='stock',cabin=false}){
      const id=[model,paint,design,color,kit,spoiler,trim,cabin].join('|');
      if(key===id)return;
      const next=cabin?window.buildCabin(model,trim):
        window.buildSedan(model,paint||defaults[model],design||0,color||0,{kit,spoiler,trim});
      if(car){scene.remove(car);releaseModel(car)}
      car=next;key=id;scene.add(car);insideMode=cabin;
      uniform.wheel.value.set(...(cabin?[0,0,-10]:model==='kia'?[-1.415,1.285,.787]:[-1.38,1.172,.737]));
      outline=[];
      car.updateMatrixWorld(true);
      const vector=new T.Vector3();
      car.traverse(o=>{
        if(!o.isMesh)return;
        const {position}=o.geometry.attributes;
        for(let i=0;i<position.count;i+=9){
          vector.fromBufferAttribute(position,i).applyMatrix4(o.matrixWorld);
          outline.push(vector.x,vector.y,vector.z);
        }
        if(o.material.name==='paint'){
          o.material.onBeforeCompile=clearCoat;
          // Interreflection on the sill, shoulder and rocker panels.
          const ao=[];
          for(let i=0;i<position.count;i++){
            const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
            const side=clamp((Math.abs(z)-.44)*2.9,0,1);
            const low=clamp((y-.14)*1.45,0,1);
            const band=y-x*.04;
            const strip=Math.exp(-((band-.742)**2)/.007)*.57;
            const shadow=Math.exp(-((band-.42)**2)/.009)*.22;
            const value=clamp(.29+.71*low+side*(strip-shadow),.21,1.5);
            ao.push(value,value,value);
          }
          o.geometry.setAttribute('color',new T.Float32BufferAttribute(ao,3));
          o.material.vertexColors=true;
        }
      });
    }
    // Fit a sampled silhouette in projection space, even with a wide landscape phone.
    function frame(zoom){
      const m=camera.matrixWorldInverse.elements;
      let a=10,b=-10,c=10,d=-10;
      for(let j=0;j<outline.length;j+=3){
        const x=outline[j],y=outline[j+1],z=outline[j+2];
        const depth=-(m[2]*x+m[6]*y+m[10]*z+m[14]);
        const u=(m[0]*x+m[4]*y+m[8]*z+m[12])/depth;
        const v=(m[1]*x+m[5]*y+m[9]*z+m[13])/depth;
        a=Math.min(a,u);b=Math.max(b,u);c=Math.min(c,v);d=Math.max(d,v);
      }
      const f=Math.max((b-a)/(.9*camera.aspect),(d-c)/.765,.26/camera.aspect)/2/zoom;
      camera.fov=Math.atan(f)*360/PI;
      camera.updateProjectionMatrix();
      camera.projectionMatrix.elements[8]=(a+b)/(2*f*camera.aspect);
      camera.projectionMatrix.elements[9]=(c+d)/(2*f)-.025;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    }
    function draw(width,height,[yaw,pitch,zoom],moving){
      if(width<1||height<1||renderer.getContext().isContextLost())return;
      if(!env){
        env=studioLighting(renderer);scene.environment=env.texture;
      }
      const ratio=Math.min(2,window.devicePixelRatio||1,Math.sqrt(1580000/(width*height)));
      const w=Math.round(width*ratio),h=Math.round(height*ratio);
      if(canvas.width!==w||canvas.height!==h) {
        renderer.setSize(w,h,false);
        mirror.setSize(Math.ceil(w*.27),Math.ceil(h*.27));
        uniform.pixel.value.set(1/mirror.width,1/mirror.height);
      }
      const aspect=width/height;
      const distance=insideMode?4.1:7.65, horizontal=distance*Math.cos(pitch);
      const altitude=insideMode?.595:.675;
      camera.position.set(Math.sin(yaw)*horizontal,altitude+distance*Math.sin(pitch),Math.cos(yaw)*horizontal);
      camera.lookAt(0,altitude,0);
      camera.aspect=aspect;
      camera.updateMatrixWorld();
      frame(zoom);
      uniform.unproject.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);
      uniform.eye.value.copy(camera.position);
      uniform.mirror.value=moving?0:1;
      if(!moving){
        refCam.copy(camera);
        refCam.position.y*=-1;
        refCam.lookAt(0,-altitude,0);
        refCam.projectionMatrix.elements[9]*=-1;
        renderer.setRenderTarget(mirror);
        renderer.setClearColor(0,0);renderer.clear();
        renderer.render(scene,refCam);
        renderer.setRenderTarget(null);
      }
      renderer.clear();
      renderer.render(floor,camera);
      renderer.render(scene,camera);
      if(firstFrame){
        // WebView can composite a blank surface when the first GPU frame is
        // pending and the scene only redraws on demand. Fence that frame once.
        const gl=renderer.getContext();
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
        firstFrame=false;
      }
    }
    canvas.addEventListener('webglcontextrestored',()=>{
      if(env)env.dispose();
      env=null;firstFrame=true;
      if(active)active.redraw();
    });
    return {canvas,setup,draw};
  }

  function mount(el,opts){
    if(active)active.dispose();
    const options={design:0,color:0,...opts};
    const preset=key=>options.cabin?(inside[key]||inside.hero).slice():
      options.model==='kia'&&key==='hero'?[-PI+.795,.173,.98]:(views[key]||views.hero).slice();
    let pose=preset('hero'),frame=0,destroyed=false,moving=false,resize;
    const points=new Map();
    let lastDist=0,canvas,stage,previousWidth=0,previousHeight=0;
    const draw=()=>{
      frame=0;
      if(!destroyed&&stage){
        previousWidth=el.clientWidth;previousHeight=el.clientHeight;
        try {
          stage.draw(previousWidth,previousHeight,pose,moving);
          canvas.style.opacity='1';
        } catch(error){fallback(error)}
      }
    };
    const redraw=()=>{if(!frame&&!destroyed)frame=requestAnimationFrame(draw)};
    const zoom=factor=>{pose[2]=clamp(pose[2]*factor,.72,2.65);redraw()};
    const view=key=>{pose=preset(key);redraw()};
    function pointerDistance(){
      const [a,b]=points.values();return Math.hypot(a.x-b.x,a.y-b.y);
    }
    function pointerDown(e){
      if(e.button!==0||points.size>1)return;
      canvas.setPointerCapture(e.pointerId);
      points.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(points.size===2)lastDist=pointerDistance();
      canvas.style.cursor='grabbing';
    }
    function pointerMove(e){
      const point=points.get(e.pointerId);if(!point)return;
      const dx=e.clientX-point.x,dy=e.clientY-point.y;
      point.x=e.clientX;point.y=e.clientY;
      moving=true;
      if(points.size===2){
        const distance=pointerDistance();
        if(lastDist>3&&distance>3)zoom(distance/lastDist);
        lastDist=distance;
      }else{
        pose[0]-=dx*PI*1.92/el.clientWidth;
        pose[1]=clamp(pose[1]+dy*1.45/el.clientHeight,.035,options.cabin?1.52:1.26);
      }
      redraw();
    }
    function pointerUp(e){
      points.delete(e.pointerId);
      if(!points.size){canvas.style.cursor='grab';moving=false;redraw()}
    }
    function scroll(e){
      if(!e.ctrlKey && !el.closest('dialog,.immersive') && !e.shiftKey)return;
      e.preventDefault();zoom(Math.exp(-e.deltaY*.002));
    }
    function update(values){
      const inCabin=!!options.cabin;
      Object.assign(options,values);
      if(inCabin!==!!options.cabin)pose=preset('hero');
      if(stage&&!destroyed){
        try {stage.setup(options);redraw()}
        catch(error){fallback(error)}
      }
    }
    const listeners={pointerdown:pointerDown,pointermove:pointerMove,pointerup:pointerUp,
      pointercancel:pointerUp,lostpointercapture:pointerUp,wheel:scroll};
    function detach(){
      cancelAnimationFrame(frame);
      if(resize)resize.disconnect();
      if(!canvas)return;
      for(const [key,fn] of Object.entries(listeners))canvas.removeEventListener(key,fn);
      canvas.remove();
    }
    function dispose(){
      if(destroyed)return;
      destroyed=true;detach();active=null;
    }
    function fallback(error){
      console.warn('3D:',error);
      detach();stage=null;
      el.dataset.render='still';
      canvas=document.createElement('img');
      canvas.style.cssText='display:block;width:100%;height:100%;object-fit:contain';
      canvas.alt='Предпросмотр модели';canvas.src=opts.model==='kia'?'kia.jpg':'polo.jpg';
      el.appendChild(canvas);
      el.dispatchEvent(new Event('studiounavailable'));
    }
    try {
      stage=shared||(shared=makeStage());
      canvas=stage.canvas;
      stage.setup(options);
      canvas.setAttribute('aria-label',(opts.model==='polo'?'Volkswagen Polo Sedan':'Kia Cerato IV BD')+' в 3D. Вращайте пальцем, масштабируйте двумя.');
      canvas.style.opacity='0';
      el.appendChild(canvas);
      el.dataset.render='3d';
      for(const [key,fn] of Object.entries(listeners))canvas.addEventListener(key,fn,{passive:false});
      resize=new ResizeObserver(()=>{
        if(previousWidth!==el.clientWidth||previousHeight!==el.clientHeight)redraw();
      });
      resize.observe(el);
      // Let WebView show the garage and cached preview while shaders warm up.
      frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(draw)});
    }catch(error){fallback(error)}
    return active={dispose,update,zoom,view,reset:()=>view('hero'),redraw};
  }
  window.Studio={mount};
})(window.THREE);
