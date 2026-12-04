import { useQuery } from '@tanstack/react-query';
import { localOperations } from '../../data-layer';
import StaffActionButton from '../../app/StaffActionButton';
import { paymentBalance, paymentHistory } from '../../data-layer/payments';
import { useMemo, useState } from 'react';
import { Lock, LogOut, Download } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Tabs from '../../components/ui/Tabs';
import { Field, Input } from '../../components/ui/Input';
import { StatCard, SectionTitle } from '../../components/ui/Section';
import { useOwnerSession } from '../../app/useOwnerSession';
import { useReservations, usePosTransactions } from '../../data-layer/hooks';
import { formatRupiah, formatDayDateID, todayISO } from '../../lib/format';

type Period = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'all';

const PIE_COLORS = ['#0d9488', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#f43f5e'];

export default function ReportsPage() {
  const { isOwnerAuthenticated, loginOwner, logoutOwner } = useOwnerSession();
  const { data: management } = useQuery({ queryKey: ['management-summary'], enabled: isOwnerAuthenticated, queryFn: () => localOperations().managementSummary() });
  const { data: reservations = [] } = useReservations();
  const { data: posTransactions = [] } = usePosTransactions();

  const [period, setPeriod] = useState<Period>('monthly');
  const [username, setUsername] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [loginError, setLoginError] = useState('');

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (loginOwner(username, accessCode)) {
      setLoginError('');
      pushToastSafe('Selamat datang, Owner', 'Akses laporan keuangan dibuka.');
    } else {
      setLoginError('Username atau kode akses salah.');
    }
  };

  // Filter periode
  const filtered = useMemo(() => {
    const now = new Date();
    const today = todayISO();
    const weekAgo = new Date(now);
    weekAgo.setDate(now.getDate() - 7);
    const weekAgoIso = weekAgo.toISOString().split('T')[0];
    const monthPrefix = today.substring(0, 7);
    const yearPrefix = today.substring(0, 4);

    return reservations.filter((r) => {
      if (period === 'daily') return r.date === today;
      if (period === 'weekly') return r.date >= weekAgoIso && r.date <= today;
      if (period === 'monthly') return r.date.startsWith(monthPrefix);
      if (period === 'yearly') return r.date.startsWith(yearPrefix);
      return true;
    });
  }, [reservations, period]);

  const completed = filtered.filter((r) => r.status === 'Completed');
  const revenue = completed.reduce((sum, r) => {
    const base = r.basePrice || r.price || 0;
    const addOns = (r.addOns || []).reduce((s, a) => s + a.price * a.quantity, 0);
    return sum + Math.max(0, base + addOns - (r.discountApplied || 0));
  }, 0);
  const discounts = completed.reduce((s, r) => s + (r.discountApplied || 0), 0);
  const inReportPeriod = (timestamp: string) => {
    const day = timestamp.length === 10 ? timestamp : todayISO(new Date(timestamp));
    const today = todayISO();
    if (period === 'daily') return day === today;
    if (period === 'weekly') {
      const start = new Date();
      start.setDate(start.getDate() - 7);
      return day >= todayISO(start) && day <= today;
    }
    if (period === 'monthly') return day.startsWith(today.slice(0, 7));
    if (period === 'yearly') return day.startsWith(today.slice(0, 4));
    return true;
  };
  const payments = posTransactions.flatMap((tx) => paymentHistory(tx).filter((entry) => inReportPeriod(entry.timestamp)).map((entry) => ({
    Invoice: tx.id, Pelanggan: tx.ownerName, Waktu: entry.timestamp, Jenis: entry.kind, Metode: entry.method,
    Penerimaan: entry.kind === 'payment' ? entry.amount : -entry.amount, Petugas: entry.actor, Alasan: entry.reason,
  })));
  const posRevenue = payments.reduce((sum, entry) => sum + entry.Penerimaan, 0);

  const invoicePeriod = posTransactions.filter((tx) => inReportPeriod(tx.timestamp) && !paymentBalance(tx).voided);
  const billed = invoicePeriod.reduce((sum, tx) => sum + tx.totalTransaction, 0);
  const outstanding = invoicePeriod.reduce((sum, tx) => sum + paymentBalance(tx).due, 0);
  const refunds = payments.filter((entry) => entry.Jenis === 'refund' || entry.Jenis === 'void').reduce((sum, entry) => sum - entry.Penerimaan, 0);
  const receivedPurchases = management?.purchases.filter((item) => inReportPeriod(item.date)).reduce((sum, item) => sum + item.cost, 0) ?? 0;
  const issuedPayroll = management?.payroll.filter((item) => inReportPeriod(item.date)).reduce((sum, item) => sum + item.cost, 0) ?? 0;

  const maxSpend = Math.max(...completed.map((r) => r.price), 0);
  const minSpend = completed.length ? Math.min(...completed.map((r) => r.price)) : 0;

  // Komisi per PJ
  const commissionByStaff = useMemo(() => {
    const map: Record<string, number> = {};
    filtered.forEach((r) => {
      r.steps?.forEach((step) => {
        if (step.pic && step.status === 'completed') {
          map[step.pic] = (map[step.pic] || 0) + 1;
        }
      });
    });
    return Object.entries(map)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }, [filtered]);

  // Paket popularity
  const packagePopularity = useMemo(() => {
    const map: Record<string, number> = {};
    filtered.forEach((r) => {
      map[r.packageType] = (map[r.packageType] || 0) + 1;
    });
    return Object.entries(map).map(([name, value]) => ({ name: name.length > 18 ? name.slice(0, 18) + '…' : name, value }));
  }, [filtered]);

  const handleExportXLSX = async () => {
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    const rows = filtered.map((r) => ({
      ID: r.id,
      Tanggal: r.date,
      Sesi: r.timeSlot,
      Pemilik: r.ownerName,
      'No WA': r.ownerPhone,
      Hewan: r.petName,
      Jenis: r.petType,
      Breed: r.petBreed,
      Paket: r.packageType,
      'Harga Dasar': r.basePrice ?? 0,
      'Add-Ons': (r.addOns || []).reduce((s, a) => s + a.price * a.quantity, 0),
      Diskon: r.discountApplied || 0,
      'Harga Final': r.price,
      Status: r.status,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, 'Transaksi Grooming');
    const wsPos = XLSX.utils.json_to_sheet(
      posTransactions.filter((t) => inReportPeriod(t.timestamp)).map((t) => ({
        ID: t.id,
        Waktu: t.timestamp,
        Pelanggan: t.ownerName,
        'Total Jasa': t.totalJasa,
        'Total Pembelian': t.totalPembelian,
        'Total Alat': t.totalAlat,
        'Grand Total': t.totalTransaction,
        Metode: t.paymentMethod,
      }))
    );
    XLSX.utils.book_append_sheet(wb, wsPos, 'Transaksi POS');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(payments), 'Penerimaan POS');
    XLSX.writeFile(wb, `laporan_keuangan_${period}_${todayISO()}.xlsx`);
  };

  // Owner gate
  if (!isOwnerAuthenticated) {
    return (
      <div className="mx-auto max-w-md">
        <Card>
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-950/50">
            <Lock size={22} />
          </div>
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">Akses Khusus Pemilik Usaha</h3>
          <p className="mt-1 text-xs text-slate-500">
            Laporan keuangan & komisi bersifat rahasia. Masuk dengan akun owner (sesi otomatis berakhir setelah 10 menit
            inaktivitas).
          </p>
          <form onSubmit={handleLogin} className="mt-5 space-y-4">
            <Field label="Username Owner" required>
              <Input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="cth. aksesownerjeje" autoFocus />
            </Field>
            <Field label="Kode Akses" required error={loginError}>
              <Input type="password" value={accessCode} onChange={(e) => setAccessCode(e.target.value)} placeholder="Kode akses rahasia" invalid={!!loginError} />
            </Field>
            <Button type="submit" className="w-full">
              <Lock size={14} /> Buka Akses Keuangan
            </Button>
          </form>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">Ringkasan Usaha</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">Laporan pemilik usaha</p>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Tabs
            value={period}
            onChange={setPeriod}
            options={[
              { id: 'daily', label: 'Harian' },
              { id: 'weekly', label: 'Mingguan' },
              { id: 'monthly', label: 'Bulanan' },
              { id: 'yearly', label: 'Tahunan' },
              { id: 'all', label: 'Semua' },
            ]}
          />
          <StaffActionButton action="export" variant="secondary" size="sm" onClick={handleExportXLSX}>
            <Download size={13} /> XLSX
          </StaffActionButton>
          <Button variant="outline-danger" size="sm" onClick={logoutOwner}>
            <LogOut size={13} /> Keluar
          </Button>
        </div>
      </Card>

      <section aria-label="Angka utama" className="grid gap-3 md:grid-cols-2">
        {[
          { label: 'Penerimaan POS', value: posRevenue, rows: payments.map((p) => ({ id: p.Invoice, name: p.Pelanggan, value: p.Penerimaan })) },
          { label: 'Sisa tagihan aktif', value: outstanding, rows: invoicePeriod.filter((tx) => paymentBalance(tx).due > 0).map((tx) => ({ id: tx.id, name: tx.ownerName, value: paymentBalance(tx).due })) },
        ].map(({label, value, rows}) => <Card key={label}>
          <h3 className="text-base">{label}</h3>
          <p className="mt-1 text-3xl font-bold tabular-nums text-brand-800 dark:text-brand-200">{formatRupiah(value)}</p>
          <details className="mt-3 border-t border-slate-200 pt-2 text-sm dark:border-slate-700">
            <summary className="font-semibold">Rincian {label === 'Penerimaan POS' ? 'penerimaan POS' : 'tagihan'}</summary>
            {rows.length ? <ul className="divide-y divide-slate-200">{rows.map((row, i) =>
              <li key={row.id + i} className="flex flex-wrap justify-between gap-2 py-2"><span className="break-all">{row.name} · {row.id}</span><strong className="tabular-nums">{formatRupiah(row.value)}</strong></li>)}</ul>
              : <p className="py-2">Belum ada transaksi pada periode ini.</p>}
          </details>
        </Card>)}
      </section>
      <Card>
        <h3>Estimasi operasional</h3>
        <p className="my-1 text-xl font-semibold tabular-nums">{formatRupiah(posRevenue - receivedPurchases - issuedPayroll)}</p>
        <p className="text-sm">Penerimaan POS ({formatRupiah(posRevenue)}) dikurangi nilai barang diterima ({formatRupiah(receivedPurchases)}) dan payroll terbit ({formatRupiah(issuedPayroll)}).</p>
      </Card>
      <details className="bento-card">
        <summary className="font-semibold">Indikator layanan, stok dan staf</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Sesi Grooming Selesai" value={completed.length} tone="brand" hint={`${filtered.length} reservasi periode ini`} />
        <StatCard label="Nilai Layanan Grooming" value={formatRupiah(revenue)} tone="emerald" hint="Berdasarkan sesi selesai" />
        <StatCard label="Diskon Grooming" value={formatRupiah(discounts)} tone="amber" />
        <StatCard label="Tagihan POS aktif" value={formatRupiah(billed)} tone="brand" />
        <StatCard label="Refund dan void" value={formatRupiah(refunds)} tone="sky" />
        <StatCard label="Belanja barang diterima" value={formatRupiah(receivedPurchases)} tone="brand" />
        <StatCard label="Payroll terbit" value={formatRupiah(issuedPayroll)} tone="amber" />
        <StatCard label="Estimasi nilai stok saat ini" value={formatRupiah(management?.stockValue ?? 0)} tone="brand" hint={`${management?.lowStock ?? 0} barang stok minimum`} />
        <StatCard label="Absensi shift lengkap" value={management?.shifts.filter((item) => item.attended && inReportPeriod(item.date)).length ?? 0} tone="emerald" />
        <StatCard label="Penitipan selesai" value={management?.hotel.filter((item) => item.status === 'Checked Out' && inReportPeriod(item.date)).length ?? 0} tone="brand" />
        <StatCard label="Pesanan Shop diserahkan" value={management?.shop.filter((item) => item.status === 'Diserahkan' && inReportPeriod(item.date)).length ?? 0} tone="emerald" />
        </div>
      </details>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <SectionTitle>Popularitas Paket (Jumlah Sesi)</SectionTitle>
          {packagePopularity.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">Belum ada data pada periode ini.</p>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={packagePopularity}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-18} textAnchor="end" height={60} />
                <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="value" fill="#0d9488" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>
        <Card>
          <SectionTitle>Distribusi Paket</SectionTitle>
          {packagePopularity.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">Belum ada data pada periode ini.</p>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie data={packagePopularity} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={2}>
                  {packagePopularity.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          )}
        </Card>
      </div>

      {/* Komisi per PJ */}
      <Card>
        <SectionTitle>Analisis Komisi / PJ per Step (Step Completed)</SectionTitle>
        {commissionByStaff.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">Belum ada step yang diselesaikan staf pada periode ini.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {commissionByStaff.map((s) => (
              <div key={s.name} className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2.5 dark:border-slate-800">
                <span className="truncate text-xs font-bold text-slate-700 dark:text-slate-200">{s.name}</span>
                <Badge tone="brand">{s.count} step</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Tabel transaksi */}
      <Card>
        <SectionTitle>Detail Transaksi Grooming ({completed.length})</SectionTitle>
        <div className="custom-scrollbar max-h-96 overflow-y-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="sticky top-0 bg-slate-50 dark:bg-slate-900">
              <tr className="border-b border-slate-200 text-[13px] tracking-wide text-slate-400 uppercase dark:border-slate-800">
                <th className="px-3 py-2 font-bold">Tanggal</th>
                <th className="px-3 py-2 font-bold">Hewan</th>
                <th className="px-3 py-2 font-bold">Pemilik</th>
                <th className="px-3 py-2 font-bold">Paket</th>
                <th className="px-3 py-2 text-right font-bold">Harga</th>
              </tr>
            </thead>
            <tbody>
              {completed.map((r) => (
                <tr key={r.id} className="border-t border-slate-100 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-950/50">
                  <td className="px-3 py-2 font-mono text-sm whitespace-nowrap text-slate-500">{r.date}</td>
                  <td className="px-3 py-2 font-bold text-slate-700 dark:text-slate-200">{r.petName}</td>
                  <td className="px-3 py-2 text-slate-500">{r.ownerName}</td>
                  <td className="px-3 py-2 text-slate-500">{r.packageType}</td>
                  <td className="px-3 py-2 text-right font-mono font-bold text-emerald-600">{formatRupiah(r.price)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-right text-[13px] text-slate-400">
          Max: {formatRupiah(maxSpend)} • Min: {formatRupiah(minSpend)} • Periode: {formatDayDateID(todayISO())}
        </p>
      </Card>
    </div>
  );
}

function pushToastSafe(title: string, message: string) {
  // dipanggil setelah login sukses
  import('../../components/ui/toastStore').then(({ pushToast }) => pushToast({ tone: 'success', title, message }));
}