import { ExternalLink } from 'lucide-react';
import { Image } from '@/components/ui/image';

const graphics = [
  { title: 'Launch graphic', url: 'https://media.base44.com/images/public/6b0c27a19f521d6095bea04b/dc0bdc6590aa215b77c1c6777bca8a99_generated_image.png', alt: 'SolTrace: Free wallet investigations. An illustrated network of Solana transfers branches from a violet wallet node.' },
  { title: 'Quick-start graphic', url: 'https://media.base44.com/images/public/6b0c27a19f521d6095bea04b/0bda7acb7b2767003c84df4fedbc385a_generated_image.png', alt: 'Three steps to trace a wallet: 1. Sign in. 2. Paste a Solana address. 3. Select Trace wallet.' },
];

export default function ShowcaseGraphics() {
  return <section className="space-y-3" aria-labelledby="showcase-graphics">
    <h2 id="showcase-graphics" className="text-lg font-semibold">Pictures for your post</h2>
    <p className="text-sm text-muted-foreground">Open each full-size picture, save it to your device, then attach both in X. Put the launch graphic first.</p>
    <div className="grid gap-4 sm:grid-cols-2">
      {graphics.map(({ title, url, alt }) => <figure key={url} className="overflow-hidden rounded-lg border bg-card">
        <Image src={url} alt={alt} fittingType="fit" className="aspect-video w-full bg-background" />
        <figcaption className="p-3 text-sm">
          <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 font-medium text-primary underline underline-offset-4">Open {title.toLowerCase()} <ExternalLink size={14} aria-hidden="true" /></a>
        </figcaption>
      </figure>)}
    </div>
  </section>;
}