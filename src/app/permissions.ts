import type { RoleAccount } from '../types';

export const actions = ['view','create','edit','approve','finalize','void','refund','export','delete'] as const;
export type StaffAction = typeof actions[number];

export function allowedAction(account: RoleAccount | undefined, action: StaffAction, administrator: boolean) {
  if (administrator) return true;
  if (!account || action === 'refund' || action === 'void') return false;
  return (account.actions ?? ['view','create','edit','approve','finalize','export','delete']).includes(action);
}

export function isDischargeRole(role?: string) {
  return ['dokter', 'dokter hewan', 'supervisor', 'hr / supervisor'].includes(role?.trim().toLowerCase() ?? '');
}
