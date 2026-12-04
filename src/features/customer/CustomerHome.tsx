import StorefrontPreview from './StorefrontPreview';
import { PublicInformation, PublicWelcome } from './PublicWelcome';
import PetProfileHistory from './PetProfileHistory';
import { mapAttachments } from '../../data-layer/attachments';
import { attachment } from '../services/ServiceForm';
import { useQuery } from '@tanstack/react-query';
import { localOperations } from '../../data-layer';
import { ArrowUpRight, Hotel, Scissors, ShoppingBag, Stethoscope } from 'lucide-react';
import { useState } from 'react';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import { Field, Input, Select } from '../../components/ui/Input';
import { currentCustomer, customerByContact, newPet, saveCustomer, type Customer } from '../../data-layer/customers';
import { generateId, todayISO } from '../../lib/format';
import { useAppStore } from '../../app/store';

export default function CustomerHome() {
  const [customer, setCustomer] = useState(currentCustomer);
  const { data: membership } = useQuery({ queryKey: ['membership', customer?.id], enabled: !!customer, queryFn: () => localOperations().memberData() });
  const [register, setRegister] = useState(false);
  const [contact, setContact] = useState('');
  const [challenge, setChallenge] = useState<{ code: string; customer: Customer; expires: number }>();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [pet, setPet] = useState(newPet);
  const [saving, setSaving] = useState(false);
  const [weight, setWeight] = useState('');
  const setTab = useAppStore((state) => state.setTab);

  async function submit(form: HTMLFormElement) {
    const data = new FormData(form);
    const field = (key: string) => String(data.get(key) ?? '').trim();
    if (saving) return;
    setError('');
    setSaving(true);
    try {
      if (customer) {
        if (!pet.name.trim()) throw new Error('Isi nama hewan.');
        if (weight && (!Number.isFinite(Number(weight)) || Number(weight) <= 0)) throw new Error('Isi berat yang valid.');
        const picture = await attachment(data, 'petPhoto', ['image/jpeg', 'image/png', 'image/webp']);
        const next = await mapAttachments({ ...pet, photo: picture ?? pet.photo, weights: weight ? [...pet.weights, { date: todayISO(), kg: Number(weight) }] : pet.weights }, 'store');
        const updated = { ...customer, pets: [...customer.pets.filter((item) => item.id !== pet.id), next] };
        saveCustomer(updated);
        setCustomer(updated);
        setPet(newPet());
        setWeight('');
      } else if (challenge) {
        if (code !== challenge.code || Date.now() > challenge.expires) throw new Error('Kode salah atau kedaluwarsa.');
        if (register) saveCustomer(challenge.customer);
        sessionStorage.setItem('jpc_customer_session', challenge.customer.id);
        setCustomer(challenge.customer);
        setChallenge(undefined);
        setCode('');
      } else {
        const account = register ? { id: generateId('CUS'), name: field('name'), phone: field('phone'), email: field('email'), address: field('address'), emergency: field('emergency'), pets: [] } : customerByContact(contact);
        if (!account) throw new Error('Akun belum terdaftar.');
        if (register && (customerByContact(account.phone) || customerByContact(account.email))) throw new Error('Kontak sudah terdaftar.');
        const value = crypto.getRandomValues(new Uint32Array(1))[0] % 1000000;
        setChallenge({ code: String(value).padStart(6, '0'), customer: account, expires: Date.now() + 300000 });
      }
    } catch (err) { setError(err instanceof Error ? err.message : 'Gagal menyimpan.'); }
    finally { setSaving(false); }
  }

  const active = useQuery({
    queryKey: ['customer-services', customer?.id], enabled: !!customer, staleTime: 0,
    queryFn: () => localOperations().activeCustomerServices(),
  });

  return <div className="mx-auto max-w-5xl space-y-5">
    {!customer && <PublicWelcome />}
    <div className="grid items-start gap-5 lg:grid-cols-[1.35fr_1fr]">
    <div className="space-y-4">
      {customer && <Card>
        <h2 className="text-2xl">{customer.name}</h2>
        <h3 className="mt-4">Layanan aktif</h3>
        {active.isPending ? <p role="status">Memuat layanan…</p> : active.error ? <p role="alert">Gagal memuat layanan.</p> :
          active.data?.length ? <ul className="divide-y divide-slate-200">{active.data.map((item) =>
            <li key={item.id} className="py-2 text-sm"><strong>{item.title}</strong> · {item.status}<p>{item.date.slice(0,10)}</p></li>)}</ul> :
          <p className="text-sm">Belum ada layanan aktif.</p>}
        <Button className="mt-3" variant="secondary" onClick={() => setTab('documents')}>Riwayat &amp; dokumen</Button>
      </Card>}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <h2 id="pesan-layanan" tabIndex={-1} className="bg-brand-900 px-5 py-5 text-2xl text-white">Pesan layanan</h2>
        <div className="divide-y divide-slate-200 dark:divide-slate-700">
          {([
            ['portal', 'Reservasi grooming', Scissors], ['appointment', 'Booking klinik', Stethoscope],
            ['hotel', 'Hotel Hewan', Hotel], ['shop', 'Pet Shop', ShoppingBag],
          ] as const).map(([tab, label, Icon]) => <button key={tab} onClick={() => setTab(tab)}
            className="flex w-full items-center gap-4 px-5 py-4 text-left font-semibold hover:bg-brand-50 dark:hover:bg-slate-800">
            <Icon size={20} className="text-brand-800 dark:text-brand-300" />{label}<ArrowUpRight size={16} className="ml-auto" />
          </button>)}
        </div>
      </section>
    </div>
    <div className="space-y-4">
    {customer && membership && <Card><details><summary>{membership.tier} · {membership.entries.reduce((sum, entry) => sum + entry.delta, 0)} poin</summary>
      <ul className="mt-2 text-sm">{membership.entries.map((entry) => <li key={entry.id}>{entry.date.slice(0,10)} · {entry.delta} · {entry.reason}</li>)}</ul>
    </details></Card>}
    {customer && <Card><details><summary>Profil pemilik</summary><form className="mt-3 space-y-3" onSubmit={(event) => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      const updated = { ...customer };
      for (const key of ['name','phone','email','address','emergency'] as const) updated[key] = String(fields.get(key) ?? '').trim();
      try { saveCustomer(updated); setCustomer(updated); setError(''); }
      catch (err) { setError(err instanceof Error ? err.message : 'Gagal menyimpan profil.'); }
    }}>
      {([['name','Nama lengkap'],['phone','Nomor WhatsApp'],['email','Email'],['address','Alamat'],['emergency','Kontak darurat']] as const).map(([key,label]) =>
        <Field key={key} label={label}><Input name={key} aria-label={label} required defaultValue={customer[key]} type={key === 'email' ? 'email' : 'text'} /></Field>)}
      <Button type="submit">Simpan profil pemilik</Button>
    </form></details></Card>}
    <Card><form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); void submit(event.currentTarget); }}>
      {customer ? <>
        <div className="flex justify-between"><h3>Profil hewan</h3><Button type="button" variant="secondary" onClick={() => { sessionStorage.removeItem('jpc_customer_session'); setCustomer(undefined); setPet(newPet()); setWeight(''); }}>Keluar</Button></div>
        <Select aria-label="Pilih profil hewan" value={customer.pets.some((item) => item.id === pet.id) ? pet.id : ''} onChange={async (e) => {
          const selected = customer.pets.find((item) => item.id === e.target.value) ?? newPet();
          setWeight('');
          try { setPet(await mapAttachments(selected, 'load')); }
          catch { setPet(selected); setError('Foto profil gagal dimuat.'); }
        }}>
          <option value="">Tambah hewan</option>{customer.pets.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.id}</option>)}
        </Select>
        {([['name','Nama hewan'], ['breed','Ras'], ['birthday','Tanggal lahir'], ['microchip','Microchip'], ['allergy','Alergi']] as const).map(([key,label]) =>
          <Field key={key} label={label}><Input aria-label={label} required={key === 'name'} type={key === 'birthday' ? 'date' : 'text'} value={pet[key]} onChange={(e) => setPet({ ...pet, [key]: e.target.value })} /></Field>)}
        <Field label="Jenis hewan"><Select value={pet.species} onChange={(e) => setPet({ ...pet, species: e.target.value as typeof pet.species })}>{['Kucing','Anjing','Kelinci','Lainnya'].map((s) => <option key={s}>{s}</option>)}</Select></Field>
        <label><input type="checkbox" checked={pet.sterile} onChange={(e) => setPet({ ...pet, sterile: e.target.checked })} /> Sudah steril</label>
        <Field label="Berat baru (kg)"><Input type="number" min=".01" step=".01" value={weight} onChange={(e) => setWeight(e.target.value)} /></Field>
        <Field label="Warna"><Input value={pet.color ?? ''} onChange={e => setPet({ ...pet, color: e.target.value })} /></Field>
        <Field label="Jenis kelamin"><Select value={pet.gender ?? ''} onChange={e => setPet({ ...pet, gender: e.target.value })}>
          <option value="">Pilih</option><option>Jantan</option><option>Betina</option>
        </Select></Field>
        <Field label="Foto hewan"><Input key={pet.id} name="petPhoto" type="file" accept="image/jpeg,image/png,image/webp" /></Field>
        {customer.pets.some(item => item.id === pet.id) && <PetProfileHistory pet={pet} customerId={customer.id} /> }
      </> : challenge ? <>
        <p>Kode verifikasi simulasi <strong>{challenge.code}</strong> berlaku lima menit.</p>
        <Input aria-label="Kode verifikasi" required value={code} onChange={(e) => setCode(e.target.value)} />
        <Button type="button" variant="secondary" onClick={() => { setChallenge(undefined); setCode(''); }}>Ulangi verifikasi</Button>
      </> : <>
        <h3>{register ? 'Daftar pemilik hewan' : 'Masuk dengan kode simulasi'}</h3>
        {register ? <>{[['name','Nama lengkap'],['phone','Nomor WhatsApp'],['email','Email'],['address','Alamat'],['emergency','Kontak darurat']].map(([key,label]) =>
          <Field key={key} label={label}><Input name={key} aria-label={label} required type={key === 'email' ? 'email' : 'text'} pattern={key === 'phone' ? '[+0-9 ]{9,18}' : undefined} /></Field>)}
          <label><input required type="checkbox" /> Saya menyetujui pendaftaran akun simulasi.</label></> :
          <Field label="Email atau nomor telepon"><Input required value={contact} onChange={(e) => setContact(e.target.value)} /></Field>}
        <Button className="justify-self-start" type="button" variant="secondary" onClick={() => { setRegister(!register); setError(''); }}>{register ? 'Sudah punya akun' : 'Daftar akun'}</Button>
      </>}
      {error && <p role="alert">{error}</p>}
      <Button type="submit" disabled={saving}>{customer ? 'Simpan profil hewan' : challenge ? 'Verifikasi' : 'Minta kode simulasi'}</Button>
    </form></Card>
    </div>
    </div>
    {!customer && <><StorefrontPreview /><PublicInformation /></>}
  </div>;
}
