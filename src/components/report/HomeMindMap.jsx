import NetworkScene from '@/components/report/NetworkScene';
import { nodes, edges } from '@/lib/home-mind-map';

const graph = { nodes, edges };

export default function HomeMindMap() {
  return <NetworkScene graph={graph} caption="Illustrative network: starting wallet → connected wallets" ribbon />;
}