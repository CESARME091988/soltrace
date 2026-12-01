import {caseRows,caseConnections} from '@/lib/share-case';
const positions=[[-1.9,.05],[-1.1,.05],[-.32,-.36],[.53,-.4],[1.55,-1.08],[1.68,-.67],[1.72,-.23],[1.65,.15],[1.56,.5],[-.38,.51],[-.37,.93],[.62,.96]];
const amounts={1:'≈970,521 SOL',3:'≥31.2M USDC',10:'18,573 SOL',11:'17,351 SOL'};
export const caseNodes=caseRows.map(([label],i)=>({id:String(i),data:{label,hub:[0,1,2,3].includes(i),xyz:[...positions[i],Math.sin(i)*.06]}}));
export const caseEdges=caseConnections.map(([a,b])=>({id:`${a}-${b}`,source:String(a),target:String(b),label:amounts[b]||(b===9?'Separate detour':'')}));