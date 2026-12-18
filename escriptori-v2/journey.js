import * as THREE from 'three';

const {lerp,smoothstep:ease}=THREE.MathUtils;
const v=(x,y,z)=>new THREE.Vector3(x,y,z);

// One reversible path per type. Clear a slot before rotating, and keep the
// folders closed until their hinges have passed the standing relief lid.
export function planJourney(m,target,boxTop){
  const binder=m.project.kind==='binder',folder=m.project.kind==='folder';
  const end=target.position,carry=boxTop+.075;
  return u=>{
    const from=m.home,p=m.group.position;
    let open,turn;
    if(binder){
      const slide=ease(u,0,.53),cross=ease(u,.41,.92),lower=ease(u,.62,1);
      const rise=.156*ease(u,0,.43);
      const clearance=from.x>0?.116*Math.sin(Math.PI*ease(u,.405,.95)):0;
      p.set(lerp(from.x,end.x,cross)-clearance,
        lerp(from.y+rise,end.y,lower),
        lerp(from.z,0,slide)+end.z*ease(u,.53,1));
      turn=ease(u,.48,.86);
      open=ease(u,.70,1);
    }else if(folder){
      const up=ease(u,0,.32),across=ease(u,.23,.81),down=ease(u,.75,1);
      p.set(lerp(from.x,end.x,across),lerp(lerp(from.y,carry,up),end.y,down),
        lerp(from.z,end.z,ease(u,.18,.72)));
      turn=ease(u,.25,.81);
      open=ease(u,.68,1);
    }else{
      const across=ease(u,.06,.94);
      p.lerpVectors(from,end,across);
      p.y+=Math.sin(Math.PI*u)**2*.108;
      turn=across;open=ease(u,.30,.96);
    }
    m.group.quaternion.slerpQuaternions(m.rotation,target.rotation,turn);
    m.lid.rotation[m.axis]=lerp(m.homeLid,m.angle,open);
    m.setLoad?.(1-open);
    if(m.terrains)for(const [i,node]of m.terrains)node.visible=!m.idle.visible&&i===m.index;
  };
}

// Follow the material with room for its rising cover. Pitch and yaw are
// independent near the overhead pose so that looking down never rolls the view.
export function followMaterial(camera,m,seat,reading){
  const aim=v(0,0,0),angle=new THREE.Euler(0,0,0,'YXZ'),rotation=new THREE.Quaternion();
  const box=m.project.kind==='box',folder=m.project.kind==='folder';
  const arc=folder?.43:box?.21:.12;
  return t=>{
    const progress=ease(t,0,1),arch=Math.sin(progress*Math.PI);
    camera.position.lerpVectors(seat.position,reading.position,progress);
    camera.position.x+=arch*arc*Math.sign(m.home.x);
    camera.position.z+=arch*.31;
    camera.position.y+=arch*(folder?.35:.19);
    aim.copy(m.group.position);
    if(box)aim.y+=.08;
    aim.lerp(reading.focus,ease(t,.77,.99));
    if(folder)aim.y+=.125*Math.sin(Math.PI*ease(t,.68,1));
    aim.sub(camera.position);
    const yaw=Math.atan2(-aim.x,Math.max(.001,-aim.z))*(1-ease(t,.66,.95));
    angle.set(Math.atan2(aim.y,Math.hypot(aim.x,aim.z)),yaw,0);
    rotation.setFromEuler(angle);
    camera.quaternion.slerpQuaternions(seat.rotation,rotation,ease(t,0,.35));
    camera.fov=lerp(seat.fov,50,progress)+arch*7;
    camera.updateProjectionMatrix();
  };
}
