import {basin,stage,station,basinWidth} from './basin.js';

// A bounded D8 catchment survey over the same elevation function used by
// the mesh. Priority flood visits depressions from their lowest spill first.
// Channel cells and survey edges are absorbing outlets. Filled heights are
// survey data only, never baked into neighbouring tiles.
export function watershed(theme,seed,rules,x=110,z=110,radius=22,stride=20){
  if(![x,z].every(a=>Number.isFinite(a)&&Math.abs(a)<=1e10)||!Number.isInteger(radius)||
    radius<2||radius>70||![10,20,40,80].includes(stride))throw RangeError('survey window');
  const b=basin(theme,seed,rules),width=radius*2+1,total=width**2;
  const cells=[],heap=[],order=[];
  const origin=[Math.round(x/10)*10-radius*stride,Math.round(z/10)*10-radius*stride];
  const less=(a,d)=>cells[a].filled<cells[d].filled||cells[a].filled===cells[d].filled&&a<d;
  function push(k){
    let i=heap.length;
    while(i){
      const p=(i-1)>>1;
      if(!less(k,heap[p]))break;
      heap[i]=heap[p];i=p;
    }
    heap[i]=k;
  }
  function pop(){
    const k=heap[0],end=heap.pop();
    if(heap.length){
      let i=0;
      while(i*2+1<heap.length){
        let c=i*2+1;
        if(c+1<heap.length&&less(heap[c+1],heap[c]))c++;
        if(!less(heap[c],end))break;
        heap[i]=heap[c];i=c;
      }
      heap[i]=end;
    }
    return k;
  }
  for(let j=0;j<width;j++)for(let i=0;i<width;i++){
    const x=origin[0]+i*stride,z=origin[1]+j*stride;
    const {h,flow}=b.sample(x,z);
    const outlet=flow.shore<=0?flow.kind:!i||!j||i===width-1||j===width-1?'boundary':null;
    const k=cells.push({height:h,filled:outlet?h:Infinity,next:-1,area:stride**2,outlet})-1;
    if(outlet)push(k);
  }
  while(heap.length){
    const k=pop(),current=cells[k];
    order.push(k);
    const i=k%width,j=Math.floor(k/width);
    for(let y=Math.max(0,j-1);y<=Math.min(width-1,j+1);y++)for(let x=Math.max(0,i-1);x<=Math.min(width-1,i+1);x++){
      const id=x+y*width,n=cells[id];
      if(Number.isFinite(n.filled))continue;
      n.filled=Math.max(current.filled,n.height);
      n.next=k;push(id);
    }
  }
  const areas={channel:0,lake:0,tributary:0,boundary:0};
  let fill=0;
  for(const k of order.reverse()){
    const c=cells[k];fill+=c.filled>c.height?1:0;
    if(c.outlet){areas[c.outlet]+=c.area;continue}
    let slope=0;
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
      if(!i&&!j)continue;
      const key=k+j*width+i;
      const drop=(c.filled-cells[key].filled)/Math.hypot(i,j);
      if(drop>slope){slope=drop;c.next=key}
    }
    cells[c.next].area+=c.area;
  }
  return {width,stride,origin,areas,fill,cells,total:total*stride**2};
}

export function network(theme,seed,rules,x=110,z=110){
  if(![x,z].every(Number.isFinite))throw RangeError('network position');
  const b=basin(theme,seed,rules),c=station(x,basinWidth),cz=station(z);
  const edges=[],nodes=[];
  const add=(id,x,z,level,kind)=>{nodes.push({id,x,z,level,kind});return id};
  let previous;
  for(const [k,d] of [-620,-495,-345,0,345,610].entries()){
    const p=add('main'+k,b.bank(c,cz+d),cz+d,stage(cz+d),d===-495?'lake':'channel');
    if(previous)edges.push({from:previous,to:p});
    previous=p;
    if(Math.abs(d)===345){
      let to=p;
      for(let u=100;u<=800;u+=100){
        const a=b.branch(c,cz+d,Math.sign(d),u);
        const from=add('side'+k+'-'+u,a.x,a.z,a.level,'tributary');
        edges.push({from,to});to=from;
      }
    }
  }
  return {nodes,edges,outlet:previous};
}
