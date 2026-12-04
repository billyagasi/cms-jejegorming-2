import { useMemo, useState } from 'react';
import {
  Activity,
  BedDouble,
  CalendarDays,
  FileHeart,
  LockKeyhole,
  PawPrint,
  Search,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge, { type BadgeTone } from '../../components/ui/Badge';
import EmptyState from '../../components/ui/EmptyState';
import { Field, Input } from '../../components/ui/Input';
import { useAppointments, useInpatients, useReservations } from '../../data-layer/hooks';
import type { Appointment, Inpatient, Reservation, ReservationStatus } from '../../types';
import { formatDateID, formatDayDateID, formatRupiah, toWAPhone } from '../../lib/format';

type BookingResult =
  | { kind: 'grooming'; date: string; item: Reservation }
  | { kind: 'appointment'; date: string; item: Appointment }
  | { kind: 'inpatient'; date: string; item: Inpatient };

export default function PublicTracker() {
  const { data: reservations = [] } = useReservations();
  const { data: appointments = [] } = useAppointments();
  const { data: inpatients = [] } = useInpatients();
  const [phone, setPhone] = useState('');
  const [reference, setReference] = useState('');
  const [query, setQuery] = useState<{ phone: string; reference: string } | null>(null);
  const [error, setError] = useState('');

  const result = useMemo(() => {
    if (!query) return null;
    const phoneKey = normalizePhone(query.phone);
    const ref = query.reference.trim().toLowerCase();
    const matches = (item: { id: string; ownerPhone: string }) =>
      item.id.toLowerCase() === ref && normalizePhone(item.ownerPhone) === phoneKey;
    const grooming = reservations.filter(matches);
    const clinic = appointments.filter(matches);
    const stays = inpatients.filter(matches);

    const bookings: BookingResult[] = [
      ...grooming.map((item) => ({ kind: 'grooming' as const, date: item.date, item })),
      ...clinic.map((item) => ({ kind: 'appointment' as const, date: item.date, item })),
      ...stays.map((item) => ({ kind: 'inpatient' as const, date: item.admissionDate, item })),
    ].sort((a, b) => b.date.localeCompare(a.date));

    return bookings;
  }, [appointments, inpatients, query, reservations]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const digits = normalizePhone(phone);
    if (digits.length < 10) {
      setError('Masukkan nomor WhatsApp yang sama dengan saat melakukan booking.');
      setQuery(null);
      return;
    }
    if (!reference.trim()) {
      setError('Masukkan ID tiket lengkap.');
      setQuery(null);
      return;
    }
    setError('');
    setQuery({ phone, reference });
  };

  const found = !!result && result.length > 0;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Card className="overflow-hidden bg-gradient-to-br from-indigo-950 via-brand-950 to-brand-900 text-white">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/15"><FileHeart size={23} /></div>
            <div><h2 className="font-display text-lg font-bold">Cek Status Booking</h2><p className="mt-1 max-w-xl text-xs leading-relaxed text-white/70">Pantau status reservasi, antrean klinik, atau rawat inap dari tiket layanan.</p></div>
          </div>
          <div className="flex shrink-0 items-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-[10px] font-semibold text-white/80 ring-1 ring-white/15"><ShieldCheck size={15} /> Akses dengan nomor booking</div>
        </div>
      </Card>

      <Card>
        <form onSubmit={submit} className="space-y-4">
          <div className="flex items-start gap-3"><div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-950/50 dark:text-brand-300"><Search size={16} /></div><div><h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">Cari data hewan Anda</h3><p className="mt-0.5 text-[11px] text-slate-500">Masukkan nomor WhatsApp dan ID tiket lengkap dari konfirmasi booking.</p></div></div>
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <Field label="Nomor WhatsApp" required><Input aria-label="Nomor WhatsApp" type="tel" required inputMode="numeric" autoComplete="tel" placeholder="Contoh: 081234567890" value={phone} onChange={(event) => setPhone(event.target.value)} /></Field>
            <Field label="ID tiket" required><Input aria-label="ID tiket" required placeholder="Contoh: appt-…" value={reference} onChange={(event) => setReference(event.target.value)} /></Field>
            <Button type="submit" className="sm:mb-[22px]"><Search size={14} /> Cek Status</Button>
          </div>
          {error && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">{error}</p>}
          <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[10px] leading-relaxed text-slate-500 dark:border-slate-800 dark:bg-slate-950/40"><LockKeyhole size={13} className="mt-0.5 shrink-0" /> Informasi hanya ditampilkan jika nomor WhatsApp cocok dengan data booking. Jangan bagikan ID tiket dan nomor WhatsApp kepada pihak lain.</div>
        </form>
      </Card>

      {query && !found && <Card><EmptyState icon={<Search size={22} />} title="Data tidak ditemukan" description="Periksa kembali nomor WhatsApp dan ID tiket yang dimasukkan." /></Card>}

      {found && result && (
        <div className="animate-slide-up space-y-5">
          <section className="space-y-3">
            <div><h3 className="font-display flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white"><Activity size={15} className="text-brand-600" /> Status Booking</h3><p className="mt-0.5 text-[11px] text-slate-500">Urutan terbaru berdasarkan tanggal layanan.</p></div>
            {result.map((entry) => <BookingCard key={`${entry.kind}-${entry.item.id}`} entry={entry} />)}
          </section>

        </div>
      )}
    </div>
  );
}

function BookingCard({ entry }: { entry: BookingResult }) {
  if (entry.kind === 'grooming') {
    const item = entry.item;
    const completed = item.steps.filter((step) => step.status === 'completed').length;
    return <Card><CardHeader icon={<PawPrint size={16} />} title={`Grooming — ${item.petName}`} subtitle={`${formatDayDateID(item.date)} • ${item.timeSlot}`} status={item.status} /><p className="mt-3 text-xs font-semibold text-slate-700 dark:text-slate-200">{item.packageType}</p><div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${Math.round((completed / Math.max(1, item.steps.length)) * 100)}%` }} /></div><p className="mt-1 text-[10px] text-slate-500">{completed} dari {item.steps.length} tahap selesai • ID {item.id}</p></Card>;
  }
  if (entry.kind === 'appointment') {
    const item = entry.item;
    return <Card><CardHeader icon={<Stethoscope size={16} />} title={`Appointment — ${item.pets.map((pet) => pet.petName).join(', ')}`} subtitle={`${formatDayDateID(item.date)} • ${item.timeSlot}`} appointment={item} /><AppointmentProgress appointment={item} /><div className="mt-3 grid gap-2 sm:grid-cols-2"><Meta label="Layanan" value={item.service?.name || 'Pemeriksaan klinik'} /><Meta label="Dokter" value={item.doctorName || 'Menunggu penentuan'} /><Meta label="Nomor antrean" value={item.queueNumber || 'Diberikan saat check-in'} /><Meta label="Akomodasi" value={item.accommodation} /><Meta label="Estimasi layanan" value={item.service ? `Mulai ${formatRupiah(item.service.price)}` : '-'} /></div><p className="mt-2 text-[10px] text-slate-500">ID tiket: <span className="font-mono font-bold text-slate-700 dark:text-slate-300">{item.id}</span></p></Card>;
  }
  const item = entry.item;
  return <Card><CardHeader icon={<BedDouble size={16} />} title={`Rawat Inap — ${item.petName}`} subtitle={formatDateID(item.admissionDate)} inpatientStatus={item.status === 'Sudah Pulang' ? 'Sudah Pulang' : 'Perawatan Aktif'} /></Card>;
}

function CardHeader({ icon, title, subtitle, status, inpatientStatus, appointment }: { icon: React.ReactNode; title: string; subtitle: string; status?: ReservationStatus; inpatientStatus?: Inpatient['status']; appointment?: Appointment }) {
  const label = inpatientStatus || (appointment?.status === 'Waiting' && appointment.confirmedAt ? 'Confirmed' : appointment?.status) || status || 'Waiting';
  const tone: BadgeTone = label === 'Completed' || label === 'Sudah Pulang' ? 'emerald' : label === 'Cancelled' ? 'slate' : label === 'Kritis' ? 'rose' : label === 'In_Progress' || label === 'Perawatan Aktif' ? 'amber' : 'brand';
  return <div className="flex flex-wrap items-start justify-between gap-3"><div className="flex items-start gap-3"><div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-950/50 dark:text-brand-300">{icon}</div><div><h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">{title}</h4><p className="mt-0.5 flex items-center gap-1 text-[10px] text-slate-500"><CalendarDays size={11} /> {subtitle}</p></div></div><Badge tone={tone}>{publicStatus(label)}</Badge></div>;
}

function Meta({ label, value }: { label: string; value: string }) { return <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/60"><p className="text-[9px] font-bold tracking-wide text-slate-400 uppercase">{label}</p><p className="mt-0.5 text-[11px] font-semibold leading-relaxed text-slate-700 dark:text-slate-200">{value}</p></div>; }
function AppointmentProgress({ appointment }: { appointment: Appointment }) { const active = appointment.status === 'Cancelled' ? -1 : appointment.status === 'Completed' ? 3 : appointment.status === 'In_Progress' ? 2 : appointment.confirmedAt ? 1 : 0; const labels = ['Booking', 'Dikonfirmasi', 'Check-in', 'Selesai']; return <div className="mt-4 grid grid-cols-4 gap-1">{labels.map((label, index) => <div key={label} className="text-center"><div className={`mx-auto h-2.5 w-2.5 rounded-full ${index <= active ? 'bg-brand-600' : 'bg-slate-200 dark:bg-slate-700'}`} /><div className={`mx-auto mt-[-6px] h-0.5 w-full ${index <= active ? 'bg-brand-400' : 'bg-slate-200 dark:bg-slate-700'}`} /><p className={`mt-2 text-[9px] font-bold ${index === active ? 'text-brand-700 dark:text-brand-300' : 'text-slate-400'}`}>{label}</p></div>)}</div>; }
function normalizePhone(value: string): string { return toWAPhone(value).replace(/\D/g, ''); }
function publicStatus(status: string): string { return ({ Waiting: 'Menunggu Konfirmasi', Confirmed: 'Terkonfirmasi', In_Progress: 'Sedang Diperiksa', Completed: 'Selesai', Cancelled: 'Dibatalkan' } as Record<string, string>)[status] || status; }
