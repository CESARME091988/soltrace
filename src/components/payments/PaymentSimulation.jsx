import { useMutation } from '@tanstack/react-query';
import { simulateSnapshotPayment } from '@/lib/solana-payment-demo';
import Amount from '@/components/Amount';
import { wallet } from '@/components/report/data';

export default function PaymentSimulation({ user, authLoading, onSignIn }) {
  const simulation = useMutation({ mutationFn: async () => {
    const result = await simulateSnapshotPayment();
    if (!result.confirmed) throw new Error('The simulated transfer did not match.');
    return result;
  } });
  function run() {
    if (!user) { onSignIn(); return; }
    simulation.mutate();
  }
  return <section aria-labelledby="payment-simulation-title">
    <div className="callout border-primary">
      <small>TEST MODE / SIMULATED DATA</small>
      <h2 id="payment-simulation-title">Simulate a Snapshot payment</h2>
      <p>Do not send SOL. This uses a fake transfer and a simulated Solana response. It cannot grant a live pass or change payment history.</p>
    </div>
    <p className="mt-4">Test receiver from the FBI advisory: <span className="break-all font-mono">{wallet}</span></p>
    <button className="action mt-3" type="button" onClick={run} disabled={authLoading || simulation.isPending}>
      {simulation.isPending ? 'Verifying simulated payment…' : !user ? 'Sign in to run the simulation' : simulation.isSuccess ? 'Run simulation again' : 'Simulate 0.1 SOL payment'}
    </button>
    {simulation.isError && <p role="alert" className="mt-3">The simulation did not confirm. Run it again to retry.</p>}
    {simulation.isSuccess && user && <div className="callout" role="status">
      <small>SIMULATED PAYMENT CONFIRMED</small>
      <h3>Demo Snapshot unlocked</h3>
      <p>Sample wallet activity: 1 simulated inbound transfer · <Amount units={String(simulation.data.lamports)} /></p>
    </div>}
  </section>;
}