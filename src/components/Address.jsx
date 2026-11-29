import { useEffect, useRef } from 'react';
import { Copy } from 'lucide-react';
import { toast } from 'sonner';
const bases={Solana:'https://solscan.io/account/',Ethereum:'https://etherscan.io/address/',Bitcoin:'https://mempool.space/address/',Tron:'https://tronscan.org/#/address/',XRP:'https://xrpscan.com/account/'};
export default function Address({address,chain='Solana'}) {
 const timer=useRef(null); useEffect(()=>()=>clearTimeout(timer.current),[]);
 const url=bases[chain] && bases[chain]+encodeURIComponent(address);
 async function copy(){try{await navigator.clipboard.writeText(address);toast.success('Address copied',{duration:1600});}catch{toast.error('Clipboard unavailable. Select the address to copy it.');}}
 return <button type="button" className="address mono" title="Click to copy · Double-click to open explorer" aria-label={`${address}. Click to copy, double-click to open ${chain} explorer`} onClick={e=>{clearTimeout(timer.current);if(e.detail===0)copy();else if(e.detail===1)timer.current=setTimeout(copy,300);}} onDoubleClick={()=>{clearTimeout(timer.current);if(url)window.open(url,'_blank','noopener,noreferrer');}}><span className="long-address">{address}</span><span className="short-address">{address.length>22?address.slice(0,10)+'…'+address.slice(-9):address}</span><Copy size={15}/></button>;
}