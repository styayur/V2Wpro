import {tau, mix} from './field.js';
import {tint} from './mesh.js';

export function subterra({m,r,f,region,x,z,basin},center) {
  const cold=tint(0x67558f,0x256f81,region);
  const vein=tint(0x37ffde,0x85dbff,region);
  const amethyst=tint(0xb887ff,0xff9874,region);
  const n=16;
  function ground(i,j,roof) {
    const a=x+i/n,b=z+j/n;
    const h=f.noise(a,b,1.6,443)+.41*f.noise(a,b,.38,92)+.12*f.noise(a,b,.125,93);
    return [220*i/n, roof ? 183+94*h : -46+54*h, 220*j/n];
  }
  // Vault and floor are independent continuous fields. The oculus has a
  // double lip and a second, upper cavern. Both sides are queryable.
  const shaft=r(38)>.54;
  for(const roof of [false,true]) {
    const grid=Array.from({length:n+1},(_,i)=>Array.from({length:n+1},(_,j)=>ground(i,j,roof)));
    for(let i=0;i<n;i++) for(let j=0;j<n;j++) {
      const a=grid[i][j],b=grid[i][j+1],c=grid[i+1][j+1],d=grid[i+1][j];
      const gap=shaft && i>=5 && i<11 && j>=5 && j<11;
      if(roof && gap) {
        const lip=(p,h)=>[110+(p[0]-110)*.83,p[1]+h,110+(p[2]-110)*.83];
        for(const [s,t,on] of [[a,b,i===5],[b,c,j===10],[c,d,i===10],[d,a,j===5]]) if(on) {
          m.quad(s,t,lip(t,16),lip(s,16),0x283857);
          m.quad(lip(s,16),lip(t,16),lip(t,18),lip(s,18),vein,2.2);
          m.quad(lip(s,18),lip(t,18),lip(t,52),lip(s,52),cold);
          m.quad(lip(s,52),lip(t,52),[t[0],t[1]+56,t[2]],[s[0],s[1]+56,s[2]],0x4b627b);
        }
      } else {
        const ore=f.noise(x+i/n,z+j/n,.65,402);
        m.quad(a,b,c,d,ore>.71 ? 0x29647b : cold,.47+.48*r(755+i+17*j));
        if(roof) m.quad(...[a,b,c,d].map(([u,h,v])=>[u,h+56,v]),0x465079);
      }
      if(roof) m.quad(...[a,b,c,d].map(([u,h,v])=>[u,435+h*.28,v]),0x202642);
    }
  }
  // No pillar occupies the central launch or lateral exit volume. A changing
  // number of outcrops rises at the margins, flaring into natural arches.
  // Regionally connected lateral windows. Crystal fans still rise out of
  // the plinths. Their heavy upper roots hang clear of the middle gallery.
  const chamber = f.noise(x+.5,z+.5,3,775);
  for(let j=0;j<4;j++) {
    const k=400+j*61;
    const px=j%2 ? 185 : 35, pz=j<2 ? 38 : 182;
    const s=j%2 ? -1 : 1;
    const radius=14+13*r(k+2);
    const angle=tau*r(k+5);
    if(r(k+3)>.3) {
      const ring=(h,breadth,lean=0)=>Array.from({length:10},(_,i)=>{
        const a=tau*i/10+angle,d=(.8+.2*r(k+12+i))*radius*breadth;
        return [px+d*Math.cos(a)+s*lean,h+7*Math.sin(a),pz+d*Math.sin(a)];
      });
      if(!basin.port && chamber+.46*r(k+41)>.48) {
        const foot=72+25*r(k+44), pendant=184+22*r(k+45);
        m.loft([ring(-52,1.2),ring(30,1.28),ring(foot-19,1),ring(foot-16,.93),ring(foot,.36,6)],
          [0x182343,cold,vein,0x33476c]);
        m.loft([ring(pendant,.28,9),ring(pendant+17,.83,12),ring(pendant+20,.9,13),
          ring(245,1.28,21),ring(340,1.3,32)],[amethyst,vein,0x273250,cold]);
      } else if(basin.port) {
        // Split the column into a stalagmite and its pendant counterpart.
        // The middle opening is shared by the entire cavern, including free
        // turns across both seams. Both ends still participate in the BVH.
        m.loft([ring(-52,1.2),ring(32,1.2),ring(39,.95),ring(55,.38)],[cold,vein,0x485476]);
        m.loft([ring(160,.18),ring(171,.85),ring(175,1),ring(260,1.24),ring(340,1.23)],
          [amethyst,vein,0x454065,cold]);
      } else m.loft([ring(-52,1.2),ring(30,1.28),ring(57,.94),ring(59,.95),ring(102,.81,3),
        ring(119,.78,8),ring(122,.79,9),ring(151,1,18),ring(184,1.30,49),ring(340,1.32,51)],
        [0x182343,cold,vein,0x233351,0x33476c,amethyst,0x273250,cold,0x212b47]);
      m.stats.buildings++;
    }
    for(let i=0;i<8;i++) {
      const a=i*tau/8;
      const h=basin.port ? 25+30*r(k+22+i) : 37+75*r(k+22+i);
      const u=px+Math.cos(a)*19,v=pz+Math.sin(a)*19;
      m.stone(u,-19,v,4,5,h+26,[0x256489,i%3 ? vein:amethyst],s*h*.115,5,1.85);
      if(i%2) m.stone(u,269,v,9,8,-88+25*r(k+34+i),[cold,0x313452],s*13,5);
    }
  }
  // Paired hanging teeth and luminous mineral arches leave an independent
  // escape volume on both sides of the lower ledge. Vary the vault span
  // through a continuous regional field, keeping at least 48 m overhead.
  for(const side of [-1,1]) {
    const base=side===1 ? 202 : 18;
    const pz=110+50*(r(301+side)-.5);
    const band=(h,t,width)=>Array.from({length:8},(_,i)=>{
      const a=i*tau/8;
      return [base-side*t+width*Math.cos(a),h+6*Math.cos(a),pz+width*.78*Math.sin(a)];
    });
    if(!basin.port && f.unit(x+(side===1?1:0),z,977)>.19) {
      // Both banks of an open boundary carry a low reef and an overhanging
      // rib. Constrict the other crossings with the full stone buttress.
      const heel=73+18*r(310+side), rise=180+18*r(320+side);
      m.loft([band(-47,0,17),band(32,0,17),band(heel-12,8,20),band(heel-9,9,21),band(heel,10,15)],
        [cold,0x454467,vein,0x413c65]);
      m.loft([band(rise,8,10),band(rise+7,16,17),band(rise+11,18,21),
        band(rise+26,39,25),band(216,75,22),band(241,92,17)],[amethyst,vein,cold,0x335471,0x384666]);
    } else if(basin.port) {
      // Ribbed barrel vault with a transverse aperture below the spring line.
      m.loft([band(150,0,8),band(163,4,12),band(171,12,15),band(192,26,19),
        band(198,48,21),band(201,90,20),band(222,96,17)],[amethyst,vein,cold,0x335471,vein,0x384666]);
    } else m.loft([band(-47,0,17),band(32,0,17),band(64,10,20),band(68,11,21),
      band(99,7,14),band(121,10,16),band(134,13,19),band(139,16,21),
      band(176,35,25),band(197,56,25),band(210,87,24),band(230,94,22)],
      [cold,0x454467,vein,0x413c65,cold,0x705779,vein,cold,0x365778,amethyst,0x3b385a]);
    for(let i=0;i<5;i++) {
      const offset=i*7-14;
      const u=base-side*(19+i*1.8);
      m.stone(u,basin.port?-12:52,pz+offset,4,5,29+36*r(352+i+side),[0x269ab9,i%2?amethyst:vein],-side*8,5,2.5);
    }
  }
  // A second, transverse basalt shelf is sectioned into contrasting layers.
  const shelf=Array.from({length:25},(_,i)=>{
    const t=i/24;
    const p=[i*220/24,224+Math.sin(t*Math.PI)**2*(r(365)-.5)*38,
      mix(110+46*(f.unit(x,z,93)-.5),110+46*(f.unit(x+1,z,93)-.5),t)];
    if(i%6===0 && i<24) m.hint(p);
    return {p,w:18+11*Math.sin(t*Math.PI)**2,dx:0,dz:1};
  });
  m.patch('gallery.'+z,()=>m.ribbon(shelf,[[-1,0,cold],[1,0,0x414361],[.93,-5,vein,2.2],
    [.9,-6,0x343757],[.36,-15,0x222743],[-.58,-12,cold],[-.95,-5,vein,1.9],[-1,-4,cold]]));
  return m.finish(shaft?'geode-shaft':chamber>.5?'dripstone-hall':'vault');
}
