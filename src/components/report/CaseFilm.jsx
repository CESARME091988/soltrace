import { useEffect, useRef } from 'react';
import { wallet } from '@/components/report/data';
import { binanceHotWallet, detourWallet } from '@/lib/case-solana-transactions';

const films = {
  '001': {
    title: 'From Binance 2 to the listed wallet',
    summary: 'Five reported Solana transfers sent about 970,521 SOL to the listed recipient. The detour wallet represents a separate downstream branch, not the destination of the entire amount.',
    url: 'https://media.base44.com/videos/public/6b0c27a19f521d6095bea04b/533ec920ca76de5afd96245dde418302_Binance_case_film.mp4',
    labels: [['Binance 2 · source hot wallet', binanceHotWallet], ['Listed recipient · Solana wallet', wallet], ['Detour · downstream wallet', detourWallet]],
    captions: ['Source: Binance 2 · 5tzF…uAi9', 'Recipient: Affz…BEaU', 'Detour wallet: 7SDu…Q2fK'],
  },
  '002': {
    title: 'Two chains, no established transfer',
    summary: 'The Strategic Reserve sale was on Ethereum. No public evidence in this case shows that its proceeds reached the Solana mint.',
    url: 'https://media.base44.com/videos/public/6b0c27a19f521d6095bea04b/aa098d9fbece85c142b3c93531f7658e_WLFI_case_film.mp4',
    labels: [['WLFI · Solana token mint, not a wallet', 'WLFinEv6ypjkczcS83FZqFpgFZYwQXutRbxGe7oC16g'], ['Strategic Reserve · reported Ethereum wallet label', null]],
    captions: ['Solana: WLFI mint · WLFi…C16g', 'Ethereum: Strategic Reserve (reported label)', 'No established transfer between them.'],
  },
};
export default function CaseFilm({ id }) {
  const film = films[id];
  const player = useRef(null);

  useEffect(() => {
    const video = player.current;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !motion.matches) video.play().catch(() => {});
      else video.pause();
    }, { threshold: 0.5 });
    const respectMotion = () => { if (motion.matches) video.pause(); };
    motion.addEventListener('change', respectMotion);
    observer.observe(video);
    return () => {
      observer.disconnect();
      motion.removeEventListener('change', respectMotion);
    };
  }, []);

  const cues = `WEBVTT\n\n00:00:00.000 --> 00:00:07.000\n${film.captions.join('\n')}\n`;
  return <section className="scene" aria-labelledby={`film-${id}`}><div className="rwrap grid items-center gap-7 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
    <div><small>CASE {id} / SIX-SECOND FILM</small><h2 id={`film-${id}`}>{film.title}</h2><p>{film.summary}</p>
      <dl className="my-5 grid gap-3">{film.labels.map(([label, address]) => <div key={label}><dt className="font-semibold">{label}</dt><dd>{address ? <a className="break-all font-mono text-sm" href={`https://solscan.io/${id === '002' ? 'token' : 'account'}/${address}`} target="_blank" rel="noreferrer">{address}</a> : <span className="text-sm text-muted-foreground">Address not supplied in this case file.</span>}</dd></div>)}</dl>
      <a href={film.url} target="_blank" rel="noreferrer">Open shareable video ↗</a></div>
    <figure className="mx-auto w-full max-w-[480px]"><video ref={player} controls muted playsInline preload="auto" aria-label={`Case ${id}: ${film.title}`} className="aspect-[9/16] w-full rounded-lg border border-border bg-card" src={`${film.url}#t=0.01`}><track kind="captions" label="Wallet labels" srcLang="en" default src={`data:text/vtt;charset=utf-8,${encodeURIComponent(cues)}`}/></video><figcaption className="mt-2 text-sm text-muted-foreground">Illustrative reconstruction, not transaction footage.</figcaption></figure>
  </div></section>;
}