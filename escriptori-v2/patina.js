import * as THREE from 'three';

// Keep the same two wear samples for every finish. These masks use local
// board coordinates in Blender units, so a crease follows the binding.
const bindingFinish=`
  float spine=1.-abs(board.z);
  float margin=mix(.775-board.x,.225-abs(board.x),spine);
  float endMargin=1.04-abs(board.y);
  float hem=min(margin,endMargin);
  float seam=1.-smoothstep(.002,.012,abs(margin-.026));
  float rim=length(board.xy-vec2(0.,-.80));
  float thumb=spine*(1.-smoothstep(.082,.15,rim));
  float fibre=smoothstep(.33,.73,wear.g*.6+pores.r*.4);
  float fray=(1.-smoothstep(.001,.024,hem))*(.22+.78*fibre);
  float cornerWear=(1.-smoothstep(.016,.11,margin+endMargin))*fibre;
  float edgeFade=clamp(.24*fray+.46*cornerWear+.085*thumb*fibre,0.,.65);
  float fold=seam*(.13+.21*wear.r);
  float contact=1.-smoothstep(.0,.055,board.w-.751);
  float sideShade=mix(neighbours.x,neighbours.y,step(0.,board.z));
  float occlusion=(1.-spine)*sideShade*(.38+.53*smoothstep(.0,.46,margin));
  diffuseColor.rgb*=1.28+.47*(wear.r-.5)+.28*(pores.g-.5);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.215,.133),edgeFade);
  diffuseColor.rgb*=1.-fold-.22*thumb*(1.-smoothstep(.080,.093,rim));
  // Thin, uneven adhesive shadow under the paper strip.
  vec2 sticker=abs(board.xy-vec2(.0,-.025))-vec2(.143,.700);
  float glue=1.-smoothstep(.001,.014,length(max(sticker,0.)));
  diffuseColor.rgb*=1.-spine*.44*glue;
`;

const deskFinish=`
  // The merged table is expressed in metres. Only the horizontal desktop
  // is burnished, in a broken oval where sheets and forearms slide.
  vec2 area=(wearPosition.xz-vec2(-.055,.085))/vec2(.54,.32);
  float onTop=1.-smoothstep(.001,.008,abs(wearPosition.y-.75));
  float polish=onTop*(1.-smoothstep(.02,1.12,dot(area,area)+.32*(wear.g-.5)));
  float patina=.5*wear.r+.5*pores.g;
  float lip=onTop*(1.-smoothstep(.0,.035,.30-wearPosition.z));
  float grain=dot(sampledDiffuseColor.rgb,vec3(.30,.59,.11));
  diffuseColor.rgb*=clamp(.74+.86*grain,.68,1.37);
  diffuseColor.rgb*=.82+.24*patina+.062*polish+.12*rubbed+.16*lip*pores.g;
  diffuseColor.rgb*=vec3(1.,.985,.955)+polish*vec3(.0,.02,.04);
`;

// Shared, irregular multiscale wear. Object coordinates keep it attached when
// materials move; face coordinates concentrate rubbing near the board edges.
export function addPatina(scene){
  const size=256,data=new Uint8Array(size*size*4);
  function hash(x,y,n){x=(x%n+n)%n;y=(y%n+n)%n;let h=Math.imul(x+191,n*157)^Math.imul(y+73,374761393);h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296;}
  function noise(x,y,n){const a=Math.floor(x),b=Math.floor(y);let u=x-a,v=y-b;u=u*u*(3-2*u);v=v*v*(3-2*v);return THREE.MathUtils.lerp(THREE.MathUtils.lerp(hash(a,b,n),hash(a+1,b,n),u),THREE.MathUtils.lerp(hash(a,b+1,n),hash(a+1,b+1,n),u),v);}
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4,a=noise(x/size*7,y/size*7,7),b=noise(x/size*23,y/size*23,23),c=noise(x/size*81,y/size*81,81);
    data[i]=255*(.65*a+.35*b);data[i+1]=255*(.50*b+.50*c);data[i+2]=255*(.55*b+.45*c);data[i+3]=255;
  }
  const field=new THREE.DataTexture(data,size,size);field.wrapS=field.wrapT=THREE.RepeatWrapping;field.needsUpdate=true;
  field.magFilter=THREE.LinearFilter;field.minFilter=THREE.LinearMipmapLinearFilter;field.generateMipmaps=true;
  const seen=new Set();
  scene.traverse(node=>{
    if(!node.isMesh)return;
    const name=node.material.name||'',wood=name.startsWith('Oak'),cloth=name.startsWith('Cloth_')||name==='BoxFabric',wall=name==='CornerPlaster',ceramic=/CornerCup|Ceramic/.test(name);
    if(!wood&&!cloth&&!wall&&!ceramic&&!/BookendSteel|StaplerEnamel/.test(name))return;
    if(!node.geometry.attributes.wearCoord){
      const geometry=node.geometry,positions=geometry.attributes.position,coords=new Float32Array(positions.count*3),p=new THREE.Vector3();geometry.computeBoundingBox();const min=geometry.boundingBox.min,size=geometry.boundingBox.getSize(new THREE.Vector3());
      for(let i=0;i<positions.count;i++){p.fromBufferAttribute(positions,i).sub(min);p.set(p.x/Math.max(size.x,.001),p.y/Math.max(size.y,.001),p.z/Math.max(size.z,.001));p.toArray(coords,i*3);}geometry.setAttribute('wearCoord',new THREE.BufferAttribute(coords,3));
    }
    for(const material of [].concat(node.material)){
      if(seen.has(material)||!material.isMeshStandardMaterial||material.transparent)continue;seen.add(material);
      let salt=37;for(const c of name)salt=(Math.imul(salt,31)+c.charCodeAt(0))>>>0;
      const offset=new THREE.Vector2((salt%179)/179,((salt>>>9)%163)/163);
      const binder=name.startsWith('Cloth_'),desk=name==='OakCorner';
      const old=material.onBeforeCompile,key=material.customProgramCacheKey();
      if(binder)material.userData.neighbours=new THREE.Vector2();
      material.onBeforeCompile=shader=>{
        // The archived veneer shader uses a different room origin and scale.
        if(!desk)old.call(material,shader);
        shader.uniforms.wearField={value:field};
        shader.uniforms.wearOffset={value:offset};
        if(binder){
          shader.uniforms.neighbours={value:material.userData.neighbours};
          shader.vertexShader='attribute vec3 binding;varying vec4 board;\n'+shader.vertexShader;
          shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nboard=vec4(binding,(modelMatrix*vec4(position,1.)).y);');
          shader.fragmentShader='varying vec4 board;uniform vec2 neighbours;\n'+shader.fragmentShader;
        }
        shader.vertexShader='attribute vec3 wearCoord;varying vec3 wearPosition;varying vec3 wearNormal;varying vec3 wearFace;\n'+shader.vertexShader;
        shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nwearPosition=position;wearNormal=normal;wearFace=wearCoord;');
        shader.fragmentShader='uniform sampler2D wearField;uniform vec2 wearOffset;varying vec3 wearPosition;varying vec3 wearNormal;varying vec3 wearFace;\n'+shader.fragmentShader;
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
          vec3 wn=abs(wearNormal);vec2 wearUV=wn.y>max(wn.x,wn.z)?wearPosition.xz:(wn.x>wn.z?wearPosition.zy:wearPosition.xy);
          vec2 faceUV=wn.y>max(wn.x,wn.z)?wearFace.xz:(wn.x>wn.z?wearFace.zy:wearFace.xy);
          vec3 wear=texture2D(wearField,wearUV*${cloth?'.37':wood?'.72':'1.9'}+wearOffset).rgb;
          vec3 pores=texture2D(wearField,wearUV*${cloth?'3.7':wood?'5.8':'9.1'}+wearOffset.yx+.31).rgb;
          float edge=min(min(faceUV.x,1.-faceUV.x),min(faceUV.y,1.-faceUV.y));
          float rubbed=(1.-smoothstep(.005,.055,edge))*smoothstep(.27,.69,wear.r);
          float handled=smoothstep(.47,.80,wear.r)*smoothstep(.35,.75,pores.g);
          diffuseColor.rgb*=.94+.10*wear.r;
          ${binder?bindingFinish:cloth?'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.22,.19,.14),rubbed*.13);':''}
          ${desk?deskFinish:wood?'diffuseColor.rgb*=1.-handled*.065;':''}
          ${ceramic?'diffuseColor.rgb*=.90+.14*pores.r;':''}`);
        shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          roughnessFactor=clamp(${binder?'.62+.26*roughnessFactor+.12*pores.g-.14*thumb-.10*fray':desk?'.38+.57*roughnessFactor+.10*(wear.g-.5)-.17*polish-.08*handled-.09*lip':cloth?'.84+.12*pores.g-.10*rubbed':wood?'roughnessFactor+.10*wear.g-.18*handled-.10*rubbed':ceramic?'.87+.12*wear.g':'roughnessFactor+.12*(wear.g-.35)'},${ceramic?'.84':'.42'},1.);`);
        if(binder)shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
          // A slight rounded shoulder into the pressed hinge, lit from the
          // same side as the rest of the cloth. No extra tessellation.
          float shoulder=spine*sign(board.x)*(.07*smoothstep(.04,.20,abs(board.x))
            +.14*sign(margin-.026)*seam+.22*(1.-smoothstep(.0,.013,margin)));
          normal=normalize(normal+vBinderAxis*shoulder);`).replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
          float air=(1.-.56*contact)*(1.-.84*occlusion);
          reflectedLight.indirectDiffuse*=air;
          reflectedLight.indirectSpecular*=air;`);
        if(binder){
          shader.vertexShader='varying vec3 vBinderAxis;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvBinderAxis=normalize(normalMatrix[0]);');
          shader.fragmentShader='varying vec3 vBinderAxis;\n'+shader.fragmentShader;
        }
        if(desk)shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
          float rear=1.-smoothstep(.0,.19,wearPosition.z+.645);
          float leftWall=1.-smoothstep(.0,.15,wearPosition.x+.835);
          float air=(1.-.50*rear)*(1.-.35*leftWall);
          reflectedLight.indirectDiffuse*=air;
          reflectedLight.indirectSpecular*=air;`);
        if(!cloth)shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
          vec3 wx=dFdx(-vViewPosition),wy=dFdy(-vViewPosition);vec3 wr1=cross(wy,normal),wr2=cross(normal,wx);
          float wd=dot(wx,wr1);float wh=pores.b*${wall?'.00016':wood?'.000025':'.000045'};
          normal=normalize(abs(wd)*normal-sign(wd)*(dFdx(wh)*wr1+dFdy(wh)*wr2));`);
      };
      const finish=binder?'binder':desk?'desktop':cloth?'cloth':wood?'wood':wall?'wall':ceramic?'pot':'metal';
      material.customProgramCacheKey=()=>key+'-patina-3-'+finish;material.needsUpdate=true;
      if(cloth){material.normalScale.setScalar(binder?.18:.11);material.sheen=binder?.095:.06;material.envMapIntensity=.25;}
      if(ceramic){material.roughness=.94;material.metalness=0;material.clearcoat=0;material.envMapIntensity=.10;material.color.set(name==='CornerCup'?'#b2aa97':'#a39680');}
    }
  });
  return field;
}
