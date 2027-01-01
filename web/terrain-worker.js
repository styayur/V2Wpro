import {ChunkedWorldAdapter} from 'jielliuq/three';
import {repairTidalFlights} from '../stream/repair.js';
import {studyTidalFlight} from '../stream/study.js';
import {planPassage,runCourse,evolveCourse} from '../src/course.js';
import {transect} from '../src/transect.js';
import {packet} from '../src/landscape.js';
import {tileBounds} from '../src/tile-index.js';
self.onmessage=({data})=>{
  try{
    if(data.experiment){
      const {kind,traces,options,atlas,obstacles}=data.experiment;
      if(kind==='tidal')self.postMessage({result:repairTidalFlights(traces,ChunkedWorldAdapter,options)});
      else if(kind==='reflight')self.postMessage({result:studyTidalFlight(traces[0],ChunkedWorldAdapter)});
      else if(kind==='course')self.postMessage({result:runCourse(atlas)});
      else if(kind==='evolve')self.postMessage({result:evolveCourse(atlas,2,data.experiment.donor)});
      else if(kind==='passage')self.postMessage({result:planPassage(atlas,obstacles)});
      else throw Error('Unknown study');
      return;
    }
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
