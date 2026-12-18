import * as THREE from 'three';

// Pivot about the reading point, not the seat. The original overhead pose is
// the neutral angle, so the view cannot flip at the pole or turn upside down.
export function createReadingView(canvas,camera,redraw,material,onClose){
  const axis=new THREE.Euler(),offset=new THREE.Vector3(),base=new THREE.Quaternion();
  const ray=new THREE.Raycaster(),ndc=new THREE.Vector2();
  const rotation=new THREE.Quaternion();
  let pointer,focus,distance,tilt=0,turn=0;
  function orbit(weight){
    rotation.setFromEuler(axis.set(tilt*weight,turn*weight,0,'YXZ'));
    // Apply just the extra arc around the page. The underlying return path
    // keeps moving even on the first frame after a click outside.
    offset.set(0,0,distance).applyQuaternion(rotation);
    offset.z-=distance;
    camera.position.add(offset.applyQuaternion(base));
    camera.quaternion.multiply(rotation);
  }
  function setView(){
    camera.quaternion.copy(base);
    camera.position.set(0,0,distance).applyQuaternion(base).add(focus);
    orbit(1);
    camera.updateMatrixWorld();redraw();
  }
  function overMaterial(e,m){
    const r=canvas.getBoundingClientRect();
    ndc.set((e.clientX-r.left)*2/r.width-1,1-(e.clientY-r.top)*2/r.height);
    ray.setFromCamera(ndc,camera);
    return ray.intersectObject(m.group,true).some(hit=>{
      for(let node=hit.object;node;node=node.parent)if(!node.visible)return false;
      return true;
    });
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!material()||e.button!==0)return;
    if(pointer){pointer.drag=true;return;}
    pointer={id:e.pointerId,x:e.clientX,y:e.clientY,tilt,turn,drag:false};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    if(pointer?.id!==e.pointerId||!material())return;
    const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
    if(!pointer.drag&&Math.hypot(dx,dy)<6)return;
    pointer.drag=true;
    const rate=2/Math.max(360,canvas.clientHeight);
    tilt=THREE.MathUtils.clamp(pointer.tilt+dy*rate,-.34,.62);
    turn=THREE.MathUtils.clamp(pointer.turn-dx*rate,-.76,.76);
    setView();
  });
  canvas.addEventListener('pointerup',e=>{
    if(pointer?.id!==e.pointerId)return;
    const p=pointer,m=material();pointer=null;
    if(m&&!p.drag&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<6&&!overMaterial(e,m))onClose();
  });
  for(const name of ['pointercancel','lostpointercapture'])canvas.addEventListener(name,e=>{
    if(pointer?.id===e.pointerId)pointer=null;
  });
  canvas.addEventListener('keydown',e=>{
    if(!material())return;
    if(e.key==='Home'){turn=tilt=0;}
    else if(e.key==='ArrowUp'||e.key==='ArrowDown')tilt=THREE.MathUtils.clamp(tilt+(e.key==='ArrowUp'?-.1:.1),-.34,.62);
    else return;
    e.preventDefault();setView();
  });
  return {
    begin(reading){
      focus=reading.focus;distance=reading.position.distanceTo(focus);
      base.copy(camera.quaternion);tilt=turn=0;pointer=null;
    },
    end(){pointer=null;},
    blendBack(weight){if(weight>0&&(turn||tilt))orbit(weight);},
  };
}
