export function formatUnits(units,decimals=9){
 if(typeof units==='number'&&!Number.isSafeInteger(units))throw new RangeError('Use an integer string for large amounts');
 if(!Number.isInteger(decimals)||decimals<0||decimals>255||!/^[-+]?\d+$/.test(String(units)))throw new RangeError('Expected integer base units and token decimals');
 const n=BigInt(units), digits=(n<0n?-n:n).toString().padStart(decimals+1,'0');
 const whole=decimals?digits.slice(0,-decimals):digits, fraction=decimals?digits.slice(-decimals).replace(/0+$/,''):'';
 return (n<0n?'-':'')+whole.replace(/\B(?=(\d{3})+(?!\d))/g,',')+(fraction?'.'+fraction:'');
}
export default function Amount({units,decimals=9,symbol='SOL'}){return <span className="mono amount">{formatUnits(units,decimals)} <span>{symbol}</span></span>;}