import type { LocalRepository } from '../../data-layer/local-repository';
import { localOperations } from '../../data-layer';
import { generateId } from '../../lib/format';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import { Select } from '../../components/ui/Input';
import { field, ServiceForm } from './ServiceForm';

export default function ShiftExchangePanel({ data, save, pending, canCreate, canApprove, canEdit }: {
  data: Awaited<ReturnType<LocalRepository['workforceData']>>;
  save: (action: () => Promise<void>) => void;
  pending: boolean;
  canCreate: boolean;
  canApprove: boolean;
  canEdit: boolean;
}) {
  return <div className="grid gap-4 lg:grid-cols-2">
    <Card className="space-y-3">
      <h3>Ajukan tukar shift</h3>
      <ServiceForm label="Kirim ke rekan" disabled={pending || !canCreate} onSubmit={form =>
        save(async () => localOperations().requestShiftExchange(generateId('SWAP'), field(form, 'offered'), field(form, 'requested')))}>
        {([['offered', 'Shift saya'], ['requested', 'Shift rekan']] as const).map(([name, label]) =>
          <label className="grid gap-1" key={name}>{label}<Select required name={name} defaultValue="">
            <option value="">Pilih shift</option>
            {data.exchangeOptions.filter(shift => (shift.assignee === data.staff) === (name === 'offered')).map(shift =>
              <option key={shift.id} value={shift.id}>{shift.date} · {shift.start}–{shift.end} · {shift.assignee}</option>)}
          </Select></label>)}
      </ServiceForm>
    </Card>
    <Card className="space-y-3">
      <h3>Riwayat pertukaran</h3>
      {data.exchanges.length === 0 && <p className="text-sm">Belum ada pengajuan.</p>}
      {data.exchanges.map(row => {
        const mayReview = row.status === 'Menunggu rekan' && row.to === data.staff && canEdit ||
          row.status === 'Menunggu supervisor' && data.manager && canEdit && canApprove;
        return <div key={row.id} className="space-y-2 border-t py-2">
          <p>{row.from} ↔ {row.to} · {row.status}</p>
          {data.exchangeOptions.filter(shift => [row.offeredId, row.requestedId].includes(shift.id)).map(shift =>
            <p key={shift.id} className="text-sm">{shift.date} · {shift.start}–{shift.end}</p>)}
          {mayReview && <div className="flex gap-2">
            <Button size="sm" disabled={pending} onClick={() => save(async () => localOperations().reviewShiftExchange(row.id, true))}>Setujui pertukaran</Button>
            <Button size="sm" variant="secondary" disabled={pending} onClick={() => save(async () => localOperations().reviewShiftExchange(row.id, false))}>Tolak</Button>
          </div>}
        </div>;
      })}
    </Card>
  </div>;
}
