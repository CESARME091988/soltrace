import sharp from 'sharp';
import fs from 'node:fs';

const OUT = 'public/blog/follow-the-money';
const E = '#14e8b5', C = '#38bdf8', V = '#9945ff', G = '#f5b942', MUTED = '#64748b';
const S = { x: 878, y: 332, r: 13 };
const LINKS = [
  { x: 1032, y: 186, r: 6, color: E, c1: [938, 306], c2: [996, 216], dur: 6.5 },
  { x: 1092, y: 300, r: 5, color: C, c1: [958, 330], c2: [1030, 312], dur: 8 },
  { x: 1014, y: 470, r: 7, color: V, c1: [952, 372], c2: [982, 442], dur: 7.2 },
  { x: 1152, y: 232, r: 4.5, color: E, c1: [1076, 194], c2: [1122, 210], dur: 9 },
  { x: 1146, y: 404, r: 5, color: G, c1: [1064, 340], c2: [1122, 372], dur: 8.4 },
  { x: 952, y: 548, r: 4.5, color: MUTED, c1: [900, 420], c2: [920, 512], dur: 10 },
];
const curve = l => `M${S.x},${S.y} C${l.c1[0]},${l.c1[1]} ${l.c2[0]},${l.c2[1]} ${l.x},${l.y}`;
const links = LINKS.map(l => `
  <path d="${curve(l)}" fill="none" stroke="${l.color}" stroke-width="7" stroke-opacity="0.09" stroke-linecap="round"/>
  <path d="${curve(l)}" fill="none" stroke="${l.color}" stroke-width="1.3" stroke-opacity="0.28" stroke-linecap="round" ${l.r === 4.5 && l.color === MUTED ? 'stroke-dasharray="3 6"' : ''}/>
  <path d="${curve(l)}" fill="none" stroke="${l.color}" stroke-width="2" stroke-linecap="round" stroke-dasharray="24 600" stroke-dashoffset="300" opacity="0.9"/>`).join('');
const nodes = LINKS.map(l => `
  <circle cx="${l.x}" cy="${l.y}" r="${l.r * 2.8}" fill="${l.color}" opacity="0.08"/>
  <circle cx="${l.x}" cy="${l.y}" r="${l.r}" fill="${l.color}" opacity="0.9"/>
  <circle cx="${l.x}" cy="${l.y}" r="${l.r * 1.9}" fill="none" stroke="${l.color}" stroke-opacity="0.3"/>`).join('');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
    <stop stop-color="#0a101d"/><stop offset="0.55" stop-color="#070a12"/><stop offset="1" stop-color="#05070d"/>
  </linearGradient>
  <radialGradient id="halo"><stop stop-color="#14e8b5" stop-opacity="0.2"/><stop offset="0.55" stop-color="#14e8b5" stop-opacity="0.05"/><stop offset="1" stop-color="#14e8b5" stop-opacity="0"/></radialGradient>
  <radialGradient id="violet"><stop stop-color="#9945ff" stop-opacity="0.2"/><stop offset="1" stop-color="#9945ff" stop-opacity="0"/></radialGradient>
  <pattern id="grid" width="60" height="60" patternUnits="userSpaceOnUse"><path d="M60 0H0V60" fill="none" stroke="#1b2740"/></pattern>
  <linearGradient id="fade" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#000" stop-opacity="0"/><stop offset="0.55" stop-color="#fff"/></linearGradient>
  <mask id="gm"><rect width="1200" height="630" fill="url(#fade)"/></mask>
  <linearGradient id="mark" x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
    <stop stop-color="#1BF3C0"/><stop offset="0.55" stop-color="#38BDF8"/><stop offset="1" stop-color="#9945FF"/>
  </linearGradient>
</defs>
<rect width="1200" height="630" fill="url(#bg)"/>
<rect width="1200" height="630" fill="url(#grid)" opacity="0.28" mask="url(#gm)"/>
<ellipse cx="930" cy="330" rx="420" ry="330" fill="url(#halo)"/>
<ellipse cx="1150" cy="450" rx="240" ry="220" fill="url(#violet)"/>
${links}
${nodes}
<circle cx="${S.x}" cy="${S.y}" r="56" fill="url(#halo)"/>
<circle cx="${S.x}" cy="${S.y}" r="32" fill="none" stroke="#14e8b5" stroke-opacity="0.34"/>
<circle cx="${S.x}" cy="${S.y}" r="${S.r}" fill="#14e8b5"/>
<circle cx="${S.x}" cy="${S.y}" r="${S.r + 7}" fill="none" stroke="#14e8b5" stroke-opacity="0.5" stroke-width="1.3"/>
<rect x="0.5" y="0.5" width="1199" height="629" fill="none" stroke="#263449" stroke-opacity="0.7"/>
<g transform="translate(72,78) scale(1.15)">
  <path d="M16 2.6 27.3 9v14L16 29.4 4.7 23V9L16 2.6Z" fill="none" stroke="url(#mark)" stroke-width="1.6" stroke-linejoin="round"/>
  <path d="M11 12.6 16 9.8l5 2.8v5.6l-5 2.8-5-2.8v-5.6Z" fill="url(#mark)" fill-opacity="0.16" stroke="url(#mark)" stroke-width="1.2" stroke-linejoin="round"/>
  <circle cx="16" cy="15.4" r="1.9" fill="#14E8B5"/>
</g>
<text x="128" y="110" font-family="Inter" font-size="19" font-weight="700" letter-spacing="7.5" fill="#eef4fa">SOLTRACE</text>
<text x="72" y="196" font-family="Inter" font-size="12.5" font-weight="500" letter-spacing="3.4" fill="#7f93a8">ENGINEERING · 18 DECEMBER 2026</text>
<text x="72" y="306" font-family="Inter" font-size="84" font-weight="700" letter-spacing="-2.4" fill="#ffffff">Follow the Money</text>
<text x="72" y="372" font-family="Inter" font-size="23" font-weight="500" fill="#aab6c8">Historical prices.<tspan fill="#14e8b5">  ·  </tspan>Onchain evidence.<tspan fill="#14e8b5">  ·  </tspan>Clearer investigations.</text>
<rect x="72" y="430" width="72" height="2" rx="1" fill="#14e8b5" opacity="0.55"/>
<text x="72" y="470" font-family="Inter" font-size="15" font-weight="500" fill="#8fa0b5">How Solana transaction history becomes an investigation.</text>
<text x="72" y="562" font-family="Inter" font-size="13" font-weight="500" letter-spacing="1.6" fill="#6f8296">SOL-TRACE.APP</text>
</svg>`;

fs.writeFileSync(`${OUT}/soltrace-cover-1200x630.svg`, svg);
const png = await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
fs.writeFileSync(`${OUT}/soltrace-cover-1200x630.png`, png);
const meta = await sharp(png).metadata();
console.log('png', meta.width + 'x' + meta.height, (png.length / 1024).toFixed(1) + ' KB');
