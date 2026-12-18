import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import HistoricalPriceBadge from '@/components/trace/financial/HistoricalPriceBadge';

// Asked once, right after the trace form is submitted, so a saved investigation
// carries a label the investigator recognises instead of only an address.
export default function StartInvestigationDialog({ wallet, busy, onCancel, onStart }) {
  const [name, setName] = useState('');
  const trimmed = name.trim();
  return <Dialog open onOpenChange={next => { if (!next && !busy) onCancel(); }}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Name this investigation</DialogTitle>
        <DialogDescription>
          Add a label you will recognise later, such as a token name, an exchange, or the wallet owner. The wallet address is always saved alongside it.
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-2">
        <Label htmlFor="investigation-name">Investigation name</Label>
        <Input id="investigation-name" value={name} maxLength={60} autoFocus placeholder="e.g. JUP treasury, Binance hot wallet"
          onChange={event => setName(event.target.value)}
          onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); onStart(trimmed); } }}/>
        <p className="text-xs text-muted-foreground">Optional · {trimmed.length}/60</p>
        <p className="break-all font-mono text-xs text-muted-foreground">{wallet}</p>
      </div>
      <HistoricalPriceBadge />
      <DialogFooter className="gap-2 sm:gap-2">
        <Button type="button" variant="outline" disabled={busy} onClick={() => onStart('')}>Skip</Button>
        <Button type="button" disabled={busy} onClick={() => onStart(trimmed)}>{busy ? 'Starting…' : 'Start investigation'}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}