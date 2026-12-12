import { useState } from 'react';
import { Bot } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import HandoffBrief from '@/components/grok/HandoffBrief';
import SetupGuide from '@/components/grok/SetupGuide';
import PromptLibrary from '@/components/grok/PromptLibrary';
import { useFeedback } from '@/components/feedback/FeedbackProvider';
import '@/components/grok/grok.css';

export default function GrokBotDialog({ mode, context, onClose }) {
  const [tab, setTab] = useState(mode === 'brief' && context ? 'brief' : 'guide');
  const feedback = useFeedback();
  return <Dialog open onOpenChange={next => { if (!next) onClose(); }}>
    <DialogContent className="grok-dialog">
      <DialogHeader className="grok-head">
        <span className="grok-eyebrow"><Bot size={13} aria-hidden="true"/> Grok Bot handoff</span>
        <DialogTitle className="grok-title">Connect Grok Bot</DialogTitle>
        <DialogDescription className="grok-lede">
          Pair your own Grok Bot with a SolTrace investigation. Briefs and case files stay on this device until you paste them into your bot.
        </DialogDescription>
      </DialogHeader>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="grok-tablist">
          <TabsTrigger value="brief">Handoff brief</TabsTrigger>
          <TabsTrigger value="guide">Setup guide</TabsTrigger>
          <TabsTrigger value="prompts">Prompt library</TabsTrigger>
        </TabsList>
        <TabsContent value="brief" className="grok-tabpanel">
          <HandoffBrief context={context} onClose={onClose}/>
        </TabsContent>
        <TabsContent value="guide" className="grok-tabpanel">
          <SetupGuide/>
        </TabsContent>
        <TabsContent value="prompts" className="grok-tabpanel">
          <PromptLibrary/>
        </TabsContent>
      </Tabs>
      <div className="grok-foot">
        <span>Missing a workflow, or found a bug?</span>
        <button type="button" className="grok-foot-btn" onClick={() => { onClose(); feedback.open({ via: 'Grok Bot' }); }}>Submit feedback</button>
      </div>
    </DialogContent>
  </Dialog>;
}