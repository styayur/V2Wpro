import {packet} from '../src/landscape.js';
self.onmessage=({data})=>{
  try{
    const tile=packet(data);
    self.postMessage({tile},[tile.positions.buffer,tile.colors.buffer]);
  }catch(err){self.postMessage({error:err.message})}
};
