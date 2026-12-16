import * as THREE from 'three';
import { mergeGeometries } from '../assets/vendor/three/addons/utils/BufferGeometryUtils.js';

// Use the blade UVs for the midrib and secondary veins. Thin tubes shimmered
// at this distance and accounted for 19,968 triangles on their own.
function leafSkin(){
  const c=document.createElement('canvas');c.width=128;c.height=256;
  const g=c.getContext('2d'),wash=g.createLinearGradient(0,0,128,0);
  for(const [x,color] of [[0,'#e1da96'],[.09,'#c7ceac'],[.45,'#e9ebcc'],[.515,'#fffada'],[.55,'#cbd7ad'],[.88,'#dbe2c4'],[1,'#eee5ab']])wash.addColorStop(x,color);
  g.fillStyle=wash;g.fillRect(0,0,128,256);
  for(const sign of [-1,1])for(let i=0;i<7;i++){
    const y=25+28*i+(sign===1?4:0);
    g.strokeStyle='#56602830';g.lineWidth=3;
    g.beginPath();g.moveTo(64,y);g.quadraticCurveTo(64+sign*41,y+8,64+sign*61,y+37);g.stroke();
    g.strokeStyle='#fff9ab99';g.lineWidth=1.5;g.stroke();
  }
  g.fillStyle='#fffdbaab';g.beginPath();g.moveTo(62,0);g.lineTo(66,0);g.lineTo(64,252);g.fill();
  const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;
  return map;
}

// Connect petioles to the actual pivots rather than the approximate ends of
// the high-resolution curves in the source model. All stems share a draw.
function stems(plant,blades,material){
  const upright=[],trailing=[],parts=[],v=(...p)=>new THREE.Vector3(...p);
  for(const blade of blades){
    const tip=blade.parent.position;
    (tip.y<1.02&&tip.x<-.2&&tip.z>.12?trailing:upright).push(tip);
  }
  upright.sort((a,b)=>a.y-b.y);trailing.sort((a,b)=>b.x-a.x);
  function shoot(tips,control,radius){
    if(!tips.length)return;
    const main=new THREE.CatmullRomCurve3([...control,tips.at(-1)]);
    const points=main.getPoints(16);
    parts.push(new THREE.TubeGeometry(main,16,radius,5,false));
    for(const tip of tips.slice(0,-1)){
      const base=points.reduce((best,p)=>p.distanceToSquared(tip)<best.distanceToSquared(tip)?p:best);
      const middle=base.clone().lerp(tip,.5);middle.y+=.036;
      const stalk=new THREE.QuadraticBezierCurve3(base,middle,tip);
      parts.push(new THREE.TubeGeometry(stalk,5,.007,4,false));
    }
  }
  shoot(upright,[v(0,.57,0),v(-.026,.96,.036),v(-.095,1.35,.04)],.014);
  shoot(trailing,[v(-.04,.57,.04),v(-.28,.97,.16),v(-.57,.85,.35)],.012);
  const mesh=new THREE.Mesh(mergeGeometries(parts,false),material);
  for(const g of parts)g.dispose();
  mesh.name='PothosStems';mesh.castShadow=mesh.receiveShadow=true;plant.add(mesh);
}

export function batchPlant(plant){
  if(!plant)return;
  plant.updateWorldMatrix(true,true);
  const inverse=plant.matrixWorld.clone().invert(),batches=new Map(),blades=[],veins=[],shoots=[];
  plant.traverse(n=>{
    if(!n.isMesh)return;
    const name=n.material.name;
    if(name==='Stems'){shoots.push(n);return;}
    if(name==='IndoorLeafVeins'){veins.push(n);return;}
    if(name.startsWith('IndoorFoliage_')){blades.push(n);return;}
    const key=n.material.uuid+'|'+Object.keys(n.geometry.attributes).sort().join(',');
    if(!batches.has(key))batches.set(key,[]);
    batches.get(key).push(n);
  });
  for(const nodes of batches.values())if(nodes.length>1){
    const geometries=nodes.map(n=>(n.geometry.index?n.geometry.toNonIndexed():n.geometry.clone()).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse,n.matrixWorld)));
    const geometry=mergeGeometries(geometries,false);
    if(geometry){
      const mesh=new THREE.Mesh(geometry,nodes[0].material);
      mesh.name='StaticPlant';mesh.castShadow=mesh.receiveShadow=true;plant.add(mesh);
      for(const n of nodes){n.removeFromParent();n.geometry.dispose();}
    }
    for(const g of geometries)g.dispose();
  }
  if(!blades.length)return;
  if(shoots.length)stems(plant,blades,shoots[0].material);
  for(const n of [...veins,...shoots]){n.removeFromParent();n.geometry.dispose();}
  // Each blade has one rigid joint. Retain the local meshes only as picking
  // proxies: their bounding spheres reject most pointer samples immediately.
  const joints=[],parts=[];
  let maxReach=0;
  for(const [i,blade] of blades.entries()){
    const pivot=blade.parent;
    joints.push(pivot);blade.userData.leafId=pivot.name;
    blade.layers.disableAll();blade.castShadow=false;
    blade.geometry.computeBoundingSphere();
    const local=blade.geometry.boundingSphere.clone().applyMatrix4(blade.matrix);
    maxReach=Math.max(maxReach,local.center.length()+local.radius);
    const g=blade.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse,blade.matrixWorld));
    const count=g.attributes.position.count,indices=new Uint16Array(count*4),weights=new Float32Array(count*4);
    for(let j=0;j<count;j++){indices[j*4]=i;weights[j*4]=1;}
    g.setAttribute('skinIndex',new THREE.BufferAttribute(indices,4));
    g.setAttribute('skinWeight',new THREE.BufferAttribute(weights,4));
    parts.push(g);
  }
  const geometry=mergeGeometries(parts,false);
  for(const g of parts)g.dispose();
  const material=new THREE.MeshStandardMaterial({name:'IndoorFoliage_Pothos',map:leafSkin(),vertexColors:true,
    side:THREE.DoubleSide,roughness:.71,envMapIntensity:.68});
  // A soft translucent edge on the side facing away from the window. It
  // borrows the existing illumination, so it goes dark with the room.
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      float rim=1.-abs(dot(normal,normalize(vViewPosition)));
      reflectedLight.indirectDiffuse*=vec3(1.40,1.56,1.09)+vec3(.88,.77,.24)*rim*rim;`);
  };
  const canopy=new THREE.SkinnedMesh(geometry,material);
  canopy.name='LivingPothos';canopy.castShadow=canopy.receiveShadow=true;
  plant.add(canopy);canopy.bind(new THREE.Skeleton(joints));
  geometry.computeBoundingSphere();canopy.boundingSphere=geometry.boundingSphere.clone();
  canopy.userData.maxReach=maxReach;
  canopy.raycast=(ray,hits)=>{for(const blade of blades)blade.raycast(ray,hits);};
}
