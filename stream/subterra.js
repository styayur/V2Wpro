import {karst} from './karst.js';
import {tau, mix} from './field.js';
import {tint} from './mesh.js';

export function subterra({m,r,f,region,x,z,basin,station,outlook,settings},center) {
  const cold=tint(0x67558f,0x256f81,region);
  const vein=tint(0x55bfae,0x85b6ce,region);
  const amethyst=tint(0xb08cc6,0xe7997b,region);
  const {shaft,wide,sample}=karst({f,x,z,r,basin,m,settings,outlook});
  const chamber = f.noise(x+.5,z+.5,3,775);
  if(!outlook){
    const anchor=(u,v)=>sample(u,v).vault+18;
    // Massive transverse ribs join bedrock and roof at the watershed.
    // Both bores follow the neighbouring ledges. Erosion opens a low
    // through-route north/south and a much higher lateral gallery.
    for(const across of [false,true]){
      // A turning aircraft crosses the rib near its outer rim, far from the
      // central bore. In transfer basins split the rib into floor and roof
      // teeth, leaving the entire release band clear on both tile owners.
      if (basin.port) {
        for (let i=0;i<6;i++) {
          const u=20+36*i;
          const px=across?16:u, pz=across?u:16;
          const roof=anchor(px,pz);
          m.stone(px,-52,pz,10,10,103+12*r(905+i),[cold,vein]);
          m.stone(px,roof,pz,10,10,176+14*r(915+i)-roof,[amethyst,cold]);
        }
        continue;
      }
      const side=across?1:0;
      const p=station(.075);
      const mid=across?110+46*(f.unit(x,z,93)-.5):p[0];
      const centerY=across?155:basin.port||Math.abs(basin.dx)<=1&&basin.dz>=-3&&basin.dz<0?128:p[1]+8;
      const half=across?48:33+r(734)*12;
      const rise=across?86:centerY===128?76:47+16*r(735);
      const at=(u,v,w)=>across?[w,v,u]:[u,v,w];
      const rim=[];
      for(let i=0;i<32;i++){
        const a=tau*i/32, c=Math.cos(a), s=Math.sin(a);
        const t=Math.max(Math.abs(c),Math.abs(s));
        const u=110+109.94*c/t;
        const depth=16+2.2*Math.sin(3*a+r(801+side));
        const scale=1+.065*Math.sin(3*a+r(813+side)*tau)+.035*Math.cos(7*a);
        const h=anchor(across?depth:u,across?u:depth);
        const v=(h-55)*.5+(h+55)*.5*s/t;
        const contour=(radius,d)=>at(mid+half*radius*scale*c,centerY+rise*radius*scale*s,d);
        rim.push([at(u,v,depth-10),contour(1.28,depth-11),contour(1.04,depth-7),
          contour(1,depth+2),contour(1.12,depth+8),at(u,v,depth+11)]);
      }
      const rock=[0x263447,0x475163,0x735c66,0x54475e,0x2e3d53,0x374057];
      for(let i=0;i<rim.length;i++)for(let j=0;j<6;j++){
        const a=rim[i],b=rim[(i+1)%rim.length],k=(j+1)%6;
        m.quad(a[j],b[j],b[k],a[k],rock[j],.86+.14*r(982+i));
      }
    }
    // No pillar occupies the central launch or lateral exit volume. A changing
    // number of outcrops rises at the margins, flaring into natural arches.
    // Regionally connected lateral windows. Crystal fans still rise out of
    // the plinths. Their heavy upper roots hang clear of the middle gallery.
    for(let j=0;j<4;j++) {
      const k=400+j*61;
      const px=j%2 ? 185 : 35, pz=j<2 ? 38 : 182;
      const s=j%2 ? -1 : 1;
      const radius=13+11*r(k+2);
      const angle=tau*r(k+5);
      if(r(k+3)>.3) {
        const ring=(h,breadth,lean=0)=>Array.from({length:10},(_,i)=>{
          const a=tau*i/10+angle,d=(.8+.2*r(k+12+i))*radius*breadth;
          return [px+d*Math.cos(a)+s*lean,h+7*Math.sin(a),pz+d*Math.sin(a)];
        });
        if(!basin.port && (shaft || chamber+.46*r(k+41)>.48)) {
          const foot=65+22*r(k+44), pendant=196+28*r(k+45);
          m.loft([ring(-52,1.2),ring(30,1.28),ring(foot-19,1),ring(foot-16,.93),ring(foot,.36,6)],
            [0x182343,cold,vein,0x33476c]);
          m.loft([ring(pendant,.28,9),ring(pendant+17,.83,12),ring(pendant+20,.9,13),
            ring(245,1.28,21),ring(anchor(px+s*14,pz),1.14,14)],[amethyst,vein,0x273250,cold]);
        } else if(basin.port) {
          // Split the column into a stalagmite and its pendant counterpart.
          // The middle opening is shared by the entire cavern, including free
          // turns across both seams. Both ends still participate in the BVH.
          m.loft([ring(-52,1.2),ring(32,1.2),ring(39,.95),ring(55,.38)],[cold,vein,0x485476]);
          m.loft([ring(160,.18),ring(171,.85),ring(175,1),ring(253,1.24),ring(anchor(px,pz),1.23)],
            [amethyst,vein,0x454065,cold]);
        } else m.loft([ring(-52,1.2),ring(30,1.28),ring(57,.94),ring(59,.95),ring(102,.81,3),
          ring(119,.78,8),ring(122,.79,9),ring(151,1,14),ring(184,1.16,27),ring(anchor(px+s*13,pz),1.18,13)],
          [0x182343,cold,vein,0x233351,0x33476c,amethyst,0x273250,cold,0x212b47]);
        m.stats.buildings++;
      }
      for(let i=0;i<8;i++) {
        const a=i*tau/8;
        const h=basin.port ? 25+30*r(k+22+i) : 36+52*r(k+22+i);
        const u=px+Math.cos(a)*19,v=pz+Math.sin(a)*19;
        m.stone(u,-51,v,4,5,h+58,[0x256489,i%3 ? vein:amethyst],s*h*.115,5,1.18);
        if(i%2) m.stone(u,anchor(u,v),v,8,7,213+27*r(k+34+i)-anchor(u,v),[cold,amethyst],s*7,5);
      }
    }
    // Paired hanging teeth and luminous mineral arches leave an independent
    // escape volume on both sides of the lower ledge. Vary the vault span
    // through a continuous regional field, keeping at least 48 m overhead.
    for(const side of [-1,1]) {
      const base=side===1 ? 202 : 18;
      const pz=110+(shaft?22:50)*(r(301+side)-.5);
      const band=(h,t,width)=>Array.from({length:8},(_,i)=>{
        const a=i*tau/8;
        return [base-side*t+width*Math.cos(a),h+6*Math.cos(a),pz+width*.78*Math.sin(a)];
      });
      if(!basin.port && f.unit(x+(side===1?1:0),z,977)>.19) {
        // Both banks of an open boundary carry a low reef and an overhanging
        // rib. Constrict the other crossings with the full stone buttress.
        const heel=68+18*r(310+side), rise=177+12*r(320+side);
        m.loft([band(-47,0,17),band(32,0,17),band(heel-12,8,20),band(heel-9,9,21),band(heel,10,15)],
          [cold,0x454467,vein,0x413c65]);
        m.loft([band(rise,8,10),band(rise+7,16,17),band(rise+11,18,21),
          band(rise+26,26,19),band(219,32,15),band(224,35,13),band(anchor(base-side*12,pz),12,16)],[amethyst,vein,cold,0x335471,0x384666]);
      } else if(basin.port) {
        // Ribbed barrel vault with a transverse aperture below the spring line.
        m.loft([band(162,0,8),band(169,4,12),band(173,12,15),band(192,22,17),
          band(198,29,16),band(212,33,14),band(221,36,12),band(anchor(base-side*13,pz),13,18)],[amethyst,vein,cold,0x335471,vein,0x384666]);
      } else m.loft([band(-47,0,17),band(32,0,17),band(64,10,20),band(68,11,21),
        band(99,7,14),band(121,10,16),band(134,13,19),band(139,16,21),
        band(176,28,22),band(197,32,22),band(210,38,19),band(222,41,14),band(anchor(base-side*14,pz),14,16)],
        [cold,0x454467,vein,0x413c65,cold,0x705779,vein,cold,0x365778,amethyst,0x3b385a]);
      for(let i=0;i<5;i++) {
        const offset=i*7-14;
        const u=base-side*(19+i*1.8);
        m.stone(u,-50,pz+offset,4,5,(basin.port?70:120)+24*r(352+i+side),[0x269ab9,i%2?amethyst:vein],-side*8,5,1.26);
      }
    }
    // Basalt abutments meet the underside of the lower traverse. They
    // straddle a deep channel that can be flown below the deck.
    for(const side of [-1,1]){
      const u=center[0]+side*16;
      const pier=(y,w,d)=>[[u-w,y,98-d],[u+w,y,98-d],[u+w,y,122+d],[u-w,y,122+d]];
      const h=center[1]-(basin.port?2:10);
      m.loft([pier(-54,8,6),pier(h-17,4,0),pier(h-5,8,2),pier(h,9,2)],
        [0x223849,0x425975,0x517477]);
    }
  }
  // A second, transverse basalt shelf is sectioned into contrasting layers.
  const shelf=Array.from({length:25},(_,i)=>{
    const t=i/24;
    const p=[i*220/24,219+Math.sin(t*Math.PI)**2*(r(365)-.5)*18,
      mix(110+46*(f.unit(x,z,93)-.5),110+46*(f.unit(x+1,z,93)-.5),t)];
    if(i%6===0 && i<24 && (!shaft || i!==12)) m.hint(p);
    return {p,w:18+11*Math.sin(t*Math.PI)**2,dx:0,dz:1};
  });
  // End both ledges at the well. A continuous slab here blocks a climb
  // through the very opening lit by the amber rim.
  const lip=[[-1,0,cold],[1,0,0x414361],[.93,-5,vein,2.2],
    [.9,-6,0x343757],[.36,-15,0x222743],[-.58,-12,cold],[-.95,-5,vein,1.9],[-1,-4,cold]];
  m.patch('gallery.'+z,()=>{
    if(!shaft) return m.ribbon(shelf,lip);
    const edge=wide?6:7;
    for(const arm of [shelf.slice(0,edge+1),shelf.slice(-edge-1).reverse()]) {
      m.ribbon(arm,lip,{color:0xffbd63,light:2.2});
    }
  });
  return m.finish(shaft?(wide?'amber-well':'geode-shaft'):chamber>.5?'dripstone-hall':'vault');
}

