// Bake spherical relief and directional lighting once, not on every movie frame.
export function randomStream(seed) { let n = seed >>> 0; return () => ((n = Math.imul(n, 1664525) + 1013904223 >>> 0) / 4294967296); }
function hash(x,y,z) { let h=Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(z,69069); h=Math.imul(h^(h>>>13),1274126177); return ((h^(h>>>16))>>>0)/4294967295; }
function noise(x,y,z) { const X=Math.floor(x),Y=Math.floor(y),Z=Math.floor(z); let a=x-X,b=y-Y,c=z-Z; a*=a*(3-2*a); b*=b*(3-2*b); c*=c*(3-2*c); let sum=0; for(let i=0;i<8;i++) sum+=hash(X+(i&1),Y+(i>>1&1),Z+(i>>2))*(i&1?a:1-a)*(i&2?b:1-b)*(i&4?c:1-c); return sum; }
const colors=[[182,127,82],[84,129,169],[158,144,121],[172,102,75],[168,155,117],[91,141,149]];
export function worldSprite(index,seed,light) {
 const sun=index===0,w=sun?192:104, canvas=document.createElement('canvas'); canvas.width=canvas.height=w; const ctx=canvas.getContext('2d'), img=ctx.createImageData(w,w), base=colors[index%colors.length];
 for(let j=0;j<w;j++) for(let i=0;i<w;i++) { const x=(2*i+1)/w-1,y=(2*j+1)/w-1,r=1-x*x-y*y;if(r<=0)continue;const z=Math.sqrt(r), k=4*(j*w+i), n=noise(x*4+seed,y*4,z*4), grain=noise(x*30+seed,y*30,z*30), cloud=noise(x*11+n*3,y*11,z*11);
 const band=Math.sin(y*48+x*3+n*9)*.12+Math.sin(y*97+n*5)*.048, lit=Math.max(0,x*light[0]+y*light[1]+z*light[2]), rim=Math.pow(1-z,3), shade=.065+1.14*Math.pow(lit,.72); const tex=.76+.36*n+.21*cloud+.12*grain+(index%3===1?band:0);
 const fire=n*.46+cloud*.36+grain*.18;for(let c=0;c<3;c++)img.data[k+c]=sun?[255,126+fire*135,32+fire*195][c]*(.83+.17*z):base[c]*tex*shade+rim*(12+56*lit);img.data[k+3]=Math.min(255,r*w*150); }
 ctx.putImageData(img,0,0);return canvas;
}
export function skySprite(rand) {const c=document.createElement('canvas');c.width=810;c.height=1440;const g=c.getContext('2d');g.fillStyle='#03050d';g.fillRect(0,0,c.width,c.height);
 for(let i=0;i<950;i++){const y=rand()*1590-75,x=620-y*.37+(rand()+rand()+rand()-1.5)*265,r=12+rand()*65;const glow=g.createRadialGradient(x,y,0,x,y,r);glow.addColorStop(0,i%4?'rgba(89,115,157,.047)':'rgba(192,143,111,.065)');glow.addColorStop(1,'transparent');g.fillStyle=glow;g.fillRect(x-r,y-r,r*2,r*2);}
 for(let i=0;i<4400;i++){const x=rand()*810,y=rand()*1440,s=rand()**5*1.35+.32;g.fillStyle=`rgba(213,223,241,${.12+rand()*.73})`;g.beginPath();g.arc(x,y,s,0,Math.PI*2);g.fill();}return c;}