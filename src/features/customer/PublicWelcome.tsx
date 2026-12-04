import { useAppStore } from '../../app/store';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';

export function PublicWelcome() {
  const setTab = useAppStore(state => state.setTab);
  return <section className="grid overflow-hidden rounded-xl bg-brand-900 text-white md:grid-cols-2">
    <div className="flex flex-col items-start justify-center gap-4 p-6 sm:p-8">
      <h2 className="text-3xl sm:text-4xl">Jeje Pet Care</h2>
      <p className="max-w-sm text-brand-50">Pesan grooming, pemeriksaan klinik, dan penitipan untuk hewan kesayangan Anda.</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => document.getElementById('pesan-layanan')?.focus()}>Pilih layanan</Button>
        <Button variant="secondary" onClick={() => setTab('tracker')}>Lacak reservasi</Button>
      </div>
    </div>
    <img className="h-52 w-full object-cover md:h-full" src="/demo/images.jpg" alt="Kucing sedang disisir di meja grooming" width="678" height="452" />
  </section>;
}

export function PublicInformation() {
  return <section aria-label="Informasi klinik" className="grid gap-4 md:grid-cols-3">
    <Card><h3>Tentang Jeje Pet Care</h3><p className="mt-2 text-sm">Klinik, grooming, penitipan harian, dan toko hewan dalam satu portal.</p></Card>
    <Card><h3>Promo member · Simulasi</h3><p className="mt-2 text-sm">Contoh benefit Silver menambah poin dari invoice yang sudah lunas.</p></Card>
    <Card><h3>Lokasi dan kontak</h3><p className="mt-2 text-sm">Jakarta · lokasi contoh untuk demo.</p><p className="mt-1 text-sm">Kontak contoh · hello@jejepetcare.example</p></Card>
    <Card className="md:col-span-3">
      <details><summary className="font-semibold">Panduan · Menyiapkan kunjungan pertama</summary>
        <p className="mt-2 text-sm">Siapkan riwayat vaksin dan catat alergi atau obat rutin. Bawa dokumen yang pernah diberikan klinik agar staf dapat melengkapi riwayat hewan.</p>
      </details>
    </Card>
  </section>;
}
