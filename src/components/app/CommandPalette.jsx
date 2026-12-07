import { useEffect, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import {
  Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator,
} from '@/components/ui/command';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { getInvestigationList } from '@/lib/investigations';
import { short, traceDepthLabel, validWallet } from '@/lib/trace-model';
import { useAuth } from '@/lib/AuthContext';
import { visibleModules } from '@/components/app/modules';
import AppModuleIcon from '@/components/app/AppModuleIcon';
import { cases, knowledgeChapters } from '@/components/workspace/tree-data';

export default function CommandPalette({ open, onOpenChange }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const recent = useQuery({
    queryKey: ['launcher-recent', user?.id],
    queryFn: () => getInvestigationList({ data: {} }),
    enabled: !!user,
  });

  useEffect(() => { if (!open) setQuery(''); }, [open]);
  useEffect(() => {
    function onKey(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        onOpenChange(true);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onOpenChange]);

  const go = (to, extra) => { onOpenChange(false); void navigate({ to, ...extra }); };
  const address = query.trim();
  const investigations = (recent.data?.items ?? []).filter(item => item.tier !== 'free').slice(0, 5);

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="overflow-hidden p-0 sm:max-w-xl">
      <DialogTitle className="sr-only">Command palette</DialogTitle>
      <DialogDescription className="sr-only">Search modules, case files, knowledge chapters and your investigations, or paste a Solana address.</DialogDescription>
      <Command shouldFilter>
        <CommandInput value={query} onValueChange={setQuery} placeholder="Search modules, cases, chapters or a Solana address" />
        <CommandList>
          <CommandEmpty>No results. Paste a full Solana address to investigate it.</CommandEmpty>
          {validWallet(address) && <CommandGroup heading="Wallet">
            <CommandItem value={`investigate ${address}`} onSelect={() => go('/trace', { search: { address } })}>
              <Search size={15} aria-hidden="true" />
              Investigate <span className="font-mono">{short(address)}</span>
            </CommandItem>
          </CommandGroup>}
          <CommandGroup heading="Applications">
            {visibleModules(user).map(module => <CommandItem key={module.id} value={`${module.name} ${module.description}`} onSelect={() => go(module.to)}>
              <AppModuleIcon module={module} />
              <span>{module.name}</span>
              <span className="ml-2 hidden text-xs text-muted-foreground sm:inline">{module.description}</span>
            </CommandItem>)}
          </CommandGroup>
          <CommandSeparator />
          <CommandGroup heading="Case files">
            {cases.map(item => <CommandItem key={item.id} value={`${item.name} case ${item.id}`} onSelect={() => go(item.to)}>
              Case {item.id} · {item.name}
            </CommandItem>)}
          </CommandGroup>
          <CommandGroup heading="Knowledge">
            {knowledgeChapters.map(([key, label]) => <CommandItem key={key || 'bitcoin'} value={`${label} knowledge`} onSelect={() => (key ? go('/knowledge/$chapter', { params: { chapter: key } }) : go('/knowledge'))}>
              {label}
            </CommandItem>)}
          </CommandGroup>
          {investigations.length > 0 && <>
            <CommandSeparator />
            <CommandGroup heading="Your investigations">
              {investigations.map(item => <CommandItem key={item.id} value={`${item.wallet} investigation`} onSelect={() => go('/trace/$investigationId', { params: { investigationId: item.id } })}>
                <span className="font-mono text-xs">{short(item.wallet)}</span>
                <span className="ml-2 text-xs text-muted-foreground">{traceDepthLabel(item.depth)}</span>
              </CommandItem>)}
            </CommandGroup>
          </>}
        </CommandList>
      </Command>
      <p className="st-cmd-hint">Tip: press ⌘K or Ctrl K anywhere to open this palette.</p>
    </DialogContent>
  </Dialog>;
}