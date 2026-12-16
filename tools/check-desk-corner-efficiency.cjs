// Local test only. Intercept the modules to count shadow refreshes and compare
// pixels with a full redraw without installing instrumentation on the site.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const root = path.resolve(__dirname, '..');
const origin = 'http://127.0.0.1:4187';
const {assets} = require('../assets/desk/corner-loading.json');
const probe = `
  const frames=[], draw=lens.render;
  lens.render=(...args)=>{
    const refresh=renderer.shadowMap.needsUpdate;
    draw(...args);
    frames.push({refresh,calls:renderer.info.render.calls});
  };
  function pixels(){
    draw(scene,camera,Boolean(active));
    const gl=renderer.getContext(),data=new Uint8Array(canvas.width*canvas.height*4);
    gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,data);
    return data;
  }
  function compare(){
    const current=pixels();
    renderer.shadowMap.needsUpdate=true;
    const fresh=pixels();
    return current.every((v,i)=>v===fresh[i]);
  }
  function support(){
    const batch=scene.getObjectByName('SupportOcclusion');
    const spine=models.get('trama').group.getObjectByName('Spine_trama');
    // compare() ends on a forced shadow pass. Measure both costs separately.
    const refreshed=renderer.info.render.calls;
    draw(scene,camera,Boolean(active));
    return {instanced:batch.isInstancedMesh,count:batch.count,
      neighbours:spine.material.userData.neighbours.toArray(),refreshed,calls:renderer.info.render.calls};
  }
  return {qa:{compare,support,frames,keys:()=>Array.from(motions.keys())},select,close,highlight,`;

(async()=>{
  for(const [name,bytes] of Object.entries(assets))assert.equal(fs.statSync(path.join(root,name)).size,bytes,name);
  const total=Object.values(assets).reduce((a,b)=>a+b,0);
  assert.ok(total<8000000 && assets['assets/desk/corner.glb']<2300000);
  const browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:800},reducedMotion:'reduce'});
    const errors=[],requested=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>requested.push(new URL(r.url()).pathname));
    await page.route('**/*',r=>{
      if(new URL(r.request().url()).origin===origin)return r.continue();
      errors.push(r.request().url());return r.abort();
    });
    await page.clock.setFixedTime(new Date('2026-11-28T14:00:00Z'));
    for(const [name,from,to] of [
      ['app',"workspace.dataset.ready='true';","window.desk=desk;workspace.dataset.ready='true';"],
      ['scene','return {select,close,highlight,',probe],
    ]){
      await page.route('**/escriptori-v2/'+name+'.js*',async route=>{
        const response=await route.fetch();
        await route.fulfill({response,body:(await response.text()).replace(from,to)});
      });
    }
    let releaseWind,releaseModel;
    const wind=new Promise(r=>releaseWind=r),model=new Promise(r=>releaseModel=r);
    await page.route('**/wind-leaves.mp3',async r=>{await wind;await r.continue();});
    await page.route('**/corner.glb*',async r=>{await model;await r.continue();});
    const requestsStarted=Promise.all([...Object.keys(assets),'assets/desk/audio/wind-leaves.mp3'].map(file=>
      page.waitForRequest(r=>new URL(r.url()).pathname==='/'+file,{timeout:15000})
    ));
    await page.goto(origin+'/escriptori/',{waitUntil:'domcontentloaded'});
    const ready=page.locator('#workspace[data-ready=true]');
    // Audio is deliberately pending. All startup downloads must begin even
    // while the GLB is withheld. No pages of another project should be fetched.
    try{await requestsStarted;}catch(error){
      console.error(errors,requested.filter(n=>n.startsWith('/')));
      throw error;
    }
    for(const file of Object.keys(assets))assert.equal(requested.filter(n=>n==='/'+file).length,1,file);
    assert.ok(!requested.includes('/assets/desk/escriptori.glb'));
    assert.ok(requested.some(n=>n.endsWith('/wind-leaves.mp3')));
    releaseModel();
    await ready.waitFor({timeout:60000});
    releaseWind();
    await page.locator('#ambient-toggle[data-audio-state=playing]').waitFor();
    await page.locator('#desk-loading').waitFor({state:'hidden'});

    const result=await page.evaluate(async()=>{
      const settle=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const check=async()=>{await settle();return desk.qa.compare();};
      const initial=await check(),shelf=desk.qa.support();
      await desk.select('plec');const reading=await check(),away=desk.qa.support();
      await desk.close();const closed=await check(),restored=desk.qa.support();
      desk.setWindow(true);const openWindow=await check();
      desk.setWindow(false);const closedWindow=await check();
      return {initial,reading,closed,openWindow,closedWindow,support:{shelf,away,restored}};
    });
    const {shelf,away,restored}=result.support;
    console.log('Contact shadows',result.support);
    assert.ok(shelf.instanced && shelf.count>0 && shelf.calls<=226);
    assert.ok(shelf.refreshed>shelf.calls && shelf.refreshed<=475);
    assert.ok(shelf.neighbours[0]>0 && away.neighbours[0]===0);
    assert.deepEqual(restored.neighbours,shelf.neighbours);
    assert.equal(restored.count,shelf.count);
    delete result.support;
    for(const [name,ok] of Object.entries(result))assert.ok(ok,'Cached shadows differ from full redraw: '+name);

    await page.emulateMedia({reducedMotion:'no-preference'});
    const metrics=await page.evaluate(async()=>{
      const {frames,keys}=desk.qa;
      // The motion-preference change finishes pending animations. Let the
      // browser deliver that event before starting the measured turn.
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      frames.length=0;
      await desk.moveView('left');
      const turn=frames.slice();
      desk.highlight('plec');const enter=keys();
      desk.highlight('trama');const swap=keys();
      return {turn,enter,swap};
    });
    assert.deepEqual(metrics.enter,['hover-plec']);
    assert.deepEqual(metrics.swap.sort(),['hover-plec','hover-trama']);
    const updates=metrics.turn.filter(f=>f.refresh).length;
    assert.ok(updates<metrics.turn.length,'A turn should reuse the shadow map between ambient updates: '+JSON.stringify(metrics.turn));
    assert.deepEqual(errors,[]);
    console.log('PASS: parallel startup, independent audio, cached shadows, instant motion and selective hover.');
    console.log({total,frames:metrics.turn.length,updates,averageCalls:metrics.turn.reduce((n,f)=>n+f.calls,0)/metrics.turn.length});
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
