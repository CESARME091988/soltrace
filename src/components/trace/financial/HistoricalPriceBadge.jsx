import { Image } from '@/components/ui/image';
import { PRICE_ATTRIBUTION } from '@/lib/value-moved-config';

const logo = 'https://framerusercontent.com/images/ZEEKZ6Q7KpIrkIzeeREeoZ5sXss.svg';

export default function HistoricalPriceBadge({ coverage, compact = false } = {}) {
  const rate = coverage?.priced ? coverage.success : null;
  const percent = rate ? new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(rate.percent) : null;
  if (compact) return <a href={PRICE_ATTRIBUTION.url} target="_blank" rel="noopener noreferrer" aria-label="Historical prices by CoinGecko" title="Historical prices by CoinGecko" className="inline-flex shrink-0 items-center rounded-md border border-primary/50 bg-primary/10 px-1.5 py-1">
    <Image src={logo} alt="" className="h-4 w-16 rounded-sm bg-foreground p-0.5" fittingType="fit" />
  </a>;
  return <div className="flex w-fit max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-primary/50 bg-primary/10 px-3 py-2 text-xs leading-relaxed text-foreground">
    <span className="flex flex-wrap items-center gap-x-2 font-semibold">
      Historical prices by
      <a href={PRICE_ATTRIBUTION.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-primary underline underline-offset-2">
        <Image src={logo} alt="CoinGecko" className="h-5 w-20 rounded-sm bg-foreground p-0.5" fittingType="fit" />
      </a>
    </span>
    {percent !== null && <span className="text-foreground" title="Share of evaluated transfers with a historical price point at or near block time. Some prices may come from fallback sources.">
      <span aria-hidden="true">· </span><strong>{percent}%</strong> of evaluated transfers priced at or near block time
    </span>}
  </div>;
}