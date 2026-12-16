import * as THREE from 'three';

// A slow pressure wave with short, irregular gusts. The same wind reaches
// the sill a little later; the window attenuates it, never the outdoor tree.
export function breezeAt(t){
  const front=Math.sin(.67*t-.9)+.58*Math.sin(1.37*t+.4)+.48*Math.sin(.28*t);
  const gust=THREE.MathUtils.smoothstep(front,-.45,1.66);
  return (.16+.84*gust)*(.72+.23*Math.sin(2.84*t)+.16*Math.sin(5.17*t+1.6));
}

// A whole branch, twigs and folded leaves share one draw per depth. Stem
// vertices and leaf roots at the same point receive exactly the same sway.
function crown(layer,random){
  const vertices=[],colors=[],flex=[],indices=[];
  function vertex(p,c,tip=0,phase=0){
    vertices.push(p.x,p.y,p.z);colors.push(c.r,c.g,c.b);flex.push(tip,phase);
    return vertices.length/3-1;
  }
  const v=(...args)=>new THREE.Vector3(...args);
  const bark=new THREE.Color('#342919'),sunlit=bark.clone().multiplyScalar(1.85);
  function stem(points,radius){
    let last;
    for(let i=0;i<points.length;i++){
      const p=points[i],d=points[Math.min(i+1,points.length-1)].clone().sub(points[Math.max(i-1,0)]).normalize();
      const w=radius*(1-.74*i/(points.length-1)),side=v(0,d.z,-d.y).normalize().multiplyScalar(w);
      const n=vertex(p.clone().sub(side),bark);
      vertex(p.clone().add(side),sunlit);
      if(i)indices.push(last,last+1,n,n,last+1,n+1);
      last=n;
    }
  }
  const palette=['#667b35','#809340','#90a648','#72894a','#96a856','#506931'].map(c=>new THREE.Color(c));
  function blade(base,dir,length){
    const phase=random()*6.28,colour=palette[Math.floor(random()*palette.length)].clone().multiplyScalar(.36+.72*random());
    const tilt=(random()-.5)*2.1;
    const edge=v(0,dir.z,-dir.y).normalize().applyAxisAngle(dir,tilt).multiplyScalar(length*(.19+random()*.10));
    const a=vertex(base,colour.clone().multiplyScalar(.56),0,phase);
    for(const t of [.33,.68]){
      const mid=base.clone().addScaledVector(dir,t*length);
      mid.y+=length*t*(1-t)*.48;
      const left=mid.clone().addScaledVector(edge,t<.5?-1:-.79),right=mid.clone().addScaledVector(edge,t<.5?.92:.73);
      mid.x+=length*.055;
      vertex(left,colour.clone().multiplyScalar(.85),t,phase);
      vertex(mid,colour.clone().multiplyScalar(1.38),t,phase);
      vertex(right,colour.clone().multiplyScalar(.66),t,phase);
    }
    vertex(base.clone().addScaledVector(dir,length),colour,1,phase);
    for(const i of [0,1,2,0,2,3,1,4,2,2,4,5,2,5,3,3,5,6,4,7,5,5,7,6])indices.push(a+i);
  }
  function sprig(base,axis,size){
    const points=[base],side=v(0,axis.z,-axis.y).normalize(),curve=random()-.5;
    for(let i=1;i<=6;i++){
      const t=i/6,point=base.clone().addScaledVector(axis,t*size).addScaledVector(side,t*t*curve*size*.61);
      points.push(point);
      const d=axis.clone().multiplyScalar(.46+t*.53).addScaledVector(side,(i%2?1:-1)*(.65+random()*.6));
      d.x+=random()-.5;d.y-=.40;
      blade(point,d.normalize(),size*(.32+random()*.26));
    }
    blade(points[6],axis,size*.37);
    stem(points,.00212);
  }
  const routes=layer?[
    [[0,.54,-1.62],[.06,1.16,-1.06],[.01,1.56,-.58],[.09,1.86,.42]],
    [[.06,1.16,-1.06],[.04,1.21,-.70],[.03,1.18,-.34],[.02,1.31,-.04]],
    [[.01,1.56,-.58],[-.04,1.91,-.61],[.06,2.1,-.28],[.09,2.18,.21]]
  ]:[
    [[0,.62,.65],[-.02,1.08,.24],[.03,1.33,-.03],[.01,1.53,-.63]],
    [[-.02,1.08,.24],[.02,1.05,.06],[.04,.98,-.21],[.07,1.02,-.52]],
    [[.03,1.33,-.03],[.06,1.56,-.08],[.02,1.81,-.43],[.06,1.91,-.90]]
  ];
  routes.forEach((route,index)=>{
    const curve=new THREE.CatmullRomCurve3(route.map(a=>v(...a)));
    const points=curve.getPoints(18);
    stem(points,index?.004:.010);
    for(let i=index?4:6;i<=18;i+=2){
      const axis=curve.getTangent(i/18),side=v(0,axis.z,-axis.y).normalize();
      axis.addScaledVector(side,(i%4?1:-1)*(i===18?.1:1.55)).normalize();
      axis.x+=(random()-.5)*.8;
      sprig(points[i],axis.normalize(),(.115+random()*.126)*(layer?1.32:1));
    }
  });
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setAttribute('flex',new THREE.Float32BufferAttribute(flex,2));
  g.setIndex(indices);g.computeBoundingSphere();g.boundingSphere.radius+=.13;
  return g;
}

export function createGarden(scene,backdrop,reduced){
  backdrop.geometry.dispose();backdrop.geometry=new THREE.PlaneGeometry(11,14.6667);backdrop.position.set(-4.8,3,.5);
  scene.background=new THREE.Color('#aebdca');
  const root=new THREE.Group();root.name='LayeredGarden';scene.add(root);
  let seed=19473;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const layers=[],light={value:1};
  let daylight=1;
  const projection=new THREE.Matrix4(),frustum=new THREE.Frustum();
  const aperture=new THREE.Box3(new THREE.Vector3(-.91,.80,-.22),new THREE.Vector3(-.79,1.83,.90));
  for(let layer=0;layer<2;layer++){
    const uniforms={time:{value:0},wind:{value:0},haze:{value:layer?.10:.009},light};
    const material=new THREE.ShaderMaterial({
      uniforms,side:THREE.DoubleSide,vertexColors:true,
      vertexShader:`
        uniform float time,wind,haze,light;
        attribute vec2 flex;
        varying vec3 tint;
        void main(){
          vec3 p=position;
          float shift=2.8*p.y-2.2*p.z;
          float load=smoothstep(.72,1.91,p.y);
          float gust=wind*(.74+.26*sin(time*2.35+shift));
          float flutter=flex.x*wind*sin(time*8.6+flex.y+shift);
          p.z+=load*gust*.072+.012*flutter;
          p.y+=gust*.021*sin(shift+time*1.82)+.009*flutter;
          p.x+=.035*load*gust;
          float dapple=.88+.16*sin(shift*5.+gust*2.)+.11*sin(p.z*54.+p.y*31.);
          tint=mix(color*(dapple+.28*flutter+.09*load),vec3(.26,.32,.19),haze)*light;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        }`,
      fragmentShader:`
        varying vec3 tint;
        void main(){
          gl_FragColor=vec4(tint,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const tree=new THREE.Mesh(crown(layer,random),material);
    // Leave room for the open sash and the nearest tips at maximum sway.
    tree.name='GardenCrown_'+layer;tree.position.set(layer?-2.15:-1.53,0,layer?.20:.75);
    tree.raycast=()=>{};root.add(tree);layers.push(tree);
  }
  const euler=new THREE.Euler(0,0,0,'YXZ');
  return {root,
    tick(time,camera){
      // The exterior cannot cast indoor shadows. Cull at the window, not at
      // the much larger bounding spheres of the trees behind the wall.
      frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      backdrop.visible=frustum.intersectsBox(aperture);
      root.visible=backdrop.visible&&daylight>.04;
      const cloud=reduced.matches?0:THREE.MathUtils.smoothstep(Math.sin(time*.23-1.6)+.52*Math.sin(time*.51),.52,1.47);
      light.value=daylight*(1-.20*cloud);
      backdrop.material.color.setScalar(daylight*(1-.105*cloud));
      euler.setFromQuaternion(camera.quaternion);
      for(let i=0;i<layers.length;i++){
        const layer=layers[i],u=layer.material.uniforms;
        u.time.value=reduced.matches?0:time-i*.46;
        u.wind.value=reduced.matches?0:breezeAt(u.time.value);
        layer.position.z=(i?.20:.75)+THREE.MathUtils.clamp(euler.y,-1.2,1.2)*(i?.015:.045);
        layer.position.y=THREE.MathUtils.clamp(euler.x+.46,-1,1)*(i?.009:.025);
      }
      return 1-.27*cloud;
    },
    setDay(day){daylight=.001+.999*day;scene.background.set('#aebdca').multiplyScalar(.002+.998*day);},
    info:()=>({depths:[backdrop.position.x,...layers.map(l=>l.position.x)],offsets:layers.map(l=>l.position.toArray()),wind:layers.map(l=>l.material.uniforms.wind.value)}),
  };
}
