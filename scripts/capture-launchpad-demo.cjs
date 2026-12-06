const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
(async()=>{
 const out=path.resolve('launchpad-capture');fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1600,height:1000},deviceScaleFactor:1,acceptDownloads:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  let source='https://bivid.site/campus-map-builder/builder/';
  try{
   await page.goto(source,{waitUntil:'domcontentloaded',timeout:20000});
   await page.locator('#self-tests .pass').waitFor({timeout:10000});
   await page.locator('[data-workspace="build"]').waitFor({timeout:5000});
  }catch(e){
   console.log('Live site could not be opened:',e.message);
   source=pathToFileURL(path.resolve('campus-map-builder/builder/index.html')).href;
   await page.goto(source);await page.locator('#self-tests .pass').waitFor();
  }
  const scene=await page.evaluate(()=>{
   const s=parseSceneText(EMPTY_SCENE_JSON);
   const b=(id,name,type,x,y,w,d,floors,rooms)=>{
     const v=makeBuilding({id,name,type,x,y,width:w,depth:d,floorCount:floors,rotation:0});
     for(const [i,[n,level]] of rooms.entries())v.destinations.push({id:id+'-room-'+(i+1),name:n,level,kind:'room'});
     s.buildings.push(v);
   };
   b('library','Library','modern',0,0,100,54,3,[['Information Desk',1],['Reading Room',2],['Archives',3]]);
   b('science','Science Hall','gabled',130,0,116,54,3,[['Chemistry Lab',1],['Robotics Lab',2],['Research Lab',3]]);
   b('admin','Administration','campus',276,0,100,54,3,[['Registrar',1],['Student Affairs',2]]);
   b('commons','Student Commons','modern',0,124,92,68,2,[['Cafeteria',1],['Club Room',2]]);
   b('court','Covered Court','court',276,124,100,76,1,[]);
   b('gatehouse','Visitor Centre','guard-house',36,244,24,18,1,[]);
   s.structures.push(makeStructure({id:'pavilion',name:'Garden Pavilion',type:'round-pavilion',x:170,y:168,diameter:32}));
   s.areas.push({id:'quad',name:'Central Quad',x:112,y:118,width:144,depth:90});
   const roads=[[0,76,376,18],[0,214,376,18],[96,94,16,120],[256,94,16,120],[0,232,18,42]];
   roads.forEach(([x,y,width,depth],i)=>s.roads.push(makeRoad({id:'road-'+i,x,y,width,depth})));
   const trees=[[10,66],[90,66],[140,66],[232,66],[286,66],[366,66],[18,112],[80,112],[122,111],[246,111],[122,200],[246,200],[12,204],[83,204],[287,110],[366,110],[288,207],[365,207],[75,245],[100,245],[240,245],[265,245]];
   trees.forEach(([x,y],i)=>s.trees.push(makeTree({id:'tree-'+i,x,y,scale:0.8+(i%3)*0.1,rotation:0})));
   [[134,139],[234,139],[134,188],[234,188]].forEach(([x,y],i)=>s.props.push(makeProp({id:'bench-'+i,type:'bench',x,y,rotation:0,length:18})));
   [[150,138],[219,138],[150,193],[219,193]].forEach(([x,y],i)=>s.props.push(makeProp({id:'table-'+i,type:'roofed-table',x,y,rotation:0})));
   s.props.push(makeProp({id:'kiosk',type:'food-open',x:67,y:110,rotation:0,name:'Campus Cafe',stallType:'Food'}));
   s.props.push(makeProp({id:'washroom',type:'bathroom',x:264,y:235,rotation:0,bathroomType:'both'}));
   s.gates.push(makeGate({id:'entrance',x:110,y:244,axis:'h',scale:1.25}));
   const parsed=parseSceneText(serializeScene(s));
   if(sceneOverlapNames(parsed).length)throw Error('Overlaps: '+sceneOverlapNames(parsed).join(', '));
   return serializeScene(parsed);
  });
  await page.locator('[data-workspace="files"]').click();
  await page.locator('#scene-file').setInputFiles({name:'launchpad-campus.scene.json',mimeType:'application/json',buffer:Buffer.from(scene)});
  await page.waitForFunction(()=>state.scene.buildings.length===6&&state.workspace==='build');
  const downloadP=page.waitForEvent('download');await page.locator('#btn-save-top').click();const dl=await downloadP;
  await dl.saveAs(path.join(out,'launchpad-campus.scene.json'));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(out,'launchpad-campus.scene.json'),'utf8')),JSON.parse(scene));
  const fit=async(id=null,pad=.12)=>page.evaluate(({id,pad})=>{
   const shapes=buildSceneShapes(state.scene,{projection:currentViewProjection(),viewRotation:state.view.rotation,floor:activeFloor()});
   const bounds=shapesScreenBBox(id?shapes.filter(s=>s.buildingId===id&&!s.groundShadow):shapes);
   const w=bounds.maxX-bounds.minX,h=bounds.maxY-bounds.minY, margin=Math.max(w,h)*pad;
   setViewBox({x:bounds.minX-margin,y:bounds.minY-margin,w:w+2*margin,h:h+2*margin});
  },{id,pad});
  await page.evaluate(()=>setJsonStatus('',''));
  await fit(null,.07);
  await page.screenshot({path:path.join(out,'01-builder.png')});
  await page.evaluate(()=>selectBuilding('science'));
  await page.screenshot({path:path.join(out,'02-properties.png')});
  await page.locator('[data-workspace="find"]').click();
  await page.locator('#place-search').fill('Robotics Lab');
  await page.locator('#place-list .destination-result').first().click();
  assert(await page.evaluate(()=>activeFloor().buildingId==='science'&&activeFloor().level===2));
  await fit('science',.40);
  await page.screenshot({path:path.join(out,'03-floor-search.png')});
  // Clean map-only capture from the same live SVG; no synthetic graphics.
  await page.evaluate(()=>{document.querySelector('.map-controls').style.visibility='hidden';state.showLabels=false;renderMap()});
  await page.locator('.map-stage').screenshot({path:path.join(out,'map-detail.png')});
  await page.evaluate(()=>{clearSelection();renderAll()});
  await fit(null,.045);
  await page.locator('.map-stage').screenshot({path:path.join(out,'map-overview.png')});
  await page.evaluate(()=>{state.showLabels=true;renderMap();document.querySelector('.map-controls').style.visibility=''});
  await page.locator('[data-workspace="files"]').click();
  await page.locator('details').filter({has:page.locator('summary', {hasText:'Raw JSON'})}).locator('summary').click();
  await page.locator('#btn-export').click();
  await page.screenshot({path:path.join(out,'04-portable-json.png')});
  assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(out,'capture-provenance.txt'),'Source: '+source+'\nNew fictional campus created using the actual editor functions, imported through the UI, exported via Download JSON. Screenshots are Chromium captures. Map-only captures hide controls and labels. No generated visuals.\n');
  console.log('Captured from '+source);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
