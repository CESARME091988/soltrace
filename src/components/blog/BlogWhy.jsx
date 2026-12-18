import { Section } from '@/components/blog/BlogProse';

export default function BlogWhy() {
  return <Section id="why-i-built-soltrace" n="Prologue" title="Why I built SOLTRACE">
    <p>I'm Cesar, the solo developer behind SOLTRACE. When a story involves a Solana wallet, I start with one question: where did the funds go next? A transfer can show that money moved, but why it moved takes more digging. Tracing a wallet often means twenty tabs and a lost thread, so I wanted one place where you start from a single address and follow the whole path.</p>
    <p>I also wanted it open to anyone. Early on I described SOLTRACE as an open investigator tool that anybody can use, starting with Solana. It is free, and you never have to connect a wallet. The first public case file was Case File 001, the Binance Breach; I kept every trace and screenshot from it because the full story would show what SOLTRACE can do.</p>
    <p>As I traced more, accuracy mattered more. When a Hylo trace showed very large totals, I didn't want people to read that as the size of the exploit, which was reported at around $6M; much of that volume was flash-loan churn. So SOLTRACE separates what actually exited from volume that only cycled. For the CoinGecko hackathon I built Value Moved, which prices each transfer in USD at the time it happened, and I added a handoff brief for passing an investigation to your own Grok Bot.</p>
  </Section>;
}