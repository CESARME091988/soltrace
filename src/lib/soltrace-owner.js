export function canUseSoltraceStaffTools(user) {
  return user?.role === 'admin' && user.collaborator_role === 'editor';
}