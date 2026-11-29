const ownerAccountId = '6b0c27a19f521d6095bea04c';

export function isSoltraceOwner(user) {
  return user?.id === ownerAccountId && user.role === 'admin' && user.collaborator_role === 'editor';
}