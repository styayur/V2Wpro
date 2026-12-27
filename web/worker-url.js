import pkg from '../package.json' with {type:'json'};

export function createTerrainWorker(){
  const url=window.v2wFiles?.worker??new URL('./terrain-worker.js?v='+pkg.version,document.baseURI);
  return new Worker(url);
}
