import { MessagesSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import CommunityFeed from '@/components/community/CommunityFeed';

export default function CommunityPanel() {
  return <Sheet>
    <SheetTrigger asChild>
      <Button aria-label="Feedback and Announcements" className="fixed bottom-11 right-4 z-40 min-h-11 rounded-full shadow-lg sm:bottom-12 sm:right-6">
        <MessagesSquare aria-hidden="true" /><span className="hidden sm:inline">Feedback and Announcements</span>
      </Button>
    </SheetTrigger>
    <SheetContent side="right" overlayClassName="z-[80]" className="z-[81] flex h-dvh w-full flex-col gap-3 p-4 sm:max-w-md sm:p-6">
      <SheetHeader className="pr-7 text-left">
        <SheetTitle>Feedback and Announcements</SheetTitle>
        <SheetDescription>Ask a question, share feedback, or reply to a community post. No account needed.</SheetDescription>
      </SheetHeader>
      <CommunityFeed />
    </SheetContent>
  </Sheet>;
}