import { useSyncExternalStore } from 'react';
import { useAppStore } from './store';
import { useRbac } from './useRbac';
import { customerSessionId, subscribeCustomerSession } from '../data-layer/customers';

/**
 * Pemilih layanan untuk GUEST: reservasi dan pelacakan status tanpa akun.
 * Staf yang login tidak melihat ini — mereka pakai sidebar.
 */
export default function GuestTabSwitcher() {
  const currentTab = useAppStore((s) => s.currentTab);
  const setTab = useAppStore((s) => s.setTab);
  const { isAuthenticated } = useRbac();
  const customer = useSyncExternalStore(subscribeCustomerSession, customerSessionId);

  if (isAuthenticated) return null;

  const options = [
    { id: 'home' as const, label: customer ? 'Dashboard' : 'Beranda' },
    { id: 'tracker' as const, label: 'Cek Status' },
  ];

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-4 sm:px-6">
      <div
        className="mx-auto inline-flex w-full items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        role="navigation" aria-label="Portal pelanggan"
      >
        {options.map((opt) => {
          const active = currentTab === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => setTab(opt.id)}
              className={`inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-2 font-display text-sm font-bold transition-all sm:px-4 sm:text-sm ${
                active
                  ? 'bg-brand-100 text-brand-900 dark:bg-brand-800 dark:text-white'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
