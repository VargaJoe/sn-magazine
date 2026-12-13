// Original vector landscapes, generated deterministically for the five sample articles.
const palettes = {
  river: ['#9fc9bd', '#ffdda2', '#f3a570', '#cd7752', '#7d8880', '#3d7771', '#185750', '#0a3436'],
  ridge: ['#86afc8', '#ffdebe', '#eba892', '#be7774', '#856f80', '#556183', '#254762', '#15293d'],
  tower: ['#ffb070', '#fbd9a3', '#ee8568', '#cb624d', '#93707a', '#587b85', '#345861', '#19383d'],
  lake: ['#83a3c4', '#f7d8af', '#ed9981', '#b77682', '#796788', '#645483', '#36436a', '#25294d'],
  forest: ['#b2cec1', '#fbe8b6', '#dabb89', '#a8ad72', '#718462', '#417460', '#185647', '#102f2d'],
};

function draw(name) {
  const c = palettes[name];
  const river = name === 'river', tower = name === 'tower', lake = name === 'lake', ridge = name === 'ridge';
  let seed = 907 * name.length;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const repeat = (size, fn) => Array.from({ length: size }, (_, i) => fn(i)).join('');
  const sx = river ? 1110 : tower ? 555 : 970;
  const sy = river ? 265 : 243;
  const parts = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 800" width="1600" height="800">
  <defs>
    <linearGradient id="sky" x2="0" y2="1"><stop stop-color="${c[0]}"/><stop offset=".42" stop-color="${c[1]}"/><stop offset=".68" stop-color="${c[2]}"/></linearGradient>
    <linearGradient id="water" x2=".8" y2=".6"><stop stop-color="${c[5]}"/><stop offset=".45" stop-color="${c[1]}"/><stop offset=".7" stop-color="${c[2]}"/><stop offset="1" stop-color="${c[4]}"/></linearGradient>
    <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".67" numOctaves="3" stitchTiles="stitch"/></filter>
    <path id="pine" d="M0 0l-8 26 4-2-12 21 9-4-16 29 11-4-17 26 26-3v11h6V89l26 3-17-26 11 4L7 41l9 4L4 24l4 2z"/>
  </defs>
  <rect width="1600" height="800" fill="url(#sky)"/>
  <circle cx="${sx}" cy="${sy}" r="94" fill="#fff3c8"/>`];
  parts.push(repeat(18, () => {
    const x = Math.floor(random()*1700)-120, y = Math.floor(82+random()*210);
    return `<path fill="#fff5da" opacity=".32" d="M${x} ${y}q115 -7 202 0l-97 3z"/>`;
  }));
  function hill(color, base, left, right, phase, scale, trees = 0) {
    const y = x => Math.round(base + Math.sin(x/182+phase)*scale + Math.cos(x/87+phase)*scale*.4
      -left*Math.max(0, 1-x/790) - right*Math.max(0,(x-870)/730));
    const points = repeat(201, i => ` ${i*8} ${y(i*8)+Math.floor(random()*6)}`);
    parts.push(`<path fill="${color}" d="M0 800L${points}V800Z"/>`);
    if (trees) parts.push(`<g fill="${color}">` + repeat(150, i => {
      const x = Math.round(i*10.8), h = Math.round(trees*(.13+random()*.95));
      return `<use href="#pine" transform="translate(${x} ${y(x)-h+9}) scale(${h/100})"/>`;
    }) + '</g>');
  }
  hill(c[3], 342, 96, 38, .4, 33);
  hill(c[4], 396, 95, 78, 4, 38);
  if (ridge) parts.push(`<path fill="${c[5]}" d="M0 610L480 295l110 42 204-206 54 62 45-18 126 124 69-16 228 154 284-53V800H0Z"/>
    <path fill="#ffe1c1" d="M480 295l110 42 204-206-43 110-24-9-147 157zm368-102 45-18 126 124-96-41-37-52-28 42-64-117z"/> `);
  if (lake || tower || river) {
    parts.push(`<rect y="416" width="1600" height="384" fill="url(#water)"/>`);
    parts.push(repeat(115, () => `<rect x="${Math.floor(random()*1550)}" y="${Math.floor(418+random()*340)}" width="${Math.floor(23+random()*141)}" height="2" fill="#fff2c0" opacity=".38"/>`));
  }
  if (river) {
    parts.push(`<path fill="${c[5]}" d="M0 216Q379 366 777 382T1139 419C975 435 692 428 761 456C816 476 1046 471 1137 514C1274 581 1038 645 656 800H0Z"/>
    <path fill="${c[6]}" d="M1600 308Q1449 395 1121 422C1000 432 742 438 816 451C942 472 1295 475 1314 553C1328 632 1159 729 1012 800H1600Z"/>
    <path fill="${c[6]}" d="M0 273Q215 230 540 421C700 501 1053 479 955 563L371 800H0Z"/>
    <g fill="#f1d09e">` + repeat(18, i => `<rect x="${1160+i*13}" y="${431+Math.round(random()*8)}" width="8" height="5"/>`) + '</g>');
  } else if (!lake && !tower) {
    hill(c[5], 505, 100, 145, .5, 65, 27);
    hill(c[6], 600, 161, 98, 3, 70, 50);
  }
  if (tower) parts.push(`<path fill="${c[6]}" d="M740 555L934 463l113-12 330-85 223 73V800H640Z"/>
    <path fill="#ffedc5" d="M962 460l22-216h44l18 216z"/><path fill="#d77d59" d="M1010 460l-1-216h19l18 216z"/>
    <path fill="#a94732" d="M978 291h55l4 48h-64zM970 373h69l4 44h-78z"/>
    <path fill="${c[7]}" d="M964 251h83v-13h-83zM983 238v-38h44v38h-6v-32h-32v32zM972 201l34-29 33 29zM994 360h10v-16h-10z"/>`);
  if (lake) parts.push(`<path fill="${c[7]}" d="M721 580h185l-24 19H759z"/><path fill="#ffe1aa" d="M808 564V426l-65 138zM817 564V450l57 114z"/>`);
  hill(c[7], river ? 861 : 817, river ? 480 : 235, 181, 2.4, 37, river ? 83 : 102);
  parts.push(repeat(6,i => `<path d="M${sx-245+i*32} ${Math.round(sy-76+Math.sin(i)*17)}q10 -4 16 6q6 -13 18 -12q-10 3-17 18q-8-12-17-12" fill="${c[7]}"/>`));
  parts.push('<rect width="100%" height="100%" filter="url(#grain)" opacity=".15" style="mix-blend-mode:multiply"/></svg>');
  return parts.join('\n');
}
module.exports = { draw };
