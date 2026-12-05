import {
  DoorOpen, Hotel, FileText, Users,
  ShoppingBag,
  ListChecks,
  Layers,
  Calendar,
  BellRing,
  BookOpen,
  MessageSquare,
  Database,
  BarChart3,
  Package,
  History,
  Stethoscope,
  BedDouble,
  HeartPulse,
  Syringe,
  SearchCheck,
  MonitorPlay,
  type LucideIcon,
} from 'lucide-react';
import type { TabId } from '../app/store';

export interface TabDef {
  id: TabId;
  label: string;
  icon: LucideIcon;
}

export interface TabGroup {
  label: string;
  tabs: TabDef[];
}

export const TAB_GROUPS: TabGroup[] = [
  {
    label: 'Beranda',
    tabs: [
      { id: 'home', label: 'Beranda Pelanggan', icon: DoorOpen },
      { id: 'portal', label: 'Reservasi Mandiri', icon: DoorOpen },
      { id: 'appointment', label: 'Layanan Khusus', icon: Stethoscope },
      { id: 'tracker', label: 'Cek Status Booking', icon: SearchCheck },
      { id: 'hotel', label: 'Hotel Hewan', icon: Hotel },
      { id: 'shop', label: 'Pet Shop', icon: ShoppingBag },
      { id: 'documents', label: 'Riwayat & Dokumen', icon: FileText },
      { id: 'pos', label: 'POS Kasir', icon: ShoppingBag },
    ],
  },
  {
    label: 'Antrean & Proses',
    tabs: [
      { id: 'vet', label: 'Dasbor Dokter', icon: Stethoscope },
      { id: 'queue', label: 'Antrean Layanan', icon: ListChecks },
      { id: 'appointments', label: 'Antrean Klinik', icon: Stethoscope },
      { id: 'queueDisplay', label: 'Layar Antrean TV', icon: MonitorPlay },
      { id: 'inpatients', label: 'Rawat Inap', icon: BedDouble },
      { id: 'surgeries', label: 'Operasi & Bedah', icon: HeartPulse },
      { id: 'vaccinations', label: 'Vaksinasi', icon: Syringe },
      { id: 'steps', label: 'Tindakan (5-Step)', icon: Layers },
      { id: 'scheduler', label: 'Kalender Sesi', icon: Calendar },
      { id: 'reminder', label: 'Reminder', icon: BellRing },
    ],
  },
  {
    label: 'Rekam Medis',
    tabs: [
      { id: 'profile', label: 'Rekam & Profil', icon: BookOpen },
      { id: 'logs', label: 'Notification Center', icon: MessageSquare },
    ],
  },
  {
    label: 'Pengelolaan usaha',
    tabs: [
      { id: 'setup', label: 'Database Master', icon: Database },
      { id: 'laporan', label: 'Ringkasan Usaha', icon: BarChart3 },
      { id: 'inventaris', label: 'Inventaris Stok', icon: Package },
      { id: 'backoffice', label: 'Pembelian & Stok', icon: Package },
      { id: 'workforce', label: 'Staf & Membership', icon: Users },
      { id: 'activityLogs', label: 'Log Aktivitas', icon: History },
    ],
  },
];

export const TAB_LABELS: Record<TabId, string> = Object.fromEntries([
  ...TAB_GROUPS.flatMap((g) => g.tabs.map((t) => [t.id, t.label])),
  ['customerDashboard', 'Dashboard Pelanggan'],
]) as Record<TabId, string>;

/** Tab yang bisa diakses tanpa login backoffice */
export const PUBLIC_TABS: TabId[] = ['home', 'portal', 'appointment', 'tracker', 'hotel', 'shop', 'documents'];
