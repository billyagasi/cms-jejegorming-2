import { allowedAction, type StaffAction } from './permissions';
import { useAppStore } from './store';
import { useAppConfig } from '../data-layer/hooks';
import { PUBLIC_TABS } from './tabs';
import type { RoleAccount } from '../types';

const GROOMING_TABS = [...PUBLIC_TABS.filter((tab) => !['hotel', 'shop', 'documents'].includes(tab)), 'queue', 'queueDisplay', 'scheduler', 'steps', 'reminder'];
const GROOMING_ROLES = ['Senior Groomer', 'Junior Groomer', 'Bathing Specialist', 'Stylist'];

export function accountTabs(account: RoleAccount): readonly string[] {
  return account.allowedTabs ?? (GROOMING_ROLES.includes(account.role) ? GROOMING_TABS : []);
}

export function useRbac() {
  const session = useAppStore((state) => state.session);
  const { data: config } = useAppConfig();
  const account = config?.roleAccounts.find((item) => item.role === session?.role && item.username === session.username);
  const admin = !!config && session?.role === 'Administrator' && (session.username === 'admin' || !!account);
  const isAuthenticated = admin || !!account;

  function isTabAllowed(tab: string) {
    return admin || (!!account && allowedAction(account, 'view', false) && accountTabs(account).includes(tab));
  }

  return { can: (action: StaffAction) => allowedAction(account, action, admin), isAuthenticated, session: isAuthenticated ? session : null, isTabAllowed };
}
