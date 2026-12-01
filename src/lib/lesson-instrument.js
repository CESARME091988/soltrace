// Each satellite names a detail already present in its step, not another step or transaction.
const details = {
 Bitcoin:[['UTXO inputs','New outputs','Spending signature'],['Signatures','Available inputs','Consensus rules','Mempool'],['Transactions','Merkle root','Block hash','Target'],['Valid block','Previous hash','Accumulated work'],['Later blocks','More work','Probabilistic confirmation']],
 Ethereum:[['Chain ID','Destination','Fee settings','Nonce'],['Ordered transactions','EVM instructions','Execution result'],['Token balances','Transfers','Trades','Loans'],['Proposals','Attestations','Execution checks'],['Checkpoints','Finality','Rollup commitments']],
 Solana:[['Instructions','Account access','Fee payer','Blockhash'],['Scheduled leader','Block entries','PoH sequence'],['Account reads','Writable accounts','Parallel execution'],['Replay','Stake-weighted votes','Consensus'],['Processed','Confirmed','Finalized']],
 Stablecoins:[['Issuer reserves','Locked collateral','Weak collateral'],['Issuer','Protocol','New tokens'],['Wallets','Exchanges','Contracts'],['Liquidity','Eligibility','Reserve trust','Arbitrage'],['Issuer redemption','Token burn','Collateral release']],
 'Cross-chain':[['Native BTC','UTXOs','Proof of work'],['Custody','Wrapped claim','Exchange withdrawal'],['ERC-20 tokens','Contract identity','Stablecoins'],['Source verification','USDC mint','Mint identity'],['TRC-20 USDT','Separate ledger','Supported service'],['Native XRP','Issued assets','Destination tags']]
};
// Connect specific concepts across the written steps rather than fully wiring adjacent columns.
const pathways={
 Bitcoin:[['0/2','1/0'],['0/0','1/1'],['1/3','2/0'],['2/1','3/0'],['2/2','3/0'],['3/1','4/0'],['3/2','4/1']],
 Ethereum:[['0/3','1/0'],['1/1','2/0'],['1/2','3/2'],['2/1','3/2'],['3/1','4/0'],['4/0','4/1']],
 Solana:[['0/0','1/1'],['0/1','2/0'],['0/1','2/1'],['1/1','3/0'],['2/2','3/0'],['3/1','4/1'],['3/2','4/2']],
 Stablecoins:[['0/0','1/0'],['0/1','1/1'],['1/2','2/0'],['1/2','2/1'],['1/2','2/2'],['2/1','3/0'],['3/1','4/0'],['4/2','0/1']],
 'Cross-chain':[['0/0','1/0'],['1/1','2/0'],['2/2','3/0'],['3/0','3/1'],['1/2','4/2'],['1/2','5/2']]
};
export function lessonInstrument(topic){
 const nodes=[], edges=[];
 const link=(a,b,other={})=>edges.push({id:`${a}>${b}`,source:a,target:b,...other});
 topic.nodes.forEach(([name],layer)=>{
  const facets=details[topic.name][layer], x=(layer-(topic.nodes.length-1)/2)*.77, y=.16*Math.sin(layer*1.67);
  nodes.push({id:String(layer),data:{layer,hub:true,label:`${layer+1}. ${name}`,xyz:[x,y,0]}});
  facets.forEach((label,j)=>{const id=`${layer}/${j}`,row=j/(facets.length-1);nodes.push({id,data:{layer,label,xyz:[x+.14*Math.cos(j*2.25+layer),row*1.65-.82+(row<.5?-.1:.1),.14*Math.sin(j+layer)]}});link(id,String(layer),{relation:true,weak:label==='Weak collateral'});});
 });
 for(const [a,b] of topic.edges)link(String(a),String(b));
 if(topic.name==='Stablecoins'){link('4','0',{returnPath:true});link('0/2','1',{weak:true});}
 for(const [a,b] of pathways[topic.name])link(a,b,{returnPath:a==='4/2'&&b==='0/1'});
 return {nodes,edges};
}