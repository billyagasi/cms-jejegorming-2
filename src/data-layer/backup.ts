import { mapAttachments } from './attachments';
import type { AppConfig } from '../types';
import { customerKey } from './customers';

const keys = [
  'jpc_operations_v1', customerKey, 'jpc_config', 'jpc_inpatient_capacity',
  'jpc_appointments', 'jpc_inpatients', 'jpc_surgeries', 'jpc_vaccinations', 'jpc_clinical_follow_ups',
  'jeje_cached_reservations', 'jeje_cached_inventory', 'jeje_cached_pos_transactions',
  'jeje_cached_activityLogs', 'jeje_cached_logs', 'jeje_whatsapp_templates', 'jpc_demo_seeded',
] as const;

function readBackup(config?: AppConfig) {
  return { format: 'jpc-frontend', version: 1, data: Object.fromEntries(keys.map((key) => [key, localStorage.getItem(key) ?? (key === 'jpc_config' && config ? JSON.stringify(config) : null)])) };
}

export async function exportBackup(config?: AppConfig) {
  const backup = readBackup(config);
  for (const key of keys) {
    const raw = backup.data[key];
    if (raw?.includes('jpc-attachment:')) backup.data[key] = JSON.stringify(await mapAttachments(JSON.parse(raw), 'load'));
  }
  return backup;
}

export async function restoreBackup(backup: ReturnType<typeof readBackup>) {
  if (backup.format !== 'jpc-frontend' || backup.version !== 1 || !backup.data) throw new Error('Format cadangan tidak didukung.');
  const previous = readBackup().data;
  const restored = { ...backup.data };
  for (const key of keys) {
    const raw = backup.data[key];
    if (raw === null) continue;
    if (typeof raw !== 'string') throw new Error('Cadangan tidak lengkap.');
    const value = JSON.parse(raw);
    if (['jpc_operations_v1', 'jpc_config'].includes(key)) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Data konfigurasi tidak valid.');
      if (key === 'jpc_operations_v1' && Object.entries(value).some(([key, items]) => key === 'schemaVersion' ? items !== 1 : !Array.isArray(items))) throw new Error('Data operasional tidak valid.');
    } else if (!['jpc_inpatient_capacity','jpc_demo_seeded'].includes(key) && !Array.isArray(value)) throw new Error('Koleksi data tidak valid.');
    if (raw.includes('data:image/') || raw.includes('data:application/pdf;') || raw.includes('data:video/')) restored[key] = JSON.stringify(await mapAttachments(value, 'store'));
  }
  const write = (key: string, value: string | null) => value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value);
  const changed: string[] = [];
  try {
    for (const key of keys) {
      if (previous[key] === restored[key]) continue;
      write(key, restored[key]);
      changed.push(key);
    }
  } catch (error) {
    for (const key of changed.reverse()) write(key, previous[key]);
    throw error;
  }
  sessionStorage.removeItem('jpc_customer_session');
}
