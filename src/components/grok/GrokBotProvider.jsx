import { createContext, useContext, useMemo, useState } from 'react';
import GrokBotDialog from '@/components/grok/GrokBotDialog';

const GrokBotContext = createContext({ open: () => {}, openGuide: () => {}, refresh: () => {} });

export function useGrokBot() {
  return useContext(GrokBotContext);
}

// One dialog for the whole app: the top bar opens it in guide mode, a trace
// toolbar opens it with that investigation already loaded.
export default function GrokBotProvider({ children }) {
  const [state, setState] = useState(null);
  const value = useMemo(() => ({
    open: context => setState({ mode: 'brief', context }),
    openGuide: () => setState({ mode: 'guide', context: null }),
    // The trace page rebuilds its brief as the cross-chain resolver fills in.
    refresh: context => setState(current => (current?.mode === 'brief' && current.context ? { ...current, context } : current)),
  }), []);
  return <GrokBotContext.Provider value={value}>
    {children}
    {state && <GrokBotDialog mode={state.mode} context={state.context} onClose={() => setState(null)}/>}
  </GrokBotContext.Provider>;
}