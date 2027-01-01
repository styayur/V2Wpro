import {createTerrainWorker} from './worker-url.js';
import {local as t} from './locale.js';

// Keep the editor and ongoing terrain streaming independent of measured runs.
// Cancel when the operator leaves the panel. Never apply a stale generation.
export async function experiment(control,job){
  const worker=createTerrainWorker();
  control.disabled=true;
  const observer=new MutationObserver(()=>{if(!control.isConnected)cancel?.()});
  let timer,cancel;
  try{
    return await new Promise((resolve,reject)=>{
      cancel=()=>resolve(null);
      observer.observe(document.getElementById('menu'),{childList:true,subtree:true});
      timer=setTimeout(()=>reject(Error(t('Study timeout','研究超时'))),180000);
      worker.onerror=worker.onmessageerror=()=>reject(Error(t('Study worker unavailable','研究线程不可用')));
      worker.onmessage=({data})=>{
        if(!control.isConnected)return resolve(null);
        if(data.error)return reject(Error(data.error));
        resolve(data.result);
      };
      worker.postMessage({experiment:job});
    });
  }finally{
    observer.disconnect();
    clearTimeout(timer);worker.terminate();control.disabled=false;
  }
}
