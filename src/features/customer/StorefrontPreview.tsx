import { useQuery } from '@tanstack/react-query';
import { DoorOpen, ShoppingBag } from 'lucide-react';
import { useAppStore } from '../../app/store';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import { localOperations } from '../../data-layer';
import { formatRupiah } from '../../lib/format';

export default function StorefrontPreview() {
  const setTab = useAppStore(state => state.setTab);
  const shop = useQuery({ queryKey: ['shop', false, undefined], queryFn: () => localOperations().shopData() });
  const hotel = useQuery({ queryKey: ['hotel', false, undefined], queryFn: () => localOperations().hotelData() });
  const products = shop.data?.products.slice(0, 3) ?? [];
  const rooms = hotel.data?.rooms.slice(0, 3) ?? [];

  return <section aria-label="Pet Shop dan Hotel Hewan" className="grid gap-4 md:grid-cols-2">
    <Card className="flex flex-col gap-3">
      <h3 className="flex items-center gap-2"><ShoppingBag size={19} aria-hidden="true" /> Pet Shop</h3>
      {shop.isPending ? <p role="status">Memuat katalog…</p> : shop.isError ? <p role="alert">Katalog belum bisa dimuat.</p> :
        products.length ? <ul className="divide-y divide-slate-200 dark:divide-slate-700">{products.map(item =>
          <li className="flex flex-wrap items-baseline justify-between gap-x-3 py-2 text-sm" key={item.id}>
            <span>{item.name}</span><strong>{formatRupiah(item.price)}</strong>
          </li>)}</ul> : <p className="text-sm">Belum ada produk yang dipublikasikan.</p>}
      <Button className="mt-auto self-start" variant="secondary" onClick={() => setTab('shop')}>Lihat katalog</Button>
    </Card>
    <Card className="flex flex-col gap-3">
      <h3 className="flex items-center gap-2"><DoorOpen size={19} aria-hidden="true" /> Hotel Hewan</h3>
      {hotel.isPending ? <p role="status">Memuat kandang…</p> : hotel.isError ? <p role="alert">Daftar kandang belum bisa dimuat.</p> :
        rooms.length ? <ul className="divide-y divide-slate-200 dark:divide-slate-700">{rooms.map(room =>
          <li className="flex flex-wrap items-baseline justify-between gap-x-3 py-2 text-sm" key={room.id}>
            <span>{room.name}</span><strong>{formatRupiah(room.rate)}/malam</strong>
          </li>)}</ul> : <p className="text-sm">Belum ada kandang aktif.</p>}
      <Button className="mt-auto self-start" variant="secondary" onClick={() => setTab('hotel')}>Cek jadwal penitipan</Button>
    </Card>
  </section>;
}
