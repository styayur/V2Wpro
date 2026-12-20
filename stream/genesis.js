// All lengths are metres unless a multiplier or probability is indicated.
const sky = 'celestial-archipelago', underground = 'luminous-subterra';
export const limits = {
  scale: [.6, 2, 1], relief: [.6, 1.4, 1], valley: [.55, 1.45, 1],
  shafts: [0, 1, .5], forest: [0, 1, .72], settlement: [0, 1, .55],
  links: [0, 1, .5], width: [.8, 1.2, 1],
};
export function controls(theme) {
  if (theme === underground) return ['scale','relief','valley','shafts','forest','width'];
  if (theme === sky) return ['scale','relief','valley','forest','settlement','links','width'];
  if (theme === 'silk-expanse') return ['scale','relief','valley','width'];
  throw RangeError('theme');
}
export function parameters(theme, input = {}) {
  const keys = controls(theme);
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some(k => !keys.includes(k))) throw RangeError('rules');
  return Object.fromEntries(keys.map(k => {
    const [min,max,initial] = limits[k];
    const value = Object.hasOwn(input,k) ? input[k] : initial;
    if (!Number.isFinite(value) || value < min || value > max) throw RangeError(k);
    return [k,value];
  }));
}

// An aligned pair of arcaded lookouts sits on the flat cap, away from the
// main path. Keep foundations in the rock even for the smallest satellite.
export function lookout(m, x, y, z, radius, r, tag) {
  const step = Math.min(6, radius * .23);
  const course = (cx, h, w, d) => [[cx-w,y+h,z-d],[cx+w,y+h,z-d],[cx+w,y+h,z+d],[cx-w,y+h,z+d]];
  m.patch('terrace.'+tag, () => {
    m.loft([course(x,-2,2*step,step),course(x,1.4,2*step,step)],[0xb08169,0xe6bc86]);
    for (let i=-1;i<=1;i++) {
      const cx=x+step*i, h=step*(1.4+1.7*r(3310+tag+i)), w=.42*step;
      const ring=(height,factor)=>course(cx,height,w*factor,step*.73*factor);
      m.loft([ring(1,1),ring(h-2,1),ring(h-.7,.86),ring(h,1.08),ring(h+.45,1.08),ring(h+3,.18)],
        [0xffdea5,0x26555e,0xffbd64,0x59394b,0xca5c47,0xffdb96]);
      m.stats.buildings++;
    }
  });
}

// Trees attach to an actual terrain triangle. No samples on a re-meshed
// well annulus. Steep scree and exposed high ridges suppress colonisation.
export function grove(m, a, b, c, f, x, z, size, density) {
  const slope = Math.max(Math.abs(a.surface-b.surface), Math.abs(a.surface-c.surface));
  if (slope>7 || a.surface>430 || !density) return;
  const u=(a.u+b.u+c.u)/3, v=(a.v+b.v+c.v)/3;
  const wet = f.noise(x+u/size,z+v/size,.63,987);
  const r = f.unit(x,z,Math.round(a.u),Math.round(a.v),8163);
  if (r>=density*wet*.58) return;
  const y=(a.surface+b.surface+c.surface)/3, h=5+12*wet+7*r;
  m.patch('grove.'+a.u+'.'+a.v,()=>{
    m.stone(u,y-1,v,1,1,h*.85,[0x604336,0x715241]);
    for(const k of [0,1]) m.stone(u,y+h*(.25+.27*k),v,h*(.26-.06*k),h*.21,h*.58,
      [0x1f5650,wet>.58?0x449073:0xafaf59],1.1,6);
  });
}
