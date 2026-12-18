import * as THREE from 'three';

export const movingLeaves=new Set(Array.from({length:26},(_,i)=>'IndoorLeaf_'+i));

// Small independent behaviours, with ray-tested landings and walks. No physics
// world, pointer telemetry or per-frame DOM reads are needed.
export function createDeskLife({scene,camera,canvas,plant,landingSurfaces=[],reduced,redraw,onBrush=()=>{},randomSource=Math.random}){
  const random=randomSource,ray=new THREE.Raycaster(),surfaceRay=new THREE.Raycaster(),pointer=new THREE.Vector2(),mouse=new THREE.Vector2(),leaves=[];
  const leafRotation=new THREE.Quaternion(),angles=new THREE.Euler(),bladeById=new Map();
  const canopy=plant?.getObjectByName('LivingPothos');
  plant?.traverse(n=>{
    if(!movingLeaves.has(n.name))return;
    const phase=leaves.length*2.39996;
    const leaf={node:n,rest:n.quaternion.clone(),bend:0,velocity:0,phase,
      stiffness:62+19*Math.sin(phase),lastTouch:-1,wind:0};
    leaves.push(leaf);bladeById.set(n.name,leaf);
  });
  // The pot stays fixed. Include the full rotation envelope of each flexible
  // leaf so a fast sweep can still hit a leaf bent beyond its resting bounds.
  const plantBounds=new THREE.Box3();
  if(plant){
    plant.updateWorldMatrix(true,true);
    plantBounds.setFromObject(plant);
    for(const {node} of leaves){
      const pivot=node.getWorldPosition(new THREE.Vector3());
      const sphere=new THREE.Box3().setFromObject(node).getBoundingSphere(new THREE.Sphere());
      const radius=sphere.radius+pivot.distanceTo(sphere.center);
      plantBounds.union(new THREE.Box3().setFromCenterAndSize(pivot,new THREE.Vector3().setScalar(2*radius)));
    }
  }
  const fly=new THREE.Group();fly.name='DeskFly';scene.add(fly);
  const body=new THREE.MeshStandardMaterial({color:'#252923',roughness:.48,metalness:.25}),eye=new THREE.MeshStandardMaterial({color:'#684332',roughness:.6});
  const abdomen=new THREE.Mesh(new THREE.CapsuleGeometry(.0016,.004,3,7),body);abdomen.rotation.x=Math.PI/2;fly.add(abdomen);
  const head=new THREE.Mesh(new THREE.SphereGeometry(.0017,8,6),eye);head.position.z=-.0038;fly.add(head);
  const wingMaterial=new THREE.MeshStandardMaterial({color:'#cbd8cc',roughness:.9,envMapIntensity:.08,transparent:true,opacity:.29,side:THREE.DoubleSide,depthWrite:false});
  const wingShape=new THREE.Shape();wingShape.moveTo(0,0);wingShape.bezierCurveTo(.005,.003,.012,.001,.008,-.002);wingShape.quadraticCurveTo(.003,-.004,0,0);
  const wings=[];let wingSpread=0;
  for(const side of [-1,1]){
    const pivot=new THREE.Group();pivot.name=side<0?'FlyWingLeft':'FlyWingRight';pivot.position.set(side*.0007,.0015,-.001);pivot.rotation.y=-side*1.25;
    const wing=new THREE.Mesh(new THREE.ShapeGeometry(wingShape,5),wingMaterial);wing.rotation.x=-Math.PI/2;wing.scale.set(side*.85,.85,1);pivot.add(wing);fly.add(pivot);wings.push({pivot,side});
  }
  // Two alternating tripods, with the front pair free to groom at rest.
  const feet=new THREE.BufferAttribute(new Float32Array(6*4*3),3).setUsage(THREE.DynamicDrawUsage);
  const legs=new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position',feet),new THREE.LineBasicMaterial({color:'#353a2d'}));
  legs.geometry.boundingSphere=new THREE.Sphere(new THREE.Vector3(),.011);
  fly.add(legs);
  let lastStride,lastGroom;
  function poseLegs(stride,groom){
    if(stride===lastStride&&groom===lastGroom)return;
    lastStride=stride;lastGroom=groom;
    let k=0;
    for(const side of [-1,1])for(let i=-1;i<=1;i++){
      const step=side*(i?1:-1)*stride,clean=i===-1?groom:0;
      const knee=.0031-clean*.0015;
      feet.setXYZ(k++,side*.0006,-.0006,i*.0015);
      feet.setXYZ(k++,side*knee,-.001+clean*.001,i*.003+step*.0005);
      feet.setXYZ(k++,side*knee,-.001+clean*.001,i*.003+step*.0005);
      feet.setXYZ(k++,side*(.004-.0036*clean),-.0039+.0015*Math.max(0,step)+.004*clean,i*.004+step*.001);
    }
    feet.needsUpdate=true;
  }
  poseLegs(0,0);
  const up=new THREE.Vector3(0,1,0),normalMatrix=new THREE.Matrix3();
  let surface={point:new THREE.Vector3(-.22,.750,.015),normal:up.clone()},time=0,previous=0,nextAction=1.4+random()*3.8,flight=null,walk=null,paused=false;
  let brushes=0,flights=0,walks=0,landings=0,pointerLandings=0,autoFlights=0,hasPointer=false,pointerAt=-100,landingFromPointer=false,lastDuration=0,lastCause='initial',lastLandingGap=null;
  const lift=s=>s.point.clone().addScaledVector(s.normal,.004);
  fly.position.copy(lift(surface));

  function visible(node){for(let n=node;n;n=n.parent)if(!n.visible)return false;return true;}
  const sweep=new THREE.Raycaster(),next=new THREE.Vector3(),delta=new THREE.Vector3(),hits=[];
  let intercepted=0;
  const solid=h=>h.object.isMesh&&visible(h.object)&&(h.object.name==='WindowGlass'||
    (Array.isArray(h.object.material)?h.object.material.some(m=>!m.transparent):!h.object.material.transparent));
  function firstSolid(caster){
    hits.length=0;
    return caster.intersectObjects(landingSurfaces,true,hits).find(solid);
  }
  function hitSurface(hit){
    if(!hit?.face)return null;
    const normal=hit.face.normal.clone().applyMatrix3(normalMatrix.getNormalMatrix(hit.object.matrixWorld)).normalize(),p=hit.point;
    if(hit.object.name==='WindowGlass'&&normal.x<0)normal.negate();
    if(p.x<-.84||p.x>1.17||p.y<.74||p.y>1.49||p.z<-.65||p.z>.285||normal.y<-.25)return null;
    return {point:p.clone(),normal};
  }
  const back=new THREE.Vector3(),right=new THREE.Vector3(),basis=new THREE.Matrix4(),heading=new THREE.Vector3(),ahead=new THREE.Vector3();
  const attitude=new THREE.Quaternion(),bank=new THREE.Quaternion(),rollAxis=new THREE.Vector3(0,0,1);
  function orient(normal,direction,blend=1,roll=0){
    back.copy(direction).projectOnPlane(normal);
    if(back.lengthSq()<1e-8)back.set(0,Math.abs(normal.y)<.9?1:0,-1).projectOnPlane(normal);
    back.normalize().negate();right.crossVectors(normal,back).normalize();
    attitude.setFromRotationMatrix(basis.makeBasis(right,normal,back));
    if(roll)attitude.multiply(bank.setFromAxisAngle(rollAxis,roll));
    fly.quaternion.slerp(attitude,blend);
  }
  let grooming=-10,scurry=0,localFlights=0;
  function scheduleRest(){
    nextAction=time+(random()<.08?8+random()*7:1.3+random()*4.8);
    grooming=random()<.42?time+.28+random()*.48:-10;
  }
  function landingNearPointer(){
    if(!hasPointer||time-pointerAt>30)return null;
    const rect=canvas.getBoundingClientRect();
    for(let i=0;i<18;i++){
      const angle=random()*Math.PI*2,radius=156+random()*96;
      const ndc=new THREE.Vector2(mouse.x+Math.cos(angle)*radius/rect.width*2,mouse.y+Math.sin(angle)*radius/rect.height*2);
      if(Math.abs(ndc.x)>.94||Math.abs(ndc.y)>.88)continue;
      ray.setFromCamera(ndc,camera);const target=hitSurface(firstSolid(ray));
      if(target){lastLandingGap=radius;return target;}
    }
    return null;
  }
  function randomLanding(){
    for(let i=0;i<15;i++){
      if(random()<.26){
        surfaceRay.set(new THREE.Vector3(-.70+random()*1.78,.84+random()*.58,.38),new THREE.Vector3(0,0,-1));
      }else surfaceRay.set(new THREE.Vector3(-.74+random()*1.82,1.72,-.55+random()*.78),new THREE.Vector3(0,-1,0));
      surfaceRay.far=2;const target=hitSurface(firstSolid(surfaceRay));if(target)return target;
    }
    return surface;
  }
  function finishFlight(){
    const finished=flight;surface=finished.target;fly.position.copy(lift(surface));orient(surface.normal,finished.approach);flight=null;
    landings++;if(finished.biased)pointerLandings++;scheduleRest();
  }
  // Sweep the actual segment that will be displayed. A fast fly can cover
  // several centimetres in one frame, much more than a sheet or a lid.
  // Three rejects meshes outside the finite ray before testing triangles.
  function advance(path,travel){
    path.getPointAt(travel,next);
    delta.subVectors(next,fly.position);
    const step=delta.length();
    if(step<1e-8)return true;
    delta.multiplyScalar(1/step);
    sweep.set(fly.position,delta);sweep.far=step+.0035;
    const hit=firstSolid(sweep);
    if(!hit){fly.position.copy(next);return true;}
    const normal=hit.face.normal.clone().applyMatrix3(normalMatrix.getNormalMatrix(hit.object.matrixWorld)).normalize();
    if(normal.dot(delta)>0)normal.negate();
    surface={point:hit.point.clone(),normal};
    fly.position.copy(lift(surface));orient(normal,delta);
    if(flight){
      landings++;landingFromPointer=false;lastLandingGap=null;
      flight=null;
    }
    walk=null;intercepted++;scheduleRest();
    return false;
  }
  function takeFlight(cause='explore'){
    if(paused||reduced.matches||flight)return;
    // Most flights explore independently. The cursor is only an occasional bias.
    lastLandingGap=null;const preferred=random()<.35?landingNearPointer():null,target=preferred||randomLanding();
    landingFromPointer=Boolean(preferred);lastCause=cause;if(cause==='explore')autoFlights++;walk=null;
    const from=fly.position.clone(),to=lift(target),distance=from.distanceTo(to),roam=random()<.28;
    const low=!roam&&surface.normal.y>.95&&target.normal.y>.95&&distance<.74&&
      Math.max(from.y,to.y)<.77&&Math.min(from.z,to.z)>-.29&&random()<.72;
    if(low)localFlights++;
    const points=[from,from.clone().addScaledVector(surface.normal,low?.044:.08+random()*.10)];
    const bends=roam?3:1+Math.floor(random()*2);
    for(let i=0;i<bends;i++){
      const u=(i+1)/(bends+1),p=from.clone().lerp(to,u);
      p.x+=(random()-.5)*(roam?.75:.32);p.z+=(random()-.5)*(roam?.5:.22);
      p.y=low?Math.max(from.y,to.y)+.11+random()*.10:Math.max(p.y,1.16+random()*.25);
      p.x=THREE.MathUtils.clamp(p.x,-.74,1.10);p.z=THREE.MathUtils.clamp(p.z,low?-.23:-.51,.33);points.push(p);
    }
    const approach=to.clone().sub(points.at(-1)).projectOnPlane(target.normal).normalize();
    points.push(to.clone().addScaledVector(target.normal,low?.046:.08+random()*.07).addScaledVector(approach,-.032),to);
    const path=new THREE.CatmullRomCurve3(points,false,'centripetal');
    path.arcLengthDivisions=60;
    lastDuration=THREE.MathUtils.clamp(path.getLength()/(2.4+random()*1.8),.38,1.3);
    flight={path,start:time,duration:lastDuration,target,approach,biased:Boolean(preferred),startle:cause==='startle',check:roam?.32+random()*.29:0};flights++;redraw();
  }
  function startWalk(){
    for(let attempt=0;attempt<7;attempt++){
      const normal=surface.normal,reference=Math.abs(normal.y)<.9?up:new THREE.Vector3(0,0,-1),a=new THREE.Vector3().crossVectors(normal,reference).normalize(),b=new THREE.Vector3().crossVectors(normal,a),angle=random()*Math.PI*2;
      const forward=a.multiplyScalar(Math.cos(angle)).addScaledVector(b,Math.sin(angle)),side=new THREE.Vector3().crossVectors(normal,forward),distance=.014+random()*.055,curve=(random()-.5)*.65,points=[fly.position.clone()];let target;
      for(let i=1;i<=8;i++){
        const u=i/8,p=surface.point.clone().addScaledVector(forward,u*distance).addScaledVector(side,Math.sin(u*Math.PI)*distance*curve);
        surfaceRay.set(p.addScaledVector(normal,.02),normal.clone().negate());surfaceRay.far=.045;target=hitSurface(firstSolid(surfaceRay));
        if(!target||target.normal.dot(normal)<.96||Math.abs(target.point.clone().sub(surface.point).dot(normal))>.003){target=null;break;}points.push(lift(target));
      }
      if(!target)continue;
      const path=new THREE.CatmullRomCurve3(points,false,'centripetal');
      path.arcLengthDivisions=40;
      walk={path,normal:normal.clone(),start:time,duration:THREE.MathUtils.clamp(distance/(.019+random()*.025),.8,3.8),target,bursts:2+Math.floor(random()*4)};
      walks++;redraw();return true;
    }
    return false;
  }
  function brush(id,dx,dy){
    // Sound follows leaf entries, independently of the spring's impulse limit.
    onBrush();brushes++;redraw();
    const leaf=bladeById.get(id);
    if(reduced.matches||!leaf||time-leaf.lastTouch<.12)return;
    const direction=Math.sign((Math.abs(dx)>Math.abs(dy)?dx:dy)||1);
    leaf.velocity+=direction*(.80+.42*random()+Math.min(.62,Math.hypot(dx,dy)*.016));
    leaf.lastTouch=time;
  }
  function sway(seconds,dt,wind,opening){
    let minCos=1;
    for(const leaf of leaves){
      const {phase,stiffness}=leaf;
      leaf.velocity-=dt*(stiffness*leaf.bend+8.8*leaf.velocity);
      leaf.bend=THREE.MathUtils.clamp(leaf.bend+leaf.velocity*dt,-.28,.28);
      // Slow drafts through the closed sash, stronger gusts when it opens.
      // A filtered response lets individual blades lag and then settle.
      const pressure=wind*(.030+.159*opening)*(.80+.27*Math.sin(phase+seconds*3.1));
      leaf.wind=THREE.MathUtils.damp(leaf.wind,pressure,3.8+1.6*Math.cos(phase),dt);
      const nod=leaf.wind+.006*Math.sin(seconds*.79+phase);
      angles.set(nod+leaf.bend*.57,nod*.48*Math.sin(phase)+leaf.bend*.17,
        leaf.bend+nod*(.35+.68*Math.cos(phase)));
      leaf.node.quaternion.copy(leaf.rest).multiply(leafRotation.setFromEuler(angles));
      minCos=Math.min(minCos,Math.abs(leafRotation.w));
    }
    // Chord length bounds each tip's displacement at its current angle.
    // Camera and light frusta can then cull independently, even during gusts.
    if(canopy)canopy.boundingSphere.radius=canopy.geometry.boundingSphere.radius+
      2*canopy.userData.maxReach*Math.sqrt(1-minCos*minCos);
  }
  let lastPointer=null,hoveredLeaf=null;
  function leafAt(hit){
    if(!hit||![].concat(hit.object.material||[]).some(m=>/^IndoorFoliage_|^IndoorLeafVeins/.test(m.name)))return null;
    return hit.object.userData.leafId||hit.object.userData.leafRanges?.find(range=>hit.faceIndex<range.end)?.id||null;
  }
  function pointerMove(event){
    if(paused||event.target.closest('.view-tools,.material-info,.inspection-close,.desk-list')||!canvas.isConnected){hoveredLeaf=null;lastPointer=null;return;}
    const rect=canvas.getBoundingClientRect(),x=event.clientX-rect.left,y=event.clientY-rect.top;
    pointer.set(x/rect.width*2-1,1-y/rect.height*2);mouse.copy(pointer);hasPointer=true;pointerAt=time;
    if(plant){
      // Short ray samples retain contacts in a quick sweep. Remaining within the
      // same leaf (including its veins) is one touch, rather than an audio loop.
      const from=lastPointer||{x,y},dx=x-from.x,dy=y-from.y,steps=Math.min(16,Math.max(1,Math.ceil(Math.hypot(dx,dy)/7)));
      for(let i=1;i<=steps;i++){
        pointer.set((from.x+dx*i/steps)/rect.width*2-1,1-(from.y+dy*i/steps)/rect.height*2);ray.setFromCamera(pointer,camera);
        if(!ray.ray.intersectsBox(plantBounds)){hoveredLeaf=null;continue;}
        const hit=ray.intersectObject(plant,true)[0],id=leafAt(hit);
        if(id&&id!==hoveredLeaf)brush(id,dx,dy);hoveredLeaf=id;
      }
    }
    const screen=fly.position.clone().project(camera);if(screen.z>-1&&screen.z<1&&Math.hypot((screen.x+1)*rect.width/2-x,(1-screen.y)*rect.height/2-y)<48)takeFlight('startle');lastPointer={x,y};
  }
  canvas.parentElement.addEventListener('pointermove',pointerMove);
  canvas.parentElement.addEventListener('pointerleave',()=>{hasPointer=false;hoveredLeaf=null;lastPointer=null;});
  return {fly,
    tick(seconds,wind=0,opening=0){
      time=seconds;const dt=Math.min(.05,Math.max(0,seconds-previous));previous=seconds;
      if(!paused&&!reduced.matches){
        sway(seconds,dt,wind,opening);
        if(flight){
          const u=THREE.MathUtils.clamp((seconds-flight.start)/flight.duration,0,1);
          // A startled fly springs away immediately. Longer exploratory flights
          // briefly check their speed before a final dart and a soft landing.
          let s=u;
          if(flight.check){
            const x=(u-flight.check)/.125;
            s-=.116*x*Math.exp(-x*x);
          }
          const travel=flight.startle?1-(1-s)**2:s*s*(3-2*s);
          if(advance(flight.path,travel)){
            flight.path.getTangentAt(travel,heading);
            flight.path.getTangentAt(Math.min(1,travel+.045),ahead);
            const roll=THREE.MathUtils.clamp(heading.x*ahead.z-heading.z*ahead.x,-.52,.52);
            orient(up,heading,1-Math.exp(-27*dt),roll);
            if(travel>.91)orient(flight.target.normal,flight.approach,THREE.MathUtils.smoothstep(travel,.91,1));
            if(u===1)finishFlight();
          }
        }else if(walk){
          const u=THREE.MathUtils.clamp((seconds-walk.start)/walk.duration,0,1),cycles=walk.bursts*2*Math.PI;
          const travel=u-.91*Math.sin(u*cycles)/cycles;
          if(advance(walk.path,travel)){
            orient(walk.normal,walk.path.getTangentAt(travel,heading),1-Math.exp(-31*dt));
            scurry=travel*cycles*4;
            if(u===1){surface=walk.target;walk=null;scheduleRest();}
          }
        }else if(seconds>nextAction){if(random()<.58){if(!startWalk())takeFlight();}else takeFlight();}
      }
      const animated=!paused&&!reduced.matches;
      const target=animated&&flight?1:0;wingSpread=THREE.MathUtils.damp(wingSpread,target,38,dt);if(Math.abs(wingSpread-target)<.001)wingSpread=target;
      for(const {pivot,side}of wings){pivot.rotation.y=-side*(1.25*(1-wingSpread)+.08*wingSpread);pivot.rotation.z=side*wingSpread*(.32+Math.sin(seconds*122)*.65);}
      const t=seconds-grooming,clean=animated&&!flight&&!walk&&t>0&&t<.68?Math.sin(t*Math.PI/.68)*(.78+.22*Math.sin(t*46)):0;
      poseLegs(animated&&walk?Math.sin(scurry):0,clean);
      head.rotation.y=clean*.18*Math.sin(t*32);
    },
    pause(value){
      if(value&&flight)finishFlight();if(value&&walk){surface=walk.target;fly.position.copy(lift(surface));walk=null;}
      paused=value;fly.visible=!value;hasPointer=false;hoveredLeaf=null;lastPointer=null;if(!value)scheduleRest();
    },
    moving:()=>!paused&&!reduced.matches&&(Boolean(flight||walk)||wingSpread>.003||leaves.some(l=>Math.abs(l.bend)>.003||Math.abs(l.velocity)>.02)),
    info:()=>({fly:flight?'flying':walk?'walking':'resting',wingSpread,intercepted,flights,localFlights,walks,landings,pointerLandings,autoFlights,brushes,position:fly.position.toArray(),surfaceNormal:surface.normal.toArray(),bend:Math.max(0,...leaves.map(l=>Math.abs(l.bend))),landingFromPointer,lastDuration,lastCause,lastLandingGap}),
  };
}
