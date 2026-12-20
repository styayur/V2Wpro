import {lookout} from './genesis.js';
import {tau} from './field.js';
import {tint} from './mesh.js';

// The same radial profile generates a weathered tabletop, its basalt strata
// and its keel. All rock, leaf fans and beacon arches are real triangles.
export function archipelago({m,r,region,basin,f,x,z,station,outlook,settings,replay},[cx,cy,cz]) {
  const forest=region>.49;
  const moss=tint(0x91c987,0x30aa91,region);
  const bloom=forest ? 0xff8b60 : 0xffb7cb;
  const crust=[0x42385c,0x5c546e,0x85646b,0xba8468,0xeabaa0,moss];
  function island(tag,px,y,pz,radius,depth,aspect) {
    const count=13;
    const shape=Array.from({length:count},(_,i)=>.81+.19*r(tag+i));
    const eroded=.42+.18*r(tag+70);
    const ring=(s,h,twist=0,noise=0)=>shape.map((d,i)=>{
      const a=tau*i/count+twist;
      return [px+Math.cos(a)*radius*s*d+twist*radius*.38,
        y+h+noise*r(tag+20+i),pz+Math.sin(a)*radius*s*d*aspect];
    });
    m.patch('island.'+tag,()=>m.loft([ring(.08,-depth,.53),ring(eroded,-depth*.55,.34,3),
      ring(.82,-depth*.34,.15,4),ring(.97,-depth*.19,.08,2),
      ring(1,-depth*.12,0,1),ring(.96,-1.2),ring(.9,0)],crust));
    for(let i=0;i<6;i++) {
      const a=tau*i/6;
      m.stone(px+radius*.54*Math.sin(a),y-depth*.18,pz+radius*.54*aspect*Math.cos(a),
        radius*.16,radius*.13,-depth*(.26+.57*r(tag+i+43)),[0x685573,0x393556],-depth*.08,5);
    }
    m.stats.islands++;
    m.hint([px,y,pz],'surface');
  }
  function tree(px,y,pz,s,k) {
    if(outlook || r(k+1612)>Math.min(1,settings.forest*(.65+region)))return;
    const drift=s*(r(k)-.48);
    const blossom=tint(bloom,0xffda8d,r(k+197));
    m.patch('crown.'+k,()=>{
    m.stone(px,y-.6,pz,.16*s,.18*s,s*1.2,[0x50364a,0x744859],drift,5);
    for(let i=0;i<3;i++) {
      const t=.51+.23*i;
      m.stone(px+drift*t+(i-1)*s*.25,y+t*s,pz,.69*s,.52*s,.45*s,
        [i===0?0x176965:0x428575,i===2 ? blossom : moss],.28*s,7);
    }
    });
  }
  function crown(px,y,pz,h) {
    if(outlook)return;
    // Split solar orrery with an open centre and two tapered buttresses.
    const a=h*.36;
    const point=(i,d,w)=>[px+Math.cos(i*tau/28)*d,y+a+Math.sin(i*tau/28)*d,pz+w];
    for(let i=0;i<28;i++) {
      const d=a*1.085;
      for(const w of [-1.8,1.8]) m.quad(point(i,a,w),point(i+1,a,w),point(i+1,d,w),point(i,d,w),0xffaf4c,1.6);
      for(const q of [a,d]) m.quad(point(i,q,-1.8),point(i,q,1.8),point(i+1,q,1.8),point(i+1,q,-1.8),0xac5745);
    }
    for(const s of [-1,1]) m.stone(px+s*.7*a,y-3,pz,4,6,h*(s===1?1:.63),
      [0xffebc0,0xf77740],s*4,5);
    m.stats.buildings++;
  }

  const upland=f.noise(x+.5,z+.5,2.8,782);
  const terrace=!basin.port && upland>.57, needle=!basin.port && upland<.39;
  const span=terrace ? 76+7*r(3) : needle ? 42+6*r(3) : 63+9*r(3);
  // Seat the mesa below the lowest part of the sloping causeway.
  // A raised tabletop used to steal contact and drop the pilot over
  // its far cliff where the descending road emerged from inside the rock.
  const reach=span*(needle?1.62:terrace?.66:.81);
  const base=Math.min(...Array.from({length:17},(_,i)=>station(.5+(i/8-1)*reach/220)[1]))-(basin.port?6:3);
  if(cy-base>4.4){
    const plinth=(y,w,d)=>[[cx-w,y,110-d],[cx+w,y,110-d],[cx+w,y,110+d],[cx-w,y,110+d]];
    m.loft([plinth(base-2,16,14),plinth(cy-5,10,10),plinth(cy-3,13,12)],[0x685573,0xad8665]);
  }
  island(210,cx,base,cz,span,needle?114+48*r(1):42+52*r(1),needle?1.62:terrace?.66:.81);
  // Keep the launch and lateral escape tubes free. Smaller islands are
  // separated in height as well as in plan from the bridge interchange.
  for(const s of [-1,1]) {
    // Keep planting outside the path and the transfer strip. Understorey
    // follows windward moisture. Position and scale differ on the two banks.
    if(!needle)for(const i of [-1,1]){
      const id=1400+100*s+10*i;
      const x0=cx+s*span*.49, z0=cz+i*19;
      // A lateral turn off the launch ridge travels at about deck + 6 m.
      // Keep crowns on the transfer mesa below deck + 1.8 m. The upper
      // fan reaches (0.51 + 2*0.23 + 0.45) times the sapling size.
      const cap=basin.port&&replay!=='0.8.0'?(cy+1.8-base)/1.42:Infinity;
      tree(x0,base,z0,Math.min(cap,6+6*r(id)),id);
      if(!basin.port || r(id+1)>.45)for(let j=1;j<=3;j++){
        tree(x0+s*(j%2?3:-4),base,z0+i*(j*2-3),1.9+2.4*r(id+j),id+j);
      }
    }
    const k=s===1?400:500;
    const radius=20+17*r(k+70), px=s===1 ? 177 : 43;
    const pz=r(k+73)>.5 ? 46:174;
    const y=basin.port ? basin.level+(r(k+75)>.5?1:-1)*(143+38*r(k+68)) : cy+(r(k+75)>.45?1:-1)*(36+88*r(k+68));
    island(k,px,y,pz,radius,31+55*r(k+71),.97);
    if(!basin.port && y>cy+50 && r(k+601)<settings.settlement) lookout(m,px,y,pz,radius,r,k);
    else if(r(k+74)>.86) crown(px,y,pz,35+45*r(k+82));
    else if(r(k+74)>.51) {
      // Striated basalt needles and a hanging garden break up the skyline.
      for(let j=0;j<5;j++) {
        const h=18+72*r(k+93+j);
        m.stone(px+(j-2)*Math.min(radius*.21,6),y-2,pz+(j%2)*Math.min(8,radius*.25),6+4*r(k+94+j),9,h,
          [j%2?0x547980:0x51716f,0xe1d3b0],-s*h*.12,7);
        tree(px+(j-2)*Math.min(radius*.21,6)-s*h*.12,y+h-2,pz+(j%2)*Math.min(8,radius*.25),h*.11,k+99+j);
      }
    }
    else for(let j=0;j<(forest?6:3);j++) {
      const a=tau*r(k+82+j);
      tree(px+Math.sin(a)*radius*.48,y,pz+Math.cos(a)*radius*.48,5+12*r(k+91+j),k+81+j);
    }
    if(r(k+66)>.25) island(k+320,px+s*13,basin.port ? basin.level+92*(s>0?1:-1) : cy+136*r(k+62)-60,220-pz,11+12*r(k+64),30,.88);
    // Two offset stepping stones form a descending diagonal under the
    // shoulder of a mesa. The final approach is open on the seaward side.
    if(terrace && s===(r(71)<.5?1:-1)) {
      const end=pz===46?1:-1;
      island(k+810,110+s*49,base-19,110+end*64,21,30,.83);
      island(k+920,110+s*76,base-43,110+end*85,18,46,1.08);
    }
  }
  const high=r(46)>(needle?.55:.77);
  if(high) {
    const y=(basin.port ? basin.level : cy)+145+74*r(59);
    island(1070,100,y,106,67,71,needle?1.26:.8);
    if(r(110)>.5) crown(100,y,106,64);
    else for(let j=0;j<8;j++) tree(72+j*7,y,106+23*Math.sin(j),16+16*r(700+j),730+j);
  }
  if(!basin.port && (high || r(5011)>.79)) {
    // Visible from above the cloud deck as a second place to land, with
    // a low silhouette at the approach and a sun gate on the far lip.
    const y=cy+244+150*upland, px=63+94*r(5012);
    island(5100,px,y,106,48,72,1.43);
    crown(px,y,82,54);
  }
  return m.finish(terrace?'falling-steps':needle?(high?'sky-spires':'basalt-keels'):forest?'cloud-orchard':'sun-reefs');
}
