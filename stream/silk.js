import {tau,ease,mix,spine} from './field.js';
import {tint} from './mesh.js';

export function silk({x,z,m,r,f,region,station,basin}) {
  const ink=tint(0x583579,0x1c3c70,region);
  const coral=tint(0xff627b,0xff9e62,region);
  const pearl=tint(0xffccbc,0x6de6e5,region);
  const profile=(face,welt,edge)=>[
    [-1,-.8,edge,1.85],[-.971,-.45,ink],[-.933,-.34,welt,1.35],
    [-.9,-.3,face],[-.71,-.1,tint(face,welt,.24)],[-.69,-.1,face],
    [-.055,0,tint(face,welt,.45)],[.055,0,face],[.69,-.1,tint(face,welt,.24)],
    [.71,-.1,face],[.9,-.3,welt,1.35],[.933,-.34,ink],[.971,-.45,edge,1.85],
    [1,-.8,welt],[.97,-1.55,ink],[0,-2.5,ink],[-.97,-1.55,welt],
  ];
  const azure=profile(tint(0x4f67aa,0x459eba,region),0x99fffd,0xffd99d);
  const rose=profile(coral,0xffedc9,0xff527e);
  const width=k=>21+12*f.unit(x,k,222);
  const rows=Array.from({length:49},(_,i)=>{
    const t=i/48,p=station(t),u=ease(t);
    if(i%8===0 && i!==48) m.hint(p,i?'route':'socket');
    return {p,w:mix(width(z),width(z+1),u)+8*Math.sin(t*Math.PI)**2,
      bank:basin.port?0:(r(10)-.5)*13*Math.sin(t*tau)*Math.sin(t*Math.PI)};
  });
  m.patch('warp.'+x,()=>m.ribbon(rows,azure));

  // A second continuous family runs across the first. Some passages fold
  // down to a nearly tangent shared apron, others remain high or dive under.
  const over=f.unit(z,883)>.43 ? 1 : -1;
  // A climbing departure crosses the following tile before its first turn.
  // Protect both edge owners of that climb and keep a weft from diving into it.
  const apron=b=>b.port || (Math.abs(b.dx)<=1 && b.dz===-1);
  const level=k=>{
    const transfer=[f.basin(k-1,z),f.basin(k,z)].find(apron);
    if (transfer) return transfer.level + over*(transfer.port?122:154);
    return (spine(f,k-1,z,.5,true)[1]+spine(f,k,z,.5,true)[1])/2+over*(85+30*f.unit(k,z,8));
  };
  const bow=k=>110+(f.unit(k,z,69)-.5)*87;
  // Rising wefts must stay above the entire capture volume. Only a weft
  // approaching from below can merge into the flight side of the warp.
  const merge=!apron(basin) && over<0 && r(21)>.38;
  const cross=Array.from({length:49},(_,i)=>{
    const t=i/48,u=ease(t), a=Math.sin(t*Math.PI)**2;
    const y=mix(level(x),level(x+1),u);
    const p=[t*220,merge?mix(y,station(.5)[1]-3,a):y+over*a*(r(61)-.5)*31,
      mix(bow(x),bow(x+1),u)+a*(r(51)-.5)*75];
    if(i%8===0 && i!==48) m.hint(p,i?'route':'socket');
    return {p,w:17+9*a,dx:0,dz:1,bank:merge ? 0 : Math.sin(t*tau)*a*13};
  });
  m.patch('weft.'+z,()=>m.ribbon(cross,rose));
  // A helical return lives entirely on the unoccupied side of the weave.
  // The tails flare for re-entry. A full turn preserves 66 m of vertical pitch.
  const spiral=basin.port || r(67)>.57;
  if(spiral) {
    const center=station(.5), radius=63+14*r(66);
    const turns=1.18+r(94)*.55;
    const curl=Array.from({length:97},(_,i)=>{
      const t=i/96,a=r(93)*tau+t*turns*tau;
      const dx=Math.cos(a),dz=Math.sin(a), w=13+5*Math.cos(t*tau);
      const p=[110+radius*dx,(basin.port?basin.level:center[1])-over*((basin.port?96:65)+66*t*turns),110+radius*dz];
      if(i%12===0) m.hint(p);
      return {p,w,bank:-over*3,dx,dz};
    });
    m.patch('coil.'+x+'.'+z,()=>m.ribbon(curl,profile(pearl,coral,0xffefd5),true));
  } else {
    // Two branches sweep out of one selvage and return to the same sheet.
    // Their centre lines are furthest apart through the middle of the valley.
    const side=r(8)>.5 ? 1 : -1;
    const split=Array.from({length:41},(_,i)=>{
      const t=i/40, a=Math.sin(t*Math.PI)**2, p=station(t);
      p[0]=mix(p[0]+side*10,110+side*86,a);
      p[1]-=3+a*(34+22*r(45));
      if(i%8===4) m.hint(p);
      return {p,w:7+8*a,bank:-4*a};
    });
    // Tails terminate inside their parent, never against the neighbour's face.
    split[0].p[2]=1; split[40].p[2]=219;
    m.patch('loop.'+x+'.'+z,()=>m.ribbon(split,profile(pearl,ink,coral),true));
  }
  return m.finish((merge?'confluence':'overpass')+(spiral?'-coil':'-fan'));
}
