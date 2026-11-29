// Only the verified SolTrace owner account can use the unpaid passes.
const ownerAccountId = '6b0c27a19f521d6095bea04c';

export async function activeTracePass(context, testTier = 'full') {
  const { user } = context;
  if (user.id === ownerAccountId && user.role === 'admin' && user.collaborator_role === 'editor') {
    return { tier: testTier, ownerTest: true };
  }
  const payments = context.getBase44().entities.SolanaPayment;
  const query = { owner_id: context.user.id, status: 'confirmed', access_until: { $gt: new Date().toISOString() } };
  for (const tier of ['full', 'deep', 'snapshot']) {
    const { items: [payment] } = await payments.filter({ ...query, tier }, { sort: '-access_until', limit: 1 });
    if (payment) return { tier, until: payment.access_until };
  }
  return null;
}