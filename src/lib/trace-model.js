const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function validWallet(s){if(typeof s!=='string'||s.length<32||s.length>44)return false;let n=0n;for(const c of s){const d=alphabet.indexOf(c);if(d<0)return false;n=n*58n+BigInt(d)}return (s.match(/^1*/)[0].length+(n?Math.ceil(n.toString(16).length/2):0))===32}
export const short=s=>s.length>15?s.slice(0,5)+'…'+s.slice(-5):s;
const tokenSymbols={EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v:'USDC',Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB:'USDT',So11111111111111111111111111111111111111112:'wSOL',USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA:'USDS','2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo':'PYUSD'};
export const tokenName=t=>tokenSymbols[t]??short(t);
export const tokenSymbol=t=>tokenSymbols[t]??'';
export function numeric(s){const [v,e='0']=String(s).toLowerCase().split('e'),[a,b='']=v.split('.');let digits=(a+b).replace(/^0+(?=\d)/,'');const d=b.length-Number(e);return {units:d<0?digits+'0'.repeat(-d):digits,decimals:Math.max(0,d)}}
export function totals(list){const m=new Map();for(const t of list){const p=m.get(t.token)||{units:0n,decimals:0};const d=Math.max(p.decimals,t.decimals);m.set(t.token,{units:p.units*10n**BigInt(d-p.decimals)+BigInt(t.units)*10n**BigInt(d-t.decimals),decimals:d})}return [...m].map(([token,q])=>({token,units:String(q.units),decimals:q.decimals}))}
export const utc=t=>t?new Date(t*1000).toISOString().replace('T',' ').slice(0,19)+' UTC':'Time unavailable';
export const traceDepths = [1, 2, 3];
export const pageBudgets = [
  { value: 25, label: '25 pages' },
  { value: 100, label: '100 pages' },
  { value: 200, label: '200 pages' },
  { value: 500, label: '500 pages' },
  { value: 0, label: 'Run to completion' },
];
export const budgetLabel = value => value ? `${value} pages` : 'Run to completion';
export const canTraceDepth = (depth, maxDepth) => depth === 'unlimited' ? maxDepth === Infinity : depth <= maxDepth;
export const traceDepthLabel = depth => depth === 'unlimited' ? 'Unlimited hops' : `${depth} ${depth === 1 ? 'hop' : 'hops'}`;