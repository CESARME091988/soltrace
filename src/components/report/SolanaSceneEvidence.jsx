import Address from '@/components/Address';
import Amount from '@/components/Amount';
import { wallet } from '@/components/report/data';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

const transferTimes = ['20:10:18', '20:10:19', '20:26:20', '20:28:16', '20:33:29'];

export default function SolanaSceneEvidence() {
  return <Dialog>
    <DialogTrigger asChild><button type="button" className="solana-evidence-trigger">Transfer evidence</button></DialogTrigger>
    <DialogContent className="z-[81] max-h-[85dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-lg bg-card" overlayClassName="z-[80]">
      <DialogTitle>Solana transfer evidence</DialogTitle>
      <DialogDescription>Reported transfers from the Binance 2 hot wallet on October 29, 2026.</DialogDescription>
      <table className="w-full text-left font-mono text-xs">
        <thead><tr><th scope="col" className="pb-2">Time (UTC)</th><th scope="col" className="pb-2">Amount</th></tr></thead>
        <tbody>{transferTimes.map((time, index) => <tr key={time} className="border-t"><td className="py-2">{time}</td><td><Amount units={index ? '1266700000000' : '965455000000000'} /></td></tr>)}</tbody>
      </table>
      <div className="space-y-2 border-t pt-4 text-sm">
        <h3 className="font-semibold">Balance snapshot</h3>
        <p className="text-muted-foreground">November 1, 2026 · approximate holdings. Partial identifiers are not explorer links.</p>
        <div className="break-all text-primary"><Address address={wallet} /></div>
        <p><Amount units="466700000000000" /></p>
        <p className="font-mono">Eze8…DrrD · <Amount units="485000000000000" /></p>
        <p className="font-mono">7SDu…Q2fK · <Amount units="4473000000000" /></p>
      </div>
    </DialogContent>
  </Dialog>;
}