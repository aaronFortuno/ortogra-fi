// Sample the same motion functions the browser uses, including each moving lid.
// Both directions share the same path. A separate gesture test uses real input.
const assert=require('node:assert/strict');
const fs=require('node:fs');
fs.mkdirSync('output/desk-corner',{recursive:true});
const {chromium}=require('playwright');
const origin='http://127.0.0.1:4187';
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
 const page=await browser.newPage({viewport:{width:1280,height:800},hasTouch:true,reducedMotion:'reduce'});
 await page.clock.setFixedTime(new Date('2026-11-28T14:00:00Z'));
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(-800))});
 await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await page.route('**/escriptori-v2/app.js*',async r=>{const response=await r.fetch();await r.fulfill({response,body:(await response.text()).replace("workspace.dataset.ready='true';","window.desk=desk;workspace.dataset.ready='true';")});});
 await page.route('**/escriptori-v2/scene.js*',async r=>{const response=await r.fetch();await r.fulfill({response,body:(await response.text()).replace('return {select,close,highlight,','window.lab={camera,models,THREE,content};return {select,close,highlight,')});});
 await page.goto(origin+'/escriptori/');await page.waitForFunction(()=>window.desk!==undefined,null,{timeout:25000});await page.waitForTimeout(300);
 const results=await page.evaluate(async()=>{
 const {camera,models,THREE,content}=lab;
 const bounds=n=>new THREE.Box3().setFromObject(n,true);
 const results={};
 for (const [id,m]of models){
   await desk.select(id);
   const blocks=new Map();
   // Members of the same row are moving supports, not static obstacles.
   // Their alignment and reserved slot are tested separately by the shelf tests.
   for (const [oid,other] of models)if(oid!==id){
     if(other.project.kind==='binder'&&m.project.kind==='binder'&&((other.home.x<0)===(m.home.x<0)))continue;
     blocks.set(oid,bounds(other.group));
   }
   for (const n of ['Pothos','PencilCup','DeskStapler','LoosePencil'])blocks.set(n,bounds(content.getObjectByName(n)));
   const add=(name,...p)=>blocks.set(name,new THREE.Box3(new THREE.Vector3(...p.slice(0,3)),new THREE.Vector3(...p.slice(3))));
   add('sill',-.9,.79,-.245,-.626,.837,.92);add('rail',-.637,.75,-.63,-.617,1.17,-.30);
   add('iron',.302,.75,-.59,.313,1.17,-.35);add('lamp',.82,.75,.13,1.05,1.13,.27);
   add('table',-1,.55,-.64,1.15,.749,.3);add('shelf',.03,1.50,-.64,.85,1.57,-.46);
   add('wall',-1,.55,-1,1.25,2,-.646);
   const hits={},poses=[];
   for(let k=1;k<=100;k++){
     m.journey(k/100);m.group.updateWorldMatrix(true,true);camera.updateMatrixWorld();
     const b=new THREE.Box3();
     m.group.traverseVisible(n=>{if(n.isMesh){const a=bounds(n);b.union(a);for(const [name,ob]of blocks)if(a.intersectsBox(ob)){
       const d=a.clone().intersect(ob).getSize(new THREE.Vector3());
       if(Math.min(...d.toArray())<.0005)continue;
       if(!hits[name])hits[name]=[k,k,0];hits[name][1]=k;hits[name][2]=Math.max(hits[name][2],Math.round(Math.min(...d.toArray())*1000));
     }}});
     const p=b.getCenter(new THREE.Vector3()).project(camera);
     if(k>=35)poses.push([+p.x.toFixed(2),+p.y.toFixed(2)]);
   }
   results[id]={hits,poses};await desk.close();
 }
 return results;
 });
 assert.equal(Object.keys(results).length,9);
 for(const [id,{hits,poses}] of Object.entries(results)){
   assert.deepEqual(hits,{},id+' crosses a fixed obstacle');
   assert.ok(poses.every(([x,y])=>Math.abs(x)<.97&&Math.abs(y)<.97),id+' left the frame');
 }
 for(const mobile of [false,true]){
   await page.setViewportSize(mobile?{width:390,height:844}:{width:1280,height:800});
   const pose=()=>page.evaluate(()=>[...lab.camera.position.toArray(),...lab.camera.quaternion.toArray(),lab.camera.fov]);
   const before=await pose();
   await page.locator('.list-toggle').click();
   await page.locator('#project-list button').filter({hasText:'Pentagrama'}).click();
   await page.locator('#material-info.is-visible').waitFor();
   const r=await page.locator('#desk-canvas').boundingBox();
   const x=r.x+r.width*.5,y=r.y+r.height*.39;
   await page.mouse.click(x,y);
   assert.equal(await page.evaluate(()=>desk.info().phase),'reading');
   const front=await page.evaluate(()=>lab.camera.position.toArray());
   if(mobile){
     const cdp=await page.context().newCDPSession(page);
     for(const [type,points] of [['touchStart',[{x,y}]],['touchMove',[{x:x-89,y:y+72}]],['touchEnd',[]]]){
       await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points});
     }
   }else{
     await page.mouse.move(x,y);await page.mouse.down();
     await page.mouse.move(x-170,y+100,{steps:10});await page.mouse.up();
   }
   assert.notDeepEqual(await page.evaluate(()=>lab.camera.position.toArray()),front);
   assert.equal(await page.evaluate(()=>desk.info().phase),'reading');
   await page.waitForTimeout(260);
   await page.screenshot({path:'output/desk-corner/orbit-'+(mobile?'mobile':'desktop')+'.png'});
   await page.mouse.click(r.x+12,r.y+80);
   await page.waitForFunction(()=>desk.info().phase==='shelf',undefined,{timeout:2500});
   const after=await pose();
   assert.ok(after.every((v,i)=>Math.abs(v-before[i])<1e-6),'position, direction and zoom return to the seat');
 }
 assert.deepEqual(errors,[]);
 console.log('PASS: 900 project poses, centres in view, orbit by mouse and touch, click inside and outside, return to seat.');
 }finally{await browser.close()}
})().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)});
