import {transect} from '../src/transect.js';
import {packet} from '../src/landscape.js';
import {tileBounds} from '../src/tile-index.js';
self.onmessage=({data})=>{
  try{
    if(data.transect){
      const bytes=transect(data.transect,(done,total)=>self.postMessage({done,total}));
      self.postMessage({bytes},[bytes.buffer]);
      return;
    }
    const start=performance.now(),tile=packet(data);
    Object.assign(tile,tileBounds(tile.positions,tile.far));
    self.postMessage({id:data.id,epoch:data.epoch,tile,ms:performance.now()-start},[tile.positions.buffer,tile.colors.buffer,tile.groups.buffer,...(tile.liquid?[tile.liquid.buffer]:[])]);
  }catch(err){self.postMessage({id:data.id,epoch:data.epoch,error:err.message})}
};
