import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRbac } from '../../app/useRbac';
import { useAppStore } from '../../app/store';
import { localOperations } from '../../data-layer';
import { currentCustomer } from '../../data-layer/customers';
import { useInventory } from '../../data-layer/hooks';
import { formatRupiah, generateId } from '../../lib/format';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import { Input, Select, Textarea } from '../../components/ui/Input';
import { field, FormField, photo, ServiceForm } from './ServiceForm';
import { useServiceMutation } from './useServiceMutation';

export default function ShopPage() {
  const { isAuthenticated: staff, can } = useRbac();
  const customer = currentCustomer();
  const setTab = useAppStore((state) => state.setTab);
  const query = useQuery({ queryKey: ['shop', staff, customer?.id], queryFn: () => localOperations().shopData(staff) });
  const mutation = useServiceMutation();
  const [cart, setCart] = useState<Record<string, number>>({});
  const [orderId, setOrderId] = useState(() => generateId('ORD'));
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const data = query.data;
  const products = data?.products ?? [];
  const visible = products.filter((item) => (!category || item.category === category) && item.name.toLowerCase().includes(search.toLowerCase()));
  const cartItems = products.filter((item) => cart[item.id] > 0);
  const total = cartItems.reduce((sum, item) => sum + item.price * cart[item.id], 0);

  return <div className="space-y-4">
    <h2 className="font-display text-2xl font-bold">Pet Shop</h2>
    {!staff && <p className="text-sm text-slate-600 dark:text-slate-300">Cek harga dan stok. Pesanan dikonfirmasi staf sebelum dibayar di kasir.</p>}
    {(query.error || mutation.error) && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{(query.error ?? mutation.error)?.message}</p>}
    {query.isPending && <p role="status">Memuat Pet Shop…</p>}
    {staff && <CatalogEditor disabled={!can('edit') || mutation.isPending} products={products}
      save={(action) => mutation.mutate(action)} />}
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <section className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-2">
          <Input aria-label="Cari produk" placeholder="Cari produk" value={search} onChange={(e) => setSearch(e.target.value)} />
          <Select aria-label="Kategori produk" value={category} onChange={(e) => setCategory(e.target.value)}><option value="">Semua kategori</option>
            {[...new Set(products.map((product) => product.category))].sort().map((name) => <option key={name}>{name}</option>)}
          </Select>
        </div>
        {!visible.length && query.isSuccess && <p>{products.length ? 'Produk tidak cocok dengan pencarian.' : 'Belum ada produk yang dipublikasikan.'}</p>}
        <div className="grid gap-4 sm:grid-cols-2">{visible.map((item) => <Card key={item.id} className="space-y-2">
          {item.photo && <img className="aspect-video w-full rounded-lg object-cover" src={item.photo} alt={item.name} />}
          <h3 className="font-bold">{item.name}</h3>
          <p className="text-sm">{item.description}</p>
          <p className="text-sm">{formatRupiah(item.price)} · Tersedia {item.available} {item.unit}</p>
          {!staff && <Button size="sm" disabled={item.available <= (cart[item.id] ?? 0)} onClick={() => setCart((previous) => ({ ...previous, [item.id]: (previous[item.id] || 0) + 1 }))}>Tambah {item.name}</Button>}
        </Card>)}</div>
      </section>
      {!staff && <Card className="space-y-3 self-start"><h3 className="font-bold">Keranjang</h3>
        {!cartItems.length && <p className="text-sm">Keranjang kosong.</p>}
        {cartItems.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>{item.name} · {cart[item.id]} × {formatRupiah(item.price)}</span>
          <Button size="sm" variant="secondary" onClick={() => setCart((previous) => ({ ...previous, [item.id]: previous[item.id] - 1 }))}>Kurangi {item.name}</Button>
        </div>)}
        <p className="font-bold">{formatRupiah(total)}</p>
        {customer ? <Button disabled={!cartItems.length || mutation.isPending} onClick={() => mutation.mutate(() => localOperations().createShopOrder(orderId, cart), {
          onSuccess: () => { setCart({}); setOrderId(generateId('ORD')); },
        })}>Buat pesanan</Button> : <Button onClick={() => setTab('home')}>Masuk untuk checkout</Button>}
        <p className="text-sm">Bayar melalui kasir setelah pesanan dikonfirmasi.</p>
      </Card>}
    </div>
    {(staff || customer) && <><h3 className="font-bold">{staff ? 'Pesanan Shop' : 'Pesanan saya'}</h3>
    {!data?.orders.length && !query.isPending && <p className="text-sm">Belum ada pesanan.</p>}
    <div className="grid gap-3 lg:grid-cols-2">{data?.orders.map((order) => <Card className="space-y-2" key={order.id}>
      <div className="flex flex-wrap items-center gap-2"><p className="break-all text-sm font-bold">{order.id}</p><Badge tone="brand">{order.status}</Badge></div>
      <p className="text-sm">{order.date} · {order.ownerName}</p>
      <ul className="text-sm">{order.items.map((item) => <li key={item.itemId}>{item.itemName} ×{item.quantity} · {formatRupiah(item.subtotal)}</li>)}</ul>
      {staff && <div className="flex flex-wrap gap-2">
        {order.status === 'Menunggu Konfirmasi' && <Button disabled={!can('approve') || mutation.isPending} onClick={() => mutation.mutate(() => localOperations().updateShopOrder(order.id, 'Dikonfirmasi'))}>Konfirmasi</Button>}
        {['Menunggu Konfirmasi', 'Dikonfirmasi'].includes(order.status) && <Button variant="secondary" disabled={!can('approve') || mutation.isPending} onClick={() => mutation.mutate(() => localOperations().updateShopOrder(order.id, 'Dibatalkan'))}>Batalkan</Button>}
        {order.status === 'Siap Diambil' && <Button disabled={!can('approve') || mutation.isPending} onClick={() => mutation.mutate(() => localOperations().updateShopOrder(order.id, 'Diserahkan'))}>Serahkan pesanan</Button>}
      </div>}
    </Card>)}</div></>}
  </div>;
}

function CatalogEditor({ disabled, products, save }: {
  disabled: boolean; products: { id: string; description?: string; photo?: string }[]; save: (action: () => Promise<void>) => void;
}) {
  const { data: items = [] } = useInventory();
  const [itemId, setItem] = useState('');
  const existing = products.find((item) => item.id === itemId);
  return <Card><details><summary>Kelola produk dari inventaris</summary>
    <label className="my-3 grid gap-1">Barang<Select value={itemId} onChange={(e) => setItem(e.target.value)}><option value="">Pilih barang inventaris</option>
      {items.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.sellingPrice === undefined ? 'Belum ada harga jual' : formatRupiah(item.sellingPrice)}</option>)}
    </Select></label>
    {itemId && <ServiceForm key={itemId} label="Tampilkan di katalog" disabled={disabled} onSubmit={(form) => save(async () => localOperations().publishProduct(itemId, {
      description: field(form, 'description'), photo: await photo(form) || existing?.photo,
    }))}>
      <label className="grid gap-1">Deskripsi produk<Textarea name="description" required defaultValue={existing?.description} /></label>
      <FormField label="Foto produk" name="photo" type="file" required={false} />
      {existing && <Button className="justify-self-start" variant="secondary" type="button" disabled={disabled} onClick={() => save(() => localOperations().publishProduct(itemId))}>Sembunyikan dari katalog</Button>}
    </ServiceForm>}
  </details></Card>;
}
