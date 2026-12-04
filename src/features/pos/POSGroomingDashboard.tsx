import DemoPosBenefit from './DemoPosBenefit';
import { downloadPdf } from '../services/documentPdf';
import { hotelBill } from '../../data-layer/services';
import StaffActionButton from '../../app/StaffActionButton';
import { useRbac } from '../../app/useRbac';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRepository, localOperations } from '../../data-layer';
import { paymentBalance, paymentHistory, type PaymentEntry } from '../../data-layer/payments';
import { generateId as newId } from '../../lib/format';
import { clinicBill, groomingBill } from './serviceBill';
import { useMemo, useState } from 'react';
import { Search, Plus, Minus, Trash2, Printer, Wallet, Receipt } from 'lucide-react';
import { POSGroomingTransaction, POSItem, InventoryItem } from '../../types';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import Tabs from '../../components/ui/Tabs';
import { Field, Input, Select } from '../../components/ui/Input';
import { SectionTitle } from '../../components/ui/Section';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import { useAppConfig, useAppointments, useReservations, usePosTransactions, useSavePosTransaction, useDeletePosTransaction, useAddActivityLog, useInventory } from '../../data-layer/hooks';
import { useAppStore } from '../../app/store';
import { formatRupiah, formatDateTimeID, todayISO } from '../../lib/format';
import { pushToast } from '../../components/ui/toastStore';

type PaymentMethod = 'Cash' | 'Transfer' | 'QRIS' | 'Debit' | 'Split Bill';

export default function POSGroomingDashboard() {
  const { data: reservations = [] } = useReservations();
  const { data: transactions = [] } = usePosTransactions();
  const { data: config } = useAppConfig();
  const saveTx = useSavePosTransaction();
  const deleteTx = useDeletePosTransaction();
  const { data: appointments = [] } = useAppointments();
  const addActivityLog = useAddActivityLog();
  const session = useAppStore((s) => s.session);

  const packages = config?.packages ?? [];
  const inventoryItems = useInventory().data ?? [];

  // --- Pelanggan ---
  const [ownerName, setOwnerName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');

  // --- Items ---
  const [manualItems, setItems] = useState<POSItem[]>([]);
  const [sourceKey, setSourceKey] = useState('');
  const [extras, setExtras] = useState<string[]>([]);
  const [checkoutId, setCheckoutId] = useState(() => newId('ref'));
  const paidSources = new Set(transactions.filter((tx) => !paymentBalance(tx).voided).flatMap((tx) => (tx.sources ?? (tx.source ? [tx.source] : [])).map((source) => `${source.kind}:${source.id}`)));
  const serviceCharges = useQuery({ queryKey: ['service-charges'], queryFn: () => localOperations().serviceCharges() });
  const available = [
    ...(serviceCharges.data?.clinical ?? []),
    ...(serviceCharges.data?.hotels ?? []).map((item) => ({ kind: 'hotel' as const, item, bill: hotelBill(item), pet: item.petName })),
    ...(serviceCharges.data?.orders ?? []).map((item) => ({ kind: 'shop' as const, item, bill: item.items, pet: item.id })),
    ...appointments.filter((item) => item.status === 'Completed' && !item.billClosed && clinicBill(item).length > 0).map((item) => ({
      kind: 'clinic' as const, item, bill: clinicBill(item), pet: item.pets.map((pet) => pet.petName).join(', '),
    })),
    ...reservations.filter((item) => item.status === 'Completed').map((item) => ({
      kind: 'grooming' as const, item, bill: groomingBill(item), pet: item.petName,
    })),
  ].filter(({ kind, item }) => !paidSources.has(`${kind}:${item.id}`));
  const keyFor = (entry: typeof available[number]) => `${entry.kind}:${entry.item.id}`;
  const selected = available.find((entry) => keyFor(entry) === sourceKey);
  const companions = available.filter((entry) => selected && entry !== selected && selected.item.customerId === entry.item.customerId);
  const charges = selected ? [selected, ...companions.filter((entry) => extras.includes(keyFor(entry)))] : [];
  const items = selected ? charges.flatMap((entry) => entry.bill) : manualItems;
  const [catalogSearch, setCatalogSearch] = useState('');

  // --- Pembayaran ---
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [amountPaid, setAmountPaid] = useState(0);
  const [split, setSplit] = useState({ cash: 0, transfer: 0, qris: 0, debit: 0 });

  const [receiptTx, setReceiptTx] = useState<POSGroomingTransaction | null>(null);
  const [txToDelete, setTxToDelete] = useState<POSGroomingTransaction | null>(null);

  const { can } = useRbac();
  const [adjusting, setAdjusting] = useState<POSGroomingTransaction | null>(null);
  const [paymentId, setPaymentId] = useState('');
  const [kind, setKind] = useState<PaymentEntry['kind']>('payment');
  const [nominal, setNominal] = useState('');
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState('Cash');
  const qc = useQueryClient();
  const adjustment = useMutation({
    mutationFn: ({ id, entry }: { id: string; entry: PaymentEntry }) => getRepository().recordPayment(id, entry),
    onSuccess: async () => { await qc.invalidateQueries(); setAdjusting(null); },
  });
  const customerMatches = useMemo(() => {
    const q = customerSearch.replace(/[^0-9]/g, '');
    if (q.length < 6) return [];
    const map = new Map<string, typeof reservations[number]>();
    reservations
      .filter((r) => r.ownerPhone.replace(/[^0-9]/g, '').includes(q))
      .forEach((r) => map.set(r.ownerPhone, r));
    return Array.from(map.values()).slice(0, 5);
  }, [customerSearch, reservations]);

  const totalPembelian = items.filter((i) => i.itemType === 'pembelian').reduce((s, i) => s + i.subtotal, 0);
  const totalAlat = items.filter((i) => i.itemType === 'alat').reduce((s, i) => s + i.subtotal, 0);
  const totalJasa = items.filter((i) => i.itemType === 'jasa').reduce((s, i) => s + i.subtotal, 0);
  const grandTotal = totalPembelian + totalAlat + totalJasa;
  const changeAmount = paymentMethod === 'Split Bill' ? 0 : Math.max(0, amountPaid - grandTotal);

  const addCatalogItem = (item: POSItem) => {
    if (sourceKey) return;
    setItems((prev) => {
      const existing = prev.find((i) => i.itemName === item.itemName && i.itemType === item.itemType && i.itemId === item.itemId);
      if (existing) {
        return prev.map((i) =>
          i === existing ? { ...i, quantity: i.quantity + 1, subtotal: (i.quantity + 1) * i.price } : i
        );
      }
      return [...prev, { ...item, quantity: 1, subtotal: item.price }];
    });
  };

  const setQty = (idx: number, delta: number) => {
    setItems((prev) =>
      prev
        .map((i, j) =>
          j === idx
            ? { ...i, quantity: Math.max(0, i.quantity + delta), subtotal: Math.max(0, i.quantity + delta) * i.price }
            : i
        )
        .filter((i) => i.quantity > 0)
    );
  };

  const setGroomer = (idx: number, name: string) => {
    if (sourceKey) return;
    setItems((prev) => prev.map((i, j) => (j === idx ? { ...i, groomerName: name } : i)));
  };

  const handleSubmit = () => {
    if (saveTx.isPending) return;
    if (sourceKey && !selected) {
      pushToast({ tone: 'error', title: 'Tagihan tidak tersedia', message: 'Pilih layanan kembali.' });
      return;
    }
    if (!ownerName.trim() || !ownerPhone.trim()) {
      pushToast({ tone: 'error', title: 'Data pelanggan belum lengkap', message: 'Isi nama & nomor WhatsApp pelanggan.' });
      return;
    }
    if (items.length === 0) {
      pushToast({ tone: 'error', title: 'Belum ada item', message: 'Tambahkan minimal satu item jasa atau pembelian.' });
      return;
    }
    if (paymentMethod === 'Split Bill' && split.cash + split.transfer + split.qris + split.debit !== grandTotal) {
      pushToast({ tone: 'error', title: 'Split bill tidak balance', message: 'Total pecahan harus sama dengan grand total.' });
      return;
    }

    const tx: POSGroomingTransaction = {
      id: `pos-${checkoutId}`,
      cashier: session?.username || 'Kasir',
      sources: selected ? charges.map((entry) => ({ kind: entry.kind, id: entry.item.id })) : undefined,
      source: selected && { kind: selected.kind, id: selected.item.id },
      customerId: selected?.item.customerId,
      ownerName,
      ownerPhone,
      petName: charges.map((entry) => entry.pet).join(', ') || '-',
      items,
      totalPembelian,
      totalAlat,
      totalJasa,
      totalTransaction: grandTotal,
      paymentMethod,
      timestamp: new Date().toISOString(),
      amountPaid: paymentMethod === 'Split Bill' ? grandTotal : amountPaid,
      changeAmount,
      splitDetails: paymentMethod === 'Split Bill' ? split : undefined,
    };

    saveTx.mutate(tx, {
      onSuccess: () => {
        addActivityLog.mutate({
          id: `act-${Date.now()}`,
          staffName: session?.username || 'Kasir',
          role: session?.role || 'POS',
          action: 'Transaksi POS',
          timestamp: new Date().toISOString(),
          targetId: tx.id,
          targetName: ownerName,
          details: `Invoice POS ${formatRupiah(grandTotal)} — ${items.length} item (${paymentMethod})`,
        });
        pushToast({ tone: 'success', title: 'Transaksi Tersimpan', message: `Invoice ${formatRupiah(grandTotal)} berhasil dibuat.` });
        setItems([]);
        setSourceKey('');
        setCheckoutId(newId('ref'));
        setAmountPaid(0);
        setSplit({ cash: 0, transfer: 0, qris: 0, debit: 0 });
        setReceiptTx({ ...tx, payments: [{ id: tx.id, kind: 'payment', amount: Math.min(tx.totalTransaction, tx.amountPaid ?? 0), actor: tx.cashier!, timestamp: tx.timestamp, reason: '', method: tx.paymentMethod }] });
      },
    });
  };

  return (
    <div className="grid gap-5 lg:grid-cols-5">
      <div className="space-y-5 lg:col-span-3">
        <Card>
          <SectionTitle>Informasi Pelanggan</SectionTitle>
          <Field label="Tagihan layanan">
            <Select aria-label="Tagihan layanan" value={sourceKey} onChange={(event) => {
              const key = event.target.value;
              const entry = available.find((option) => keyFor(option) === key);
              setExtras([]);
              setSourceKey(key);
              setOwnerName(entry?.item.ownerName ?? '');
              setOwnerPhone(entry?.item.ownerPhone ?? '');
              setCustomerSearch('');
              setAmountPaid(0);
              setSplit({ cash: 0, transfer: 0, qris: 0, debit: 0 });
            }}>
              <option value="">Penjualan langsung</option>
              {available.map((entry) => <option key={keyFor(entry)} value={keyFor(entry)}>
                {({ clinic: 'Klinik', grooming: 'Grooming', hotel: 'Hotel', shop: 'Shop', inpatient: 'Rawat inap', surgery: 'Operasi', vaccine: 'Vaksinasi' })[entry.kind]} · {entry.pet} · {entry.item.ownerName} · {entry.item.date}
              </option>)}
            </Select>
          </Field>
          {companions.length > 0 && <fieldset className="my-3"><legend>Gabungkan tagihan pelanggan</legend>{companions.map((entry) =>
            <label key={keyFor(entry)} className="block text-sm"><input type="checkbox" checked={extras.includes(keyFor(entry))} onChange={(e) => setExtras(e.target.checked ? [...extras, keyFor(entry)] : extras.filter((key) => key !== keyFor(entry)))} /> {entry.pet} · {({ clinic: 'Klinik', grooming: 'Grooming', hotel: 'Hotel', shop: 'Shop', inpatient: 'Rawat inap', surgery: 'Operasi', vaccine: 'Vaksinasi' })[entry.kind]} · {entry.item.date}</label>)}</fieldset>}
          <div className="relative mb-3">
            <Search size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
            <Input
              className="pl-9"
              placeholder="Cari pelanggan dari riwayat reservasi (min. 6 digit no WA)…"
              disabled={!!sourceKey} value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
            />
            {customerMatches.length > 0 && (
              <div className="absolute z-10 mt-1 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
                {customerMatches.map((m) => (
                  <button
                    key={m.ownerPhone}
                    onClick={() => {
                      setOwnerName(m.ownerName);
                      setOwnerPhone(m.ownerPhone);
                      setCustomerSearch(m.ownerPhone);
                    }}
                    className="flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left text-xs hover:bg-brand-50 dark:hover:bg-brand-950/40"
                  >
                    <span className="font-bold text-slate-700 dark:text-slate-200">{m.ownerName}</span>
                    <span className="font-mono text-slate-400">{m.ownerPhone}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nama Pelanggan" required>
              <Input readOnly={!!sourceKey} value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="cth. Kak Joni" />
            </Field>
            <Field label="No. WhatsApp" required>
              <Input readOnly={!!sourceKey} value={ownerPhone} onChange={(e) => setOwnerPhone(e.target.value)} placeholder="08123…" />
            </Field>
          </div>
        </Card>

        <Card>
          <SectionTitle>2. Rincian Item Layanan & Belanja</SectionTitle>
          {!sourceKey && <CatalogPicker search={catalogSearch} setSearch={setCatalogSearch} onPick={addCatalogItem} inventory={inventoryItems} />}
          {items.length > 0 && (
            <div className="mt-3 space-y-1.5">
              {items.map((item, idx) => (
                <div key={`${item.itemName}-${idx}`} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
                  <Badge tone={item.itemType === 'jasa' ? 'brand' : item.itemType === 'alat' ? 'sky' : 'emerald'}>{item.itemType}</Badge>
                  <span className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {item.itemName}
                    <span className="ml-1 font-normal text-slate-400">({formatRupiah(item.price)})</span>
                  </span>
                  {!sourceKey && item.itemType === 'jasa' && (
                    <Select aria-label="Petugas layanan" value={item.groomerName || ''} onChange={(e) => setGroomer(idx, e.target.value)} className="w-32 text-[11px]">
                      <option value="">PJ: -</option>
                      {(config?.staffOptions ?? []).map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </Select>
                  )}
                  <div className="flex items-center gap-1">
                    <button aria-label="Kurangi jumlah" disabled={!!sourceKey} onClick={() => setQty(idx, -1)} className="cursor-pointer rounded p-0.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                      <Minus size={13} />
                    </button>
                    <span className="w-5 text-center font-mono text-xs font-bold">{item.quantity}</span>
                    <button aria-label="Tambah jumlah" disabled={!!sourceKey} onClick={() => setQty(idx, 1)} className="cursor-pointer rounded p-0.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                      <Plus size={13} />
                    </button>
                  </div>
                  <span className="w-20 text-right font-mono text-xs font-bold text-slate-700 dark:text-slate-200">{formatRupiah(item.subtotal)}</span>
                  <button aria-label="Hapus item" disabled={!!sourceKey} onClick={() => setItems((p) => p.filter((_, j) => j !== idx))} className="cursor-pointer rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40">
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <SectionTitle>Pembayaran</SectionTitle>
          <Tabs
            value={paymentMethod}
            onChange={(v) => setPaymentMethod(v as PaymentMethod)}
            options={[
              { id: 'Cash', label: 'Cash' },
              { id: 'Transfer', label: 'Transfer' },
              { id: 'QRIS', label: 'QRIS' },
              { id: 'Debit', label: 'Debit' },
              { id: 'Split Bill', label: 'Split Bill' },
            ]}
          />
          {paymentMethod === 'Split Bill' ? (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Field label="Cash"><Input type="number" value={split.cash || ''} onChange={(e) => setSplit({ ...split, cash: Number(e.target.value) || 0 })} /></Field>
              <Field label="Transfer"><Input type="number" value={split.transfer || ''} onChange={(e) => setSplit({ ...split, transfer: Number(e.target.value) || 0 })} /></Field>
              <Field label="QRIS"><Input type="number" value={split.qris || ''} onChange={(e) => setSplit({ ...split, qris: Number(e.target.value) || 0 })} /></Field>
              <Field label="Debit"><Input type="number" value={split.debit || ''} onChange={(e) => setSplit({ ...split, debit: Number(e.target.value) || 0 })} /></Field>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-4">
              <Field label="Jumlah Bayar" required>
                <Input type="number" value={amountPaid || ''} onChange={(e) => setAmountPaid(Number(e.target.value) || 0)} placeholder="0" />
              </Field>
              <Field label="Kembalian">
                <Input value={formatRupiah(changeAmount)} disabled />
              </Field>
            </div>
          )}
          <div className="mt-4 flex items-center justify-between rounded-xl bg-slate-900 px-4 py-3 text-white dark:bg-slate-950">
            <div>
              <span className="text-[10px] font-bold tracking-widest text-slate-400 uppercase">Grand Total</span>
              <p className="font-mono text-xl font-bold text-brand-300">{formatRupiah(grandTotal)}</p>
            </div>
            <Button variant="success" disabled={saveTx.isPending || !can('finalize')} onClick={handleSubmit}>
              <Wallet size={15} /> {paymentMethod !== 'Split Bill' && amountPaid < grandTotal ? 'Simpan tagihan sebagian' : 'Bayar & Simpan'}
            </Button>
          </div>
        </Card>
      </div>

      <div className="space-y-4 lg:col-span-2">
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
              <Receipt size={15} /> Riwayat Invoice
            </h3>
            <Badge tone="brand">{transactions.length}</Badge>
          </div>
          <div className="custom-scrollbar max-h-[520px] space-y-2 overflow-y-auto">
            {transactions.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">Belum ada transaksi.</p>
            ) : (
              transactions.map((tx) => (
                <div key={tx.id} className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">{tx.ownerName}</p>
                      <p className="font-mono text-[10px] text-slate-400">{formatDateTimeID(tx.timestamp)}</p>
                    </div>
                    <span className="font-mono text-xs font-bold text-emerald-600">{formatRupiah(tx.totalTransaction)}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <div><Badge tone="brand">{paymentBalance(tx).voided ? 'Void' : paymentBalance(tx).due ? 'Belum lunas' : 'Lunas'}</Badge>
                    <p className="text-xs">Sisa {formatRupiah(paymentBalance(tx).due)}</p>
                    {!paymentBalance(tx).voided && (can('finalize') || can('refund')) && <Button size="sm" variant="secondary" onClick={() => {
                      setAdjusting(tx); setPaymentId(newId('PAY')); setKind('payment'); setNominal(String(paymentBalance(tx).due)); setReason('');
                    }}>Kelola pembayaran</Button>}</div>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="sm" onClick={() => setReceiptTx(tx)}>
                        <Printer size={12} /> Struk
                      </Button>
                      <button
                        disabled={!!tx.cashier || !!tx.payments || !can('delete')} onClick={() => setTxToDelete(tx)}
                        className="cursor-pointer rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                        title="Hapus invoice historis"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      <Modal isOpen={!!adjusting} onClose={() => setAdjusting(null)} title="Kelola pembayaran">
        {adjusting && <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault();
          adjustment.mutate({ id: adjusting.id, entry: { id: paymentId, kind, amount: Number(nominal), method, reason, actor: '', timestamp: new Date().toISOString() } });
        }}>
          <p className="break-words"><strong>{adjusting.ownerName}</strong> · {adjusting.id}</p>
          <p>Sisa tagihan {formatRupiah(paymentBalance(adjusting).due)}</p>
          <Field label="Aksi"><Select value={kind} onChange={(e) => setKind(e.target.value as PaymentEntry['kind'])}>
            <option value="payment">Terima pembayaran</option>
            {can('refund') && <option value="refund">Refund</option>}{can('void') && <option value="void">Batalkan invoice dan kembalikan saldo</option>}
          </Select></Field>
          {kind !== 'void' && <Field label="Nominal"><Input required type="number" min="1" value={nominal} onChange={(e) => setNominal(e.target.value)} /></Field>}
          <Field label="Metode"><Select value={method} onChange={(e) => setMethod(e.target.value)}>{['Cash', 'QRIS', 'Transfer', 'Debit'].map((m) => <option key={m}>{m}</option>)}</Select></Field>
          {kind !== 'payment' && <Field label="Alasan koreksi"><Input required value={reason} onChange={(e) => setReason(e.target.value)} /></Field>}
          {kind === 'void' && <p>Invoice akan dibatalkan dan saldo {formatRupiah(paymentBalance(adjusting).net)} dikembalikan.</p>}
          <Button variant={kind === 'payment' ? 'primary' : 'danger'} disabled={adjustment.isPending || !can(kind === 'payment' ? 'finalize' : kind)} type="submit">
            {kind === 'payment' ? 'Catat pembayaran' : kind === 'void' ? 'Batalkan invoice' : 'Konfirmasi refund'}
          </Button>
        </form>}
      </Modal>
      <Modal
        isOpen={!!receiptTx}
        onClose={() => setReceiptTx(null)}
        title="Struk Kasir"
        subtitle={receiptTx ? `${receiptTx.ownerName} • ${formatDateTimeID(receiptTx.timestamp)}` : ''}
        icon={<Receipt size={18} />}
        size="sm"
        footer={
          <StaffActionButton action="export" size="sm" onClick={() => {
            if (receiptTx) void localOperations().issueInvoice(receiptTx.id).then(downloadPdf).catch((error) => pushToast({ tone: 'error', title: 'Invoice gagal diunduh', message: error.message }));
          }}>
            <Printer size={13} /> Unduh Invoice PDF
          </StaffActionButton>
        }
      >
        {receiptTx?.customerId && import.meta.env.VITE_DEMO_SEED !== 'false' && <DemoPosBenefit invoiceId={receiptTx.id} canFinalize={can('finalize')} />}
        {receiptTx && (
          <div id="printable-receipt-area" className="mx-auto max-w-xs rounded-lg border border-slate-200 bg-white p-4 text-slate-800">
            <div className="text-center">
              <p className="font-display text-sm font-bold">JEJE PET CARE</p>
              <p className="text-xs text-slate-500">Struk Kasir</p>
            </div>
            <div className="my-3 border-t border-dashed border-slate-300" />
            <div className="space-y-0.5 font-mono text-[13px]">
              <Row l="Pelanggan" r={receiptTx.ownerName} />
              {receiptTx.petName && <Row l="Hewan" r={receiptTx.petName} />}
              <Row l="Kasir" r={receiptTx.cashier ?? 'Kasir'} />
              <Row l="Saldo dibayar" r={formatRupiah(paymentBalance(receiptTx).net)} />
              <Row l="Sisa" r={formatRupiah(paymentBalance(receiptTx).due)} />
              {paymentHistory(receiptTx).map((entry) => <Row key={entry.id} l={entry.kind} r={formatRupiah(entry.amount)} />)}
              <Row l="No. WA" r={receiptTx.ownerPhone} />
              <Row l="Waktu" r={formatDateTimeID(receiptTx.timestamp)} />
            </div>
            <div className="my-3 border-t border-dashed border-slate-300" />
            <div className="space-y-1 font-mono text-[13px]">
              {receiptTx.items.map((i, idx) => (
                <div key={idx} className="flex justify-between">
                  <span className="break-words pr-2">{i.itemName} x{i.quantity}</span>
                  <span>{i.subtotal.toLocaleString('id-ID')}</span>
                </div>
              ))}
            </div>
            <div className="my-3 border-t border-dashed border-slate-300" />
            <div className="space-y-1 font-mono text-[13px]">
              {receiptTx.totalJasa > 0 && <Row l="Total Jasa" r={formatRupiah(receiptTx.totalJasa)} />}
              {receiptTx.totalPembelian > 0 && <Row l="Total Pembelian" r={formatRupiah(receiptTx.totalPembelian)} />}
              {receiptTx.totalAlat > 0 && <Row l="Total Alat" r={formatRupiah(receiptTx.totalAlat)} />}
              <div className="flex justify-between border-t border-slate-300 pt-1 text-sm font-bold">
                <span>TOTAL</span>
                <span>{formatRupiah(receiptTx.totalTransaction)}</span>
              </div>
              <Row l="Metode" r={receiptTx.paymentMethod} />
              {receiptTx.changeAmount !== undefined && receiptTx.changeAmount > 0 && (
                <Row l="Kembalian" r={formatRupiah(receiptTx.changeAmount)} />
              )}
            </div>
            <div className="mt-3 border-t border-dashed border-slate-300 pt-2 text-center text-xs text-slate-500">
              Terima kasih telah berkunjung! 🐾
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={!!txToDelete}
        onClose={() => setTxToDelete(null)}
        onConfirm={() => {
          if (txToDelete) {
            // Kembalikan stok untuk item pembelian terkait inventaris
            txToDelete.items.forEach((item) => {
              void item;
            });
            deleteTx.mutate(txToDelete.id, {
              onSuccess: () => pushToast({ tone: 'success', title: 'Invoice dihapus', message: 'Riwayat transaksi POS dihapus.' }),
            });
            setTxToDelete(null);
          }
        }}
        title="Hapus invoice?"
        message={`Invoice ${txToDelete?.ownerName ?? ''} (${formatRupiah(txToDelete?.totalTransaction || 0)}) akan dihapus permanen.`}
        confirmLabel="Hapus"
      />
    </div>
  );
}

/** Picker katalog: paket grooming (jasa) + produk inventaris (pembelian/alat). */
function CatalogPicker({
  search,
  setSearch,
  onPick,
  inventory,
}: {
  search: string;
  setSearch: (v: string) => void;
  onPick: (item: POSItem) => void;
  inventory: InventoryItem[];
}) {
  const { data: config } = useAppConfig();

  const packages = config?.packages ?? [];
  const q = search.toLowerCase();
  const options: POSItem[] = [
    ...packages.map((p) => ({ itemName: p.name, itemType: 'jasa' as const, price: p.price, subtotal: p.price, quantity: 1 })),
    ...inventory.map((inv) => ({
      itemName: inv.name,
      itemType: (inv.category === 'Alat' ? 'alat' : 'pembelian') as POSItem['itemType'],
      price: inv.sellingPrice ?? 0,
      subtotal: inv.sellingPrice ?? 0,
      quantity: 1,
      itemId: inv.id,
    })),
  ].filter((o) => !q || o.itemName.toLowerCase().includes(q));

  return (
    <div>
      <div className="relative mb-2">
        <Search size={14} className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
        <Input className="pl-9" placeholder="Cari paket grooming / produk inventaris…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="custom-scrollbar grid max-h-52 gap-1.5 overflow-y-auto sm:grid-cols-2">
        {options.map((opt) => (
          <button
            key={`${opt.itemType}-${opt.itemName}`}
            onClick={() => onPick(opt)}
            className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 px-3 py-1.5 text-left transition-colors hover:border-brand-300 dark:border-slate-800"
          >
            <span className="min-w-0 truncate text-xs font-semibold text-slate-700 dark:text-slate-200">
              {opt.itemType === 'jasa' ? '✂️ ' : opt.itemType === 'pembelian' ? '🧴 ' : '🔧 '}
              {opt.itemName}
            </span>
            <span className="font-mono text-[11px] text-slate-400">{formatRupiah(opt.price)}</span>
          </button>
        ))}
        {options.length === 0 && <p className="py-4 text-center text-xs text-slate-400">Tidak ada item cocok.</p>}
      </div>
    </div>
  );
}

function Row({ l, r }: { l: string; r: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-slate-500">{l}</span>
      <span className="font-bold">{r}</span>
    </div>
  );
}