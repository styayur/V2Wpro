// Conservative boxes for consecutive mesh patches. The candidate set is a
// superset of the exact triangle query. Build once before sending a packet.
export const coordinatesPerGroup=9*24;
export function tileBounds(positions,far=false) {
  const stride=far?positions.length:coordinatesPerGroup;
  const groups=new Float32Array(6*Math.ceil(positions.length/Math.max(1,stride)));
  const box=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
  for(let i=0,k=0;i<positions.length;i+=stride,k+=6){
    const stop=Math.min(i+stride,positions.length);
    let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
    for(let p=i;p<stop;p+=3){
      const x=positions[p],y=positions[p+1],z=positions[p+2];
      x0=Math.min(x,x0);y0=Math.min(y,y0);z0=Math.min(z,z0);
      x1=Math.max(x,x1);y1=Math.max(y,y1);z1=Math.max(z,z1);
    }
    groups.set([x0,y0,z0,x1,y1,z1],k);
    for(let j=0;j<3;j++){
      box[j]=Math.min(box[j],groups[k+j]);box[j+3]=Math.max(box[j+3],groups[k+3+j]);
    }
  }
  return {box,groups};
}

export function outside(g,k,p,d){
  return g[k]>p.x+d||g[k+3]<p.x-d||g[k+1]>p.y+d||g[k+4]<p.y-d||g[k+2]>p.z+d||g[k+5]<p.z-d;
}
