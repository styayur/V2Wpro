import {parameters} from './genesis.js';
import {ease, field, size, tau} from './field.js';

// Two systems of erosion meet below the floating causeways. One bank
// belongs to the whole watershed, even when the other tile is absent.
const ramp = x => ease(Math.max(0, Math.min(1, x)));
const band = (x, period) => Math.abs(x - Math.round(x / period) * period);

export function tideway(theme, seed, rules) {
  if (!['celestial-archipelago', 'silk-expanse'].includes(theme) || seed !== (seed >>> 0))
    throw new RangeError('Expected an open-sky theme and uint32 seed');
  const {scale,valley,relief:amplitude}=parameters(theme,rules);
  const silk = theme === 'silk-expanse';
  const f = field(seed);
  const phase = tau * f.unit(2027);
  const reach = (4 + Math.floor(3 * f.unit(2028))) * size;
  const level = silk ? -636 : -538;
  const bend = v => 21 * Math.sin(v / 239 + phase);
  const axis = (lane, v) => 110 + lane * 4 * size + bend(v);
  const height = (x, z) => {
    const u = silk ? z : x, v = silk ? x : z;
    const dx = band(u - axis(0, v), 4 * size);
    const dz = band(v - 110 + 92 * Math.sin(u / 321 + phase), reach);
    const relief = f.noise(x, z, 365*scale, 2029);
    const reef = f.noise(x, z, 86*scale, 2030);
    // Meandering tributaries cut through shelves, never raise the protected channel.
    const stream = Math.abs(f.noise(x,z,214*scale,2031)-.49)*690;
    const confluence = Math.min(dx, dz * (.73 + .53 * relief), 60+stream) / valley;
    const wall = ramp((confluence - 44) / (72 + 93 * reef));
    const shelf = ramp((confluence - 128) / 48);
    const base = level + 26 * Math.sin(v / 362 + phase) + 19 * relief + 7 * reef;
    return base + amplitude*(wall * (94 + 88 * relief + 41 * reef) + 43 * shelf);
  };
  return {height, axis, level, reach};
}

// A folded rock rib is fully owned by one cell. Its feet extend below the
// bed even at an eroded junction. Preserve every facet in the distance mesh.
export function tidalArch({x,z,f,m,r}, silk) {
  const col = silk ? z : x, row = silk ? x : z;
  if (col % 4 || !(row === -3 && col === 0) && r(2041) > .32) return;
  const lane = col / 4;
  const phase = tau * f.unit(2027);
  const center = 110 + 21 * Math.sin((row * size + 110) / 239 + phase);
  const bed = (silk ? -636 : -538) + 26 * Math.sin((row * size + 110) / 362 + phase);
  const depth = 18 + r(2042) * 48;
  const rise = 133 + r(2043) * 47;
  const lean = (r(2044) - .5) * 32;
  const reef = silk ? [0x543657,0xc1757d,0xffbd74,0x7d4a72] : [0x225260,0x449781,0x9bffda,0x466b76];
  const point = (i,k) => {
    const a = Math.PI * i / 20;
    const radial = [59,57,57,60,69,82,82,70][k];
    const along = [-1,-.73,-.67,1,1.09,.72,-.63,-1.12][k];
    const h = [0,3,3,0,15,32,39,14][k];
    const u = center + radial * Math.cos(a) + lean * Math.sin(a);
    const v = 110 + depth * along + 11 * Math.sin(a*3 + phase);
    const y = bed - 28 + (rise + h + 6 * Math.sin(a*5 + phase)) * Math.sin(a);
    return silk ? [v,y,u] : [u,y,v];
  };
  m.patch('tide.' + lane + '.' + row, () => {
    for (let i=0;i<20;i++) for (let k=0;k<8;k++) {
      const l = (k+1)%8;
      const color = k===1 ? 2 : k===5 ? 1 : (i+2*k)%7<3 ? 3 : 0;
      m.quad(point(i,k),point(i,l),point(i+1,l),point(i+1,k),reef[color],k===1?2.2:1);
    }
    for (const i of [0,20]) for (let k=1;k<7;k++)
      m.tri(point(i,0),point(i,k),point(i,k+1),reef[0]);
  });
  m.hint(silk ? [110,bed+54,center] : [center,bed+54,110]);
  m.stats.bridges++;
}
