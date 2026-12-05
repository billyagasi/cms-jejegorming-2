import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRbac } from '../../app/useRbac';
import { useAppStore } from '../../app/store';
import { localOperations } from '../../data-layer';
import { currentCustomer } from '../../data-layer/customers';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Card from '../../components/ui/Card';
import { Select } from '../../components/ui/Input';
import { field, FormField, ServiceForm } from './ServiceForm';
import { useServiceMutation } from './useServiceMutation';
import { downloadPdf } from './documentPdf';

export default function DocumentsPage({ section }: { section?: 'transactions' | 'medical' }) {
  const { isAuthenticated, can } = useRbac();
  const staff = !section && isAuthenticated;
  const customer = currentCustomer();
  const setTab = useAppStore((state) => state.setTab);
  const [pet, setPet] = useState('');
  const query = useQuery({ queryKey: ['documents', staff, customer?.id], enabled: staff || !!customer, queryFn: () => localOperations().documentHistory(staff) });
  const mutation = useServiceMutation();
  if (!staff && !customer) return <Card className="space-y-3"><h2 className="text-xl font-bold">Riwayat & Dokumen</h2>
    <p>Masuk untuk melihat riwayat layanan dan invoice akun Anda.</p><Button onClick={() => setTab('home')}>Masuk ke akun pelanggan</Button></Card>;
  const history = (query.data?.history ?? []).filter((record) => {
    if (section === 'transactions') return record.kind === 'Invoice';
    if (section === 'medical') return record.kind !== 'Invoice' && record.kind !== 'Hotel';
    return true;
  });
  const documents = query.data?.documents ?? [];
  const ids = [...new Set(history.flatMap((record) => record.petIds))];
  const visible = history.filter((record) => !pet || record.petIds.includes(pet));
  return <div className="space-y-4">
    <h2 className="font-display text-xl font-semibold">{section === 'transactions' ? 'Riwayat transaksi' : section === 'medical' ? 'Riwayat perawatan' : 'Riwayat & Dokumen'}</h2>
    {!!ids.length && <label className="grid max-w-sm gap-1">Hewan<Select value={pet} onChange={(e) => setPet(e.target.value)}>
      <option value="">Semua hewan</option>
      {ids.map((id) => <option key={id} value={id}>{customer?.pets.find((item) => item.id === id)?.name ?? id}</option>)}
    </Select></label>}
    {(query.error || mutation.error) && <p role="alert">{(query.error ?? mutation.error)?.message}</p>}
    {query.isPending ? <p role="status">Memuat riwayat…</p> : !query.isError && !visible.length && <p>{section === 'transactions' ? 'Belum ada transaksi.' : 'Belum ada riwayat.'}</p>}
    <div className="grid gap-3 lg:grid-cols-2">{visible.map((record) => {
      const versions = documents.filter((doc) => doc.id === record.id);
      return <Card className="space-y-2" key={record.id}>
        <div className="flex flex-wrap gap-2"><h3 className="font-bold">{record.title}</h3><Badge tone="brand">{record.status}</Badge></div>
        <p className="text-sm">{record.date.slice(0, 10)} · {record.rows.find(([label]) => label === 'Hewan')?.[1]}</p>
        <details className="text-sm"><summary>Rincian</summary><dl className="mt-2 grid gap-1">
          {record.rows.map(([label, value], index) => <div key={index}><dt className="inline font-semibold">{label} · </dt><dd className="inline">{value}</dd></div>)}
        </dl></details>
        {versions.map((doc) => <Button key={doc.version} size="sm" variant="secondary" disabled={mutation.isPending || (staff && !can('export'))}
          onClick={() => mutation.mutate(async () => downloadPdf(await localOperations().downloadDocument(doc.number, doc.version, staff)))}>Unduh PDF v{doc.version}</Button>)}
        {staff && record.final && can('export') && <details className="text-sm"><summary>{versions.length ? 'Terbitkan revisi PDF' : 'Terbitkan PDF'}</summary>
          <ServiceForm label="Terbitkan dan unduh" disabled={mutation.isPending} onSubmit={(form) => mutation.mutate(async () => downloadPdf(await localOperations().issueDocument(record.id, field(form, 'reason'))))}>
            {!!versions.length && <FormField label="Alasan revisi" name="reason" />}
          </ServiceForm>
        </details>}
      </Card>;
    })}</div>
  </div>;
}
