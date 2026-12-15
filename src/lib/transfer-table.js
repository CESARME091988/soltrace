import { formatUnits } from '@/components/Amount';
import { short, tokenName } from '@/lib/trace-model';
import { timeText } from '@/lib/trace-time';

export const columns = [['time','Time'],['from','From'],['to','To'],['token','Token'],['units','Amount'],['signature','Transaction']];
export function tableRows(rows, shown, query, sort, zone = 'utc') {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = rows.filter(r => {
    if (!shown[r.direction]) return false;
    if (!terms.length) return true;
    const amount = formatUnits(r.units,r.decimals);
    const text = [timeText(r.time, zone),r.from,short(r.from),r.to,short(r.to),r.token,tokenName(r.token),amount,amount.replaceAll(',',''),r.signature,r.direction].join(' ').toLowerCase();
    return terms.every(term => text.includes(term));
  });
  const field = sort.field;
  return filtered.sort((a,b) => {
    let x = a[field], y = b[field];
    if (field === 'units') {
      const decimals = Math.max(a.decimals,b.decimals);
      x = BigInt(a.units)*10n**BigInt(decimals-a.decimals); y = BigInt(b.units)*10n**BigInt(decimals-b.decimals);
    } else if (field === 'token') { x=tokenName(x); y=tokenName(y); }
    return (x < y ? -1 : x > y ? 1 : 0)*sort.order;
  });
}