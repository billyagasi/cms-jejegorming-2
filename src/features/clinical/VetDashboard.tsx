import { useAppStore, type TabId } from '../../app/store';
import { useRbac } from '../../app/useRbac';
import { useAppointments, useClinicalFollowUps, useInpatients, useSurgeries } from '../../data-layer/hooks';
import { todayISO } from '../../lib/format';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';

export default function VetDashboard() {
  const { isTabAllowed } = useRbac();
  const setTab = useAppStore(state => state.setTab);
  const appointments = useAppointments();
  const inpatients = useInpatients();
  const surgeries = useSurgeries();
  const followUps = useClinicalFollowUps();
  const today = todayISO();
  const groups: { tab: TabId; name: string; rows: { id: string; title: string; detail: string }[] }[] = [
    { tab: 'appointments', name: 'Antrean klinik hari ini', rows: (appointments.data ?? [])
      .filter(row => row.date === today && !['Completed', 'Cancelled'].includes(row.status))
      .map(row => ({ id: row.id, title: row.pets.map(pet => pet.petName).join(', '), detail: `${row.timeSlot} · ${row.doctorName ?? 'Dokter belum dipilih'}` })) },
    { tab: 'inpatients', name: 'Rawat inap aktif', rows: (inpatients.data ?? []).filter(row => row.status !== 'Sudah Pulang')
      .map(row => ({ id: row.id, title: row.petName, detail: `${row.cageNumber} · ${row.status}` })) },
    { tab: 'surgeries', name: 'Agenda operasi', rows: (surgeries.data ?? []).filter(row => row.date >= today && !['Selesai', 'Dibatalkan'].includes(row.status))
      .map(row => ({ id: row.id, title: row.patient.petName, detail: `${row.date} · ${row.time} · ${row.status}` })) },
    { tab: 'reminder', name: 'Kontrol tertunda', rows: (followUps.data ?? []).filter(row => row.status === 'Pending')
      .map(row => ({ id: row.id, title: row.patient.petName, detail: `${row.followUpDate} · ${row.sourceType}` })) },
  ];
  return <div className="space-y-4">
    <h2 className="text-2xl">Dasbor Dokter</h2>
    {[appointments, inpatients, surgeries, followUps].some(query => query.isError) && <p role="alert">Sebagian data klinis gagal dimuat.</p>}
    <div className="grid gap-4 md:grid-cols-2">
      {groups.filter(group => isTabAllowed(group.tab)).map(group => <Card key={group.tab} className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3>{group.name}</h3>
          <Button size="sm" variant="secondary" onClick={() => setTab(group.tab)}>Buka {group.name.toLowerCase()}</Button>
        </div>
        {group.rows.length ? <ul className="divide-y divide-slate-200 dark:divide-slate-700">{group.rows.slice(0, 5).map(row =>
          <li key={row.id} className="py-2"><strong>{row.title}</strong><p className="text-sm">{row.detail}</p></li>)}</ul>
          : <p className="text-sm">Belum ada data untuk ditampilkan.</p>}
        {group.rows.length > 5 && <p className="text-sm">{group.rows.length - 5} lainnya tersedia di modul.</p>}
      </Card>)}
    </div>
  </div>;
}
