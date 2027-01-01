// Production follow-up to stream-pilot and stream-contact. Observe every animation
// frame in the page. Only transitions cross the Playwright transport, as real keys.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { serve } from '../src/server.js';

const [dir, route, out] = process.argv.slice(2);
assert(['contact', 'turns', 'shaft'].includes(route));
const build = JSON.parse(fs.readFileSync(path.join(dir, 'build-info.json')));
assert.equal(build.dirty, false);
assert(!build.experiment && build.provider === 'v2w-stream/0.9.1' && build.streamEngine === 'jielliuq/0.7.0');
const shaft = route === 'shaft', contact = route === 'contact';
const theme = shaft ? 'v2w091-luminous-subterra' : 'v2w091-estuary';
const record = {build, theme, world:'estuary', seed:8131, shaft, rows:[], keys:[], errors:[], pass:false};
const dest = file => path.join(out, file);
const save = () => fs.writeFileSync(dest(contact ? 'run.json' : 'observation.json'), JSON.stringify(record));
fs.mkdirSync(path.dirname(out), {recursive:true});
fs.mkdirSync(out);
const host = await serve(dir);
let browser, context, stage = 'launch', last = Date.now();
const progress = (name, detail='') => {
  stage = name;
  last = Date.now();
  console.log(new Date().toISOString(), stage, detail);
};
const watch = setInterval(() => {
  if (Date.now() - last > 90000) {
    record.errors.push('No progress: '+stage);
    record.pass = false;
    save();
    console.error(record.errors);
    process.exit(2);
  }
}, 5000);
try {
  browser = await chromium.launch({channel:'chromium', executablePath:process.env.CHROME_BIN, args:[
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-webgl',
  ]});
  context = await browser.newContext({viewport:{width:960,height:600}, locale:'zh-CN'});
  const page = await context.newPage();
  // Chromium writes fragments without pushing every JPEG through the
  // automation channel. Transcode only when the keyboard loop has stopped.
  await page.screencast.start({path:dest('capture.mp4'),size:{width:960,height:600},fps:25});
  page.on('pageerror', e => record.errors.push(e.message));
  page.on('crash', () => record.errors.push('renderer crashed'));
  await page.exposeFunction('reportLeg', (t,metres,count) => {
    if (t > (record.lastSample ?? -1)) {
      record.lastSample = t;
      progress('flight', {t,metres,count});
    }
  });
  await page.exposeFunction('flyKey', async (key,action) => {
    assert(['w','s','e','q','Shift','Space'].includes(key));
    assert(['down','up','press'].includes(action));
    console.log('keyboard',key,action);
    await page.keyboard[action](key);
  });
  await page.goto(host.url+'/?theme='+theme+'&seed=8131&gen=3');
  await page.waitForFunction(() => window.__SKIMMER_SCRAPER__?.snapshot().ready, null, {timeout:75000});
  record.renderer = await page.evaluate(() => {
    const gl = document.querySelector('#game-canvas').getContext('webgl2');
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
  });
  progress('ready',record.renderer);
  // Arm before the title click, so scheduling delay cannot lose the opening leg.
  await page.evaluate(({contact,shaft}) => {
    const sample = () => {
      const s = window.__SKIMMER_SCRAPER__.snapshot();
      const {activeChunks,generatedTotal,retiredTotal,coverageComplete,bvhCount,rebaseCount} = s.streaming;
      return {t:s.runTime, ...s.position, p:s.position, v:s.speed, phase:s.glide.phase, impacts:s.shieldImpacts,
        mode:s.mode, yaw:s.attitude.yaw, pitch:s.attitude.pitch, velocity:s.velocity, engine:s.motion.engine,
        buffering:s.buffering, activeChunks,generatedTotal,retiredTotal,coverageComplete,bvhCount,rebaseCount};
    };
    const entry = sample(), rows = [], keys = [];
    window.flightLog = new Promise(resolve => {
      let stage=0, previous=entry, metres=0, started=false, released=0, misses=0, next=0, pending=false, error='';
      let trim='';
      function send(k,act,advance=true) {
        pending=true;
        window.flyKey(k,act).catch(e=>error=e.message).finally(()=>pending=false);
        if(advance)stage++;
      }
      for(const type of ['keydown','keyup']) window.addEventListener(type,e=>{
        if(e.isTrusted && !e.repeat) keys.push({t:sample().t,k:e.code==='Space'?'Space':e.key==='Shift'?'Shift':e.key.toLowerCase(),act:type.slice(3)});
      });
      const finish = reason => resolve({entry,rows,keys,stage,misses,released,contact:metres,reason});
      const frame = () => {
        try {
          const s=sample();
          if(!rows.length && s.mode==='title')return requestAnimationFrame(frame);
          const dt=s.t-previous.t;
          const d=Math.hypot(s.x-previous.x,s.z-previous.z,contact?s.y-previous.y:0);
          if(contact && s.phase==='GLIDING')started=true;
          if(contact && started && !released && s.phase!=='GLIDING')misses++;
          if(s.rebaseCount===previous.rebaseCount && (contact
            ? s.phase==='GLIDING' && previous.phase==='GLIDING' && dt>0 && dt<.6 && d<=dt*125
            : d<=Math.max(1,dt*125)))metres+=d;
          previous=s;
          if(dt>0 || !rows.length)rows.push({...s,distance:metres,contact:metres});
          if(s.t>=next){window.reportLeg(s.t,metres,rows.length);next=s.t+2;}
          if(error || s.impacts || s.mode!=='running' || s.buffering || !s.coverageComplete ||
             s.t>(contact?185:shaft?32:150) || misses || dt>.5)return finish(error || 'invalid flight');
          if(!pending){
            if(contact){
              if(!stage && s.t>0)send('Space','press');
              else if(!started && s.t>4)return finish('missed glide');
              else if(metres>=10000 && !released){released=s.t;send('Space','press');}
              else if(released && s.t>released+1.2)return finish('landed');
            } else if(!stage)send('s','down');
            else if(shaft){
              if(stage===1 && s.pitch>1.435)send('s','up');
              else if(stage===2 && s.y>entry.y+385)send('w','down');
              else if(stage===3 && s.pitch<.14)send('w','up');
              else if(stage===4 && s.z+330<72)send('w','down');
              else if(stage===5 && s.pitch< -1.44)send('w','up');
              else if(stage===6 && s.y<entry.y+78)send('s','down');
              else if(stage===7 && s.pitch>-.135)send('s','up');
              else if(stage===8)return finish('landed');
            } else {
              if(stage===1 && s.pitch>.92)send('s','up');
              else if(stage===2 && s.t>2)send('Shift','down');
              else if(stage===3 && s.y>432)send('w','down');
              else if(stage===4 && s.pitch<.15)send('w','up');
              else if(stage===5 && s.t>6.7)send('e','down');
              else if(stage===6 && s.yaw<-.25)send('e','up');
              else if(stage===7 && metres>3250)send('q','down');
              else if(stage===8 && s.yaw>.195)send('q','up');
              else if(stage===9 && metres>6300)send('Shift','up');
              else if(stage===10 && metres>7900)send('Shift','down');
              else if(stage===11 && metres>=10000)return finish('landed');
              else if(stage>=5){
                // Release time varies by an input frame. Over an oblique leg,
                // even a small residual pitch can put us into a folded ridge.
                // Keep the same turns, boosts and loaded collision geometry.
                const target=Math.max(-.14,Math.min(.17,(612-s.y)*.0025));
                const demand=target-s.pitch;
                if(trim && (trim==='s'?demand<.065:demand>-.065)){
                  send(trim,'up',false);trim='';
                }else if(!trim && Math.abs(demand)>.087){
                  trim=demand>0?'s':'w';send(trim,'down',false);
                }
              }
            }
          }
          requestAnimationFrame(frame);
        }catch(e){finish(e.message);}
      };
      requestAnimationFrame(frame);
    });
  }, {contact,shaft});
  await page.click('#start-button');
  Object.assign(record, await page.evaluate(()=>window.flightLog));
  save();
  progress('end',record.rows.at(-1));
  assert.equal(record.reason,'landed');
  assert(record.rows.every(s=>s.activeChunks<=41 && s.bvhCount===s.activeChunks && s.engine===build.streamEngine));
  if(shaft)assert(record.rows.some(s=>s.y>490) && record.rows.at(-1).y<200 && record.rows.at(-1).z< -320);
  else assert(record.contact>=10000 && record.rows.at(-1).retiredTotal>10);
  assert.deepEqual(record.errors,[]);
  progress('flush');
  await page.screencast.stop();
  await context.close();
  context=null;
  progress('encode');
  execFileSync(process.env.FFMPEG || 'ffmpeg', ['-nostdin','-hide_banner','-v','error','-xerror',
    '-i',dest('capture.mp4'),'-map','0:v:0','-an','-c:v','libvpx-vp9','-deadline','realtime',
    '-cpu-used','6','-row-mt','1','-threads','3','-crf','19','-b:v','0',
    // Chromium fragments can repeat timestamps. Keep every decoded frame,
    // retaining the original clock except for duplicate/sub-ms ticks.
    '-vf', "settb=1/1000,setpts='if(isnan(PREV_OUTPTS),0,max(PTS-STARTPTS,PREV_OUTPTS+1))'",
    '-enc_time_base:v','1:1000','-fps_mode','passthrough','-lag-in-frames','0',
    dest(contact?'flight.webm':'run.webm')],{timeout:300000});
  const count = file => Number(execFileSync(process.env.FFPROBE || 'ffprobe',
    ['-v','error','-select_streams','v:0','-count_frames','-show_entries','stream=nb_read_frames',
      '-of','csv=p=0',file],{timeout:180000}).toString().trim());
  const frames = count(dest('capture.mp4'));
  assert(frames>10 && frames===count(dest(contact?'flight.webm':'run.webm')), 'Frame loss in transcode');
  record.videoFrames=frames;
  progress('saved', frames);
  record.pass=true;
} catch(e) {
  record.errors.push(e.message);
  throw e;
} finally {
  save();
  try {
    if(context){progress('close failed recording');await context.close();}
  } finally {
    try {await browser?.close();} finally {host.close();clearInterval(watch);}
  }
}
