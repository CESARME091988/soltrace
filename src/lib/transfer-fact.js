import {totals,tokenName} from '@/lib/trace-model';
import {formatUnits} from '@/components/Amount';
export function transferFact(fs){
 if(!fs.length)return '';
 const amounts=totals(fs);
 if(amounts.length===1 && amounts[0].token==='SOL' && fs.length>1)return `SOL · ${fs.length} transfers`;
 const {token,units,decimals}=amounts[0];
 return `${formatUnits(units,decimals)} ${tokenName(token)}`;
}