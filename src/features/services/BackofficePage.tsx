import { purchaseReceipts } from '../../data-layer/backoffice';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRbac } from '../../app/useRbac';
import { localOperations } from '../../data-layer';
import { formatRupiah, generateId, todayISO } from '../../lib/format';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import { Select } from '../../components/ui/Input';
import { field, FormField, ServiceForm } from './ServiceForm';
import { useServiceMutation } from './useServiceMutation';

export default function BackofficePage() {
  const { can } = useRbac();
  const query = useQuery({ queryKey: ['backoffice'], queryFn: () => localOperations().backofficeData() });
  const mutation = useServiceMutation();
  const [supplierId, setSupplierId] = useState(() => generateId('SUP'));
  const [purchaseId, setPurchaseId] = useState(() => generateId('PO'));
  const [countId, setCountId] = useState(() => generateId('OPN'));
  const [countItem, setCountItem] = useState('');
  const [tab, setTab] = useState<'purchase' | 'count' | 'ledger'>('purchase');
  if (query.isPending) return <p role="status">Memuat pembelian dan inventaris…</p>;
  if (query.error) return <p role="alert">{query.error.message}</p>;
  const { purchases, suppliers, inventory, movements } = query.data!;
  const selected = inventory.find((item) => item.id === countItem);
  const low = inventory.filter((item) => item.stock - item.reserved <= item.minStock);
  const expired = purchases.flatMap(purchaseReceipts).filter((receipt) => receipt.expiry && receipt.expiry < todayISO());
  const value = inventory.reduce((sum, item) => sum + item.stock * (item.purchasePrice ?? 0), 0);
  const vendorPicker = <label className="grid gap-1">Supplier<Select name="supplier" required defaultValue=""><option value="">Pilih supplier</option>{suppliers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select></label>;
  return <div className="space-y-4">
    <h2 className="font-display text-2xl font-bold">Pembelian & Stok</h2>
    {mutation.error && <p role="alert" className="text-rose-700 dark:text-rose-300">{mutation.error.message}</p>}
    <div className="grid gap-3 sm:grid-cols-3">
      <Card><p className="text-sm">Estimasi nilai stok</p><p className="font-bold">{formatRupiah(value)}</p></Card>
      <Card><p className="text-sm">Barang mencapai stok minimum</p><p className="font-bold">{low.length}</p></Card>
      <Card><p className="text-sm">Batch diterima yang melewati kedaluwarsa</p><p className="font-bold">{expired.length}</p></Card>
    </div>
    <div className="flex flex-wrap gap-2" aria-label="Tampilan pembelian dan stok">
      {([['purchase', 'Pembelian'], ['count', 'Opname'], ['ledger', 'Mutasi stok']] as const).map(([key,label]) => <Button key={key} size="sm" variant={tab === key ? 'primary' : 'secondary'} aria-pressed={tab === key} onClick={() => setTab(key)}>{label}</Button>)}
    </div>
    {tab === 'purchase' && <>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-3"><h3 className="font-bold">Supplier</h3>
          <ul>{suppliers.map((supplier) => <li key={supplier.id} className="py-1 text-sm">{supplier.name} · {supplier.contact}</li>)}</ul>
          <ServiceForm key={supplierId} label="Tambah supplier" disabled={!can('create') || mutation.isPending} onSubmit={(form) => mutation.mutate(() => localOperations().saveSupplier({
            id: supplierId, name: field(form, 'name'), contact: field(form, 'contact'),
          }), { onSuccess: () => setSupplierId(generateId('SUP')) })}>
            <FormField label="Nama supplier" name="name" /><FormField label="Kontak supplier" name="contact" />
          </ServiceForm>
        </Card>
        <Card className="space-y-3"><h3 className="font-bold">Purchase order</h3>
          <ServiceForm key={purchaseId} label="Buat PO" disabled={!can('create') || mutation.isPending || !suppliers.length} onSubmit={(form) => mutation.mutate(() => localOperations().orderPurchase({
            id: purchaseId, supplierId: field(form, 'supplier'), itemId: field(form, 'item'), quantity: Number(form.get('quantity')), unitCost: Number(form.get('cost')),
          }), { onSuccess: () => setPurchaseId(generateId('PO')) })}>
            {vendorPicker}
            <label className="grid gap-1">Barang<Select name="item" required defaultValue=""><option value="">Pilih barang</option>{inventory.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select></label>
            <FormField label="Jumlah dipesan" name="quantity" type="number" min={1} /><FormField label="Harga beli per unit (Rp)" name="cost" type="number" min={0} />
          </ServiceForm>
        </Card>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">{purchases.map((order) => <PurchaseCard key={order.id} order={order} pending={mutation.isPending} canApprove={can('approve')} save={(action, after) => mutation.mutate(action, { onSuccess: after })} />)}</div>
    </>}
    {tab === 'count' && <Card className="space-y-3">
      <label className="grid gap-1">Barang<Select value={countItem} onChange={(e) => { setCountItem(e.target.value); setCountId(generateId('OPN')); }}><option value="">Pilih barang</option>
        {inventory.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.stock} {item.unit}</option>)}
      </Select></label>
      {selected && <div className="grid gap-4 sm:grid-cols-2">
        <ServiceForm key={countId} label="Catat hasil opname" disabled={!can('approve') || mutation.isPending} onSubmit={(form) => mutation.mutate(() => localOperations().stockCount(countId, selected.id, Number(form.get('quantity')), selected.stock, field(form, 'reason')),
          { onSuccess: () => setCountId(generateId('OPN')) })}>
          <p className="text-sm">Saldo {selected.stock} · Dipesan Shop {selected.reserved}</p>
          <FormField label="Jumlah fisik" name="quantity" type="number" min={0} value={selected.stock} /><FormField label="Alasan penyesuaian" name="reason" />
        </ServiceForm>
        <ServiceForm key={selected.id} label="Simpan detail inventaris" disabled={!can('edit') || mutation.isPending} onSubmit={(form) => mutation.mutate(() => localOperations().saveItemAttributes(selected.id, field(form, 'sku'), field(form, 'location')))}>
          <FormField label="SKU" name="sku" required={false} value={selected.sku} /><FormField label="Lokasi penyimpanan" name="location" required={false} value={selected.storageLocation} />
        </ServiceForm>
      </div>}
    </Card>}
    {tab === 'ledger' && <Card className="overflow-x-auto">
      {!movements.length ? <p>Belum ada mutasi stok.</p> : <table className="w-full text-left text-sm">
        <thead><tr>{['Waktu','Barang','Perubahan','Saldo','Sumber','PIC'].map((label) => <th scope="col" className="p-2" key={label}>{label}</th>)}</tr></thead>
        <tbody>{[...movements].reverse().map((row) => <tr className="border-t dark:border-slate-700" key={row.id}>
          <td className="p-2">{row.timestamp.slice(0, 10)}</td><td className="p-2">{inventory.find((item) => item.id === row.itemId)?.name ?? row.itemId}</td>
          <td className="p-2">{row.delta}</td><td className="p-2">{row.balance}</td><td className="p-2">{row.reason} · {row.sourceId}</td><td className="p-2">{row.pic}</td>
        </tr>)}</tbody>
      </table>}
    </Card>}
  </div>;
}

function PurchaseCard({ order, pending, canApprove, save }: {
  order: import('../../data-layer/backoffice').PurchaseOrder;
  pending: boolean;
  canApprove: boolean;
  save: (action: () => Promise<void>, after?: () => void) => void;
}) {
  const [receiptId, setReceipt] = useState(() => generateId('RCV'));
  const receipts = purchaseReceipts(order);
  const remaining = order.quantity - receipts.reduce((sum, item) => sum + item.quantity, 0);
  return <Card className="space-y-2">
    <div className="flex flex-wrap gap-2"><h3 className="font-bold">{order.itemName} · {order.supplier.name}</h3><Badge tone="brand">{order.status}</Badge></div>
    <p className="break-all text-sm">{order.id} · {order.date} · {order.quantity} × {formatRupiah(order.unitCost)}</p>
    {receipts.map((receipt) => <p key={receipt.id} className="text-sm">Diterima {receipt.quantity} · Batch {receipt.batch} · Kedaluwarsa {receipt.expiry || '—'} · {receipt.actor}</p>)}
    {['Dipesan','Diterima Sebagian'].includes(order.status) && <details><summary>Periksa dan terima barang</summary>
      <ServiceForm key={receiptId} label="Catat penerimaan" disabled={!canApprove || pending} onSubmit={(form) => save(() =>
        localOperations().receivePurchase(order.id, field(form, 'batch'), field(form, 'expiry'), Number(form.get('quantity')), receiptId), () => setReceipt(generateId('RCV')))}>
        <FormField label="Jumlah diterima" name="quantity" type="number" min={1} value={remaining} />
        <FormField label="Batch" name="batch" /><FormField label="Kedaluwarsa" name="expiry" type="date" required={false} />
      </ServiceForm>
      <Button variant="secondary" className="mt-3" disabled={!canApprove || pending} onClick={() => save(() => localOperations().cancelPurchase(order.id))}>Batalkan sisa PO</Button>
    </details>}
  </Card>;
}
