import ShiftExchangePanel from './ShiftExchangePanel';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRbac } from '../../app/useRbac';
import { localOperations } from '../../data-layer';
import { formatRupiah, generateId, todayISO } from '../../lib/format';
import type { Member, Payroll } from '../../data-layer/backoffice';
import { useAppConfig } from '../../data-layer/hooks';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import { Select } from '../../components/ui/Input';
import { field, FormField, ServiceForm } from './ServiceForm';
import { useServiceMutation } from './useServiceMutation';
import { downloadPdf } from './documentPdf';

type Data = Awaited<ReturnType<ReturnType<typeof localOperations>['workforceData']>>;
type Save = (action: () => Promise<void>) => void;

function Assignee({ data }: { data: Data }) {
  return <label className="grid gap-1">Akun staf<Select name="assignee" required defaultValue=""><option value="">Pilih staf</option>{data.people.map((name) => <option key={name}>{name}</option>)}</Select></label>;
}

export default function WorkforcePage() {
  const { session, can } = useRbac();
  const query = useQuery({ queryKey: ['workforce', session?.username], queryFn: () => localOperations().workforceData() });
  const mutation = useServiceMutation();
  const [tab, setTab] = useState<'serving' | 'exchanges' | 'leave' | 'payroll' | 'points'>('serving');
  if (query.isPending) return <p role="status">Memuat jadwal dan data staf…</p>;
  if (query.error) return <p role="alert">{query.error.message}</p>;
  const data = query.data!;
  const save: Save = (action) => mutation.mutate(action);
  return <div className="space-y-4">
    <h2 className="font-display text-2xl font-bold">Staf & Membership</h2>
    {mutation.error && <p role="alert" className="text-rose-700 dark:text-rose-300">{mutation.error.message}</p>}
    <div className="flex flex-wrap gap-2">
      {([['serving','Tugas dan shift'],['exchanges','Tukar shift'],['leave','Cuti'],['payroll','Komisi dan payroll'],['points','Membership']] as const).filter(([key]) => key !== 'points' || data.manager)
        .map(([key,label]) => <Button key={key} size="sm" aria-pressed={tab === key} variant={tab === key ? 'primary' : 'secondary'} onClick={() => setTab(key)}>{label}</Button>)}
    </div>
    {tab === 'serving' && <div className="grid gap-4 lg:grid-cols-2">
      <Card className="space-y-3"><h3 className="font-bold">Tugas staf</h3>
        {data.manager && <details><summary>Beri tugas</summary><ServiceForm label="Simpan tugas" disabled={!can('create') || mutation.isPending} onSubmit={(form) => save(() => localOperations().assignTask({
          id: generateId('TSK'), assignee: field(form, 'assignee'), name: field(form, 'name'), due: field(form, 'due'), status: 'Pending',
        }))}><Assignee data={data} /><FormField label="Tugas" name="name" /><FormField label="Tenggat" name="due" type="datetime-local" /></ServiceForm></details>}
        {!data.tasks.length && <p className="text-sm">Belum ada tugas.</p>}
        {data.tasks.map((task) => <div key={task.id} className="border-t py-2 dark:border-slate-700">
          <div className="flex flex-wrap gap-2"><p className="font-medium">{task.name}</p><Badge tone="brand">{task.status}</Badge></div>
          <p className="text-sm">{task.assignee} · {task.due.replace('T',' ')}</p>
          {task.assignee === data.staff && task.status !== 'Completed' && <Button size="sm" variant="secondary" disabled={!can('edit') || mutation.isPending}
            onClick={() => save(() => localOperations().advanceTask(task.id))}>{task.status === 'Pending' ? 'Mulai tugas' : 'Selesaikan tugas'}</Button>}
        </div>)}
      </Card>
      <Card className="space-y-3"><h3 className="font-bold">Jadwal dan absensi</h3>
        {data.manager && <details><summary>Jadwalkan shift</summary><ServiceForm label="Simpan shift" disabled={!can('create') || mutation.isPending} onSubmit={(form) => save(() => localOperations().assignShift({
          id: generateId('SHIFT'), assignee: field(form, 'assignee'), date: field(form, 'date'), start: field(form, 'start'), end: field(form, 'end'),
        }))}><Assignee data={data} /><FormField label="Tanggal shift" name="date" type="date" value={todayISO()} />
          <div className="grid grid-cols-2 gap-2"><FormField label="Jam mulai" name="start" type="time" /><FormField label="Jam selesai" name="end" type="time" /></div>
        </ServiceForm></details>}
        {!data.shifts.length && <p className="text-sm">Belum ada shift.</p>}
        {[...data.shifts].sort((a,b) => a.date.localeCompare(b.date)).map((shift) => <div key={shift.id} className="space-y-1 border-t py-2 dark:border-slate-700">
          <p className="font-medium">{shift.date} · {shift.start}–{shift.end} · {shift.assignee}</p>
          <p className="text-sm">{shift.cancelledAt ? 'Dibatalkan' : shift.confirmed ? 'Dikonfirmasi' : 'Menunggu konfirmasi'} · Masuk {shift.clockIn ? new Date(shift.clockIn).toLocaleTimeString('id-ID') : '—'} · Keluar {shift.clockOut ? new Date(shift.clockOut).toLocaleTimeString('id-ID') : '—'}</p>
          {data.manager && !shift.cancelledAt && !shift.clockIn && shift.date >= todayISO() && <Button size="sm" variant="secondary"
            disabled={!can('approve') || mutation.isPending} onClick={() => save(() => localOperations().cancelShift(shift.id))}>Batalkan shift</Button>}
          {!shift.cancelledAt && shift.assignee === data.staff && !shift.clockOut && (!shift.confirmed || shift.date === todayISO()) && <Button size="sm" variant="secondary" disabled={!can('edit') || mutation.isPending}
            onClick={() => save(() => localOperations().attendShift(shift.id, !shift.confirmed ? 'confirmed' : !shift.clockIn ? 'clockIn' : 'clockOut'))}>{!shift.confirmed ? 'Konfirmasi shift' : !shift.clockIn ? 'Absen masuk' : 'Absen pulang'}</Button>}
        </div>)}
      </Card>
    </div>}
    {tab === 'exchanges' && <ShiftExchangePanel data={data} save={save} pending={mutation.isPending} canCreate={can('create')} canEdit={can('edit')} canApprove={can('approve')} />}
    {tab === 'leave' && <div className="grid gap-4 lg:grid-cols-2">
      <Card className="space-y-3"><h3 className="font-bold">Ajukan cuti</h3><ServiceForm label="Ajukan cuti" disabled={!can('create') || mutation.isPending}
        onSubmit={(form) => save(() => localOperations().requestLeave(generateId('CUTI'), field(form, 'from'), field(form, 'to'), field(form, 'reason')))}>
        <FormField label="Mulai cuti" name="from" type="date" value={todayISO()} /><FormField label="Akhir cuti" name="to" type="date" /><FormField label="Alasan cuti" name="reason" />
      </ServiceForm></Card>
      <Card className="space-y-3"><h3 className="font-bold">Pengajuan cuti</h3>
        {!data.leaves.length && <p className="text-sm">Belum ada pengajuan.</p>}
        {data.leaves.map((leave) => <div className="space-y-1 border-t py-2 dark:border-slate-700" key={leave.id}>
          <p>{leave.assignee} · {leave.from} hingga {leave.to}</p><p className="text-sm">{leave.reason}</p><Badge tone="brand">{leave.status}</Badge>
          {data.manager && leave.status === 'Diajukan' && <div className="flex gap-2"><Button size="sm" disabled={!can('approve') || mutation.isPending} onClick={() => save(() => localOperations().reviewLeave(leave.id, true))}>Setujui</Button>
            <Button size="sm" variant="secondary" disabled={!can('approve') || mutation.isPending} onClick={() => save(() => localOperations().reviewLeave(leave.id, false))}>Tolak</Button></div>}
        </div>)}
      </Card>
    </div>}
    {tab === 'payroll' && <PayrollPanel data={data} save={save} pending={mutation.isPending} />}
    {tab === 'points' && data.manager && <MembershipPanel data={data} save={save} pending={mutation.isPending} />}
  </div>;
}

function slip(row: Payroll) {
  return downloadPdf({
    id: row.id, number: row.id, version: 1, date: row.month, issuedAt: row.at, title: 'Slip gaji', kind: 'Payroll',
    status: 'Terbit', petIds: [], final: true, rows: [['Akun staf', row.assignee], ['Periode', row.month],
      ['Gaji pokok', formatRupiah(row.base)], ['Komisi', `${row.completedSteps} × ${formatRupiah(row.commissionRate)}`],
      ['Tunjangan', formatRupiah(row.allowance)], ['Potongan', formatRupiah(row.deductions)], ['Gaji bersih', formatRupiah(row.net)],
      ['Diterbitkan oleh', row.actor]],
  });
}

function PayrollPanel({ data, save, pending }: { data: Data; save: Save; pending: boolean }) {
  const { can } = useRbac();
  const { data: config } = useAppConfig();
  return <div className="grid gap-4 lg:grid-cols-2">
    {data.manager && <Card className="space-y-3"><h3 className="font-bold">Terbitkan slip bulanan</h3>
      <ServiceForm label="Terbitkan slip" disabled={!can('finalize') || pending} onSubmit={(form) => save(() => localOperations().createPayroll({
        assignee: field(form, 'assignee'), month: field(form, 'month'), base: Number(form.get('base')),
        groomingPic: field(form, 'pic'), commissionRate: Number(form.get('rate')), allowance: Number(form.get('allowance')), deductions: Number(form.get('deductions')),
      }))}>
        <Assignee data={data} /><FormField label="Periode" name="month" type="month" value={todayISO().slice(0,7)} />
        <label className="grid gap-1">Nama PIC grooming<Select name="pic"><option value="">Gunakan username staf</option>{config?.staffOptions.map((name) => <option key={name}>{name}</option>)}</Select></label>
        <FormField label="Gaji pokok (Rp)" name="base" type="number" min={0} />
        <FormField label="Komisi per tahap selesai (Rp)" name="rate" type="number" min={0} value={0} />
        <FormField label="Tunjangan dan lembur (Rp)" name="allowance" type="number" min={0} value={0} />
        <FormField label="Total potongan (Rp)" name="deductions" type="number" min={0} value={0} />
      </ServiceForm>
    </Card>}
    <Card className="space-y-3"><h3 className="font-bold">Slip tersimpan</h3>
      {!data.payroll.length && <p className="text-sm">Belum ada slip.</p>}
      {data.payroll.map((row) => <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 border-t py-2 dark:border-slate-700">
        <p>{row.assignee} · {row.month} · {formatRupiah(row.net)}</p>
        <Button size="sm" variant="secondary" disabled={!can('export') || pending} onClick={() => save(() => slip(row))}>Unduh slip</Button>
      </div>)}
    </Card>
  </div>;
}

function MembershipPanel({ data, save, pending }: { data: Data; save: Save; pending: boolean }) {
  const { can } = useRbac();
  const [customer, setCustomer] = useState('');
  const member = data.members.find((item) => item.id === customer);
  const entries = data.points.filter((item) => item.customerId === customer);
  return <Card className="space-y-3"><label className="grid gap-1">Pelanggan<Select value={customer} onChange={(e) => setCustomer(e.target.value)}>
    <option value="">Pilih pelanggan</option>{data.members.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select></label>
    {member && <>
      <p className="font-bold">{member.tier} · {entries.reduce((sum, item) => sum + item.delta, 0)} poin</p>
      <div className="grid gap-4 lg:grid-cols-2">
        <ServiceForm key={member.id + member.tier} label="Simpan tingkat" disabled={!can('edit') || pending} onSubmit={(form) => save(() => localOperations().setMemberTier(customer, field(form, 'tier') as Member['tier']))}>
          <label className="grid gap-1">Tingkat membership<Select name="tier" defaultValue={member.tier}><option>Regular</option><option>Silver</option><option>Gold</option></Select></label>
        </ServiceForm>
        <ServiceForm key={member.id} label="Catat poin atau penukaran" disabled={!can('approve') || pending} onSubmit={(form) => save(() => localOperations().changePoints({
          id: generateId('PTS'), customerId: customer, delta: Number(form.get('points')) * (field(form, 'kind') === 'redeem' ? -1 : 1),
          reason: field(form, 'reason'), source: field(form, 'source') || undefined,
        }))}>
          <label className="grid gap-1">Jenis mutasi<Select name="kind"><option value="earn">Poin masuk</option><option value="redeem">Penukaran</option></Select></label>
          <label className="grid gap-1">Invoice sumber poin masuk<Select name="source"><option value="">Pilih invoice</option>{data.invoices.filter((item) => item.customerId === customer).map((item) => <option key={item.id}>{item.id}</option>)}</Select></label>
          <FormField label="Jumlah poin" name="points" type="number" min={1} /><FormField label="Alasan atau benefit penukaran" name="reason" />
        </ServiceForm>
      </div>
      <ul className="space-y-2">{entries.map((entry) => <li key={entry.id} className="flex flex-wrap items-center gap-2 border-t py-2 text-sm dark:border-slate-700">
        <p>{entry.date.slice(0, 10)} · {entry.delta > 0 ? '+' : ''}{entry.delta} · {entry.reason} · {entry.actor}</p>
        {!entry.reversalOf && !entries.some((item) => item.reversalOf === entry.id) && <Button size="sm" variant="secondary" disabled={!can('approve') || pending}
          onClick={() => save(() => localOperations().changePoints({ id: generateId('PTS'), customerId: customer, delta: 0, reason: `Koreksi: ${entry.reason}`, reversalOf: entry.id }))}>Balikkan mutasi</Button>}
      </li>)}</ul>
    </>}
  </Card>;
}
