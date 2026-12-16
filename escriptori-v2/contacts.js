import * as THREE from 'three';

// Local occlusion at two scales: a tight seam at the support and a wider
// penumbra. Project the same footprint onto the worktop and the raised bookend.
// One transparent batch, no depth pass, extra shadow map or per-frame texture.
export function createContacts(scene,models,content){
  const books=[...models.values()].filter(m=>m.project.kind==='binder');
  const sides=books.map(m=>m.group.getObjectByName('Spine_'+m.project.id).material.userData.neighbours);
  function shadeNeighbours(){
    // Both rows are small. Test distances only when a project has moved.
    for(let i=0;i<books.length;i++){
      const shade=sides[i].set(0,0),a=books[i].group.position;
      for(let j=0;j<books.length;j++){
        if(i===j)continue;
        const b=books[j].group.position,dx=b.x-a.x;
        const proximity=1-THREE.MathUtils.smoothstep(Math.abs(dx),.096,.15);
        const overlap=1-THREE.MathUtils.smoothstep(Math.abs(a.z-b.z),.012,.29);
        const weight=proximity*overlap*(1-THREE.MathUtils.smoothstep(Math.abs(a.y-b.y),.035,.18));
        if(dx<0)shade.x=Math.max(shade.x,weight);
        else shade.y=Math.max(shade.y,weight);
      }
    }
  }
  const capacity=models.size+books.length*2+5;
  const geometry=new THREE.PlaneGeometry(1,1);
  const shape=new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4);
  const shade=new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4);
  geometry.setAttribute('footprint',shape);
  geometry.setAttribute('occlusion',shade);
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    vertexShader:`
      attribute vec4 footprint, occlusion;
      varying vec4 vRect, vShade;
      varying vec2 vTable;
      void main(){
        vec4 p=instanceMatrix*vec4(position,1.);
        vRect=vec4(position.xy*footprint.xy,footprint.zw);
        vShade=occlusion;
        vTable=p.xz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      varying vec4 vRect, vShade;
      varying vec2 vTable;
      void main(){
        // Clip the shadows at the worktop and the edge of the metal foot.
        if(vTable.y>.294 || vTable.x>1.149) discard;
        if(vShade.w>0.5 && (abs(vTable.x-.11)>.20 || abs(vTable.y+.47)>.115)) discard;
        vec2 delta=max(abs(vRect.xy)-vRect.zw,0.);
        float distanceToEdge=vShade.w<-.5?max(0.,length(vRect.xy)-vRect.z):length(delta);
        float gap=max(0.,vShade.y+clamp(vRect.x,-vRect.z,vRect.z)*vShade.z);
        float d=distanceToEdge+gap;
        float tight=1.-smoothstep(0.,.013,d);
        float broad=1.-smoothstep(0.,.066,d);
        float alpha=vShade.x*(.52*tight+.48*broad*broad);
        gl_FragColor=vec4(0.,0.,0.,alpha);
      }`,
  });
  const batch=new THREE.InstancedMesh(geometry,material,capacity);
  batch.name='SupportOcclusion';batch.frustumCulled=false;batch.raycast=()=>{};
  batch.renderOrder=-1;scene.add(batch);
  const transform=new THREE.Object3D(),point=new THREE.Vector3(),bounds=new THREE.Box3();
  const centre=new THREE.Vector3(),size=new THREE.Vector3();
  let count=0;
  function add(x,y,z,w,h,power,gap=0,slope=0,angle=0,receiver='table'){
    if(power<=.001||gap-Math.abs(slope)*w*.5>.066)return;
    const width=w+.132,height=h+.132;
    transform.position.set(x,y,z);
    transform.rotation.set(receiver==='wall'?0:-Math.PI/2,0,angle,'YXZ');
    transform.scale.set(width,height,1);
    transform.updateMatrix();
    batch.setMatrixAt(count,transform.matrix);
    shape.setXYZW(count,width,height,w*.5,h*.5);
    shade.setXYZW(count,power,gap,slope,receiver==='bookend'?1:receiver==='round'?-1:0);
    count++;
  }
  // These props stay on the desk. Use the actual assembled object transforms.
  add(.11,.7503,-.47,.40,.23,.55);
  for(const [name,y,diameter] of [['Pothos',.8354,.086],['PencilCup',.7504,.074]]){
    const node=content.getObjectByName(name);
    node.getWorldPosition(point);
    add(point.x,y,point.z,diameter,diameter,.62,0,0,0,'round');
  }
  const stapler=content.getObjectByName('DeskStapler');
  if(stapler){
    stapler.getWorldPosition(point);
    const e=stapler.matrixWorld.elements;
    add(point.x,.7503,point.z,.052,.129,.67,0,0,Math.atan2(e[8],e[10]));
  }
  const pencil=content.getObjectByName('LoosePencil');
  if(pencil){
    const start=pencil.localToWorld(new THREE.Vector3()),end=pencil.localToWorld(new THREE.Vector3(0,1.02,0));
    point.lerpVectors(start,end,.5);
    add(point.x,.7503,point.z,start.distanceTo(end),.005,.59,.001,0,Math.atan2(start.z-end.z,end.x-start.x));
  }
  const fixed=count;
  function update(){
    count=fixed;
    shadeNeighbours();
    for(const m of models.values()){
      const matrix=m.group.matrixWorld,e=matrix.elements;
      if(m.project.kind==='binder'){
        // Transform the bottom of the boards, not the box enclosing the lean.
        // The sign of the lean determines which end of the spine carries weight.
        const upright=THREE.MathUtils.smoothstep(e[5]/.19,.84,.97);
        point.set(0,-1.04,.031).applyMatrix4(matrix);
        const width=.468*Math.abs(e[0]),slope=e[1]/Math.max(.001,Math.abs(e[0]));
        add(point.x,.75035,point.z,width,.30,.83*upright,point.y-.75,slope);
        if(point.x>-.2&&point.x<.42)
          add(point.x,.75635,point.z,width,.30,.76*upright,point.y-.756,slope,0,'bookend');
        // Reflected light also falls away in the gap behind a standing book.
        point.set(0,0,-.75).applyMatrix4(matrix);
        const nearWall=1-THREE.MathUtils.smoothstep(point.z+.645,.015,.115);
        add(point.x,point.y,-.6445,.098,.39,.58*upright*nearWall,.012,0,Math.atan2(e[1],e[0]),'wall');
        if(upright>0)continue;
      }
      if(m.project.kind==='box'){
        point.set(0,-.37,0).applyMatrix4(matrix);
        add(point.x,.75035,point.z,.3325,.245,.79,point.y-.75);
      }else{
        bounds.copy(m.bounds).applyMatrix4(matrix);
        bounds.getCenter(centre);bounds.getSize(size);
        add(centre.x,.75035,centre.z,size.x,size.z,.56,bounds.min.y-.75);
      }
    }
    batch.count=count;
    batch.instanceMatrix.needsUpdate=shape.needsUpdate=shade.needsUpdate=true;
  }
  return {update};
}
