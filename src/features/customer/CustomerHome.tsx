import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Hotel, Scissors, ShoppingBag, Stethoscope } from 'lucide-react';
import { useAppStore } from '../../app/store';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import { Field, Input, Select } from '../../components/ui/Input';
import { findVerifiedCustomer, localOperations } from '../../data-layer';
import { mapAttachments } from '../../data-layer/attachments';
import { currentCustomer, newPet, saveCustomer, setCustomerSession, type Customer } from '../../data-layer/customers';
import { formatDateID, todayISO } from '../../lib/format';
import DocumentsPage from '../services/DocumentsPage';
import { attachment, field } from '../services/ServiceForm';
import CustomerEmailDialog from './CustomerEmailDialog';
import PetProfileHistory from './PetProfileHistory';
import { PublicInformation, PublicWelcome } from './PublicWelcome';
import StorefrontPreview from './StorefrontPreview';

const services = [
  ['portal', 'Reservasi grooming', Scissors], ['appointment', 'Booking klinik', Stethoscope],
  ['hotel', 'Hotel Hewan', Hotel], ['shop', 'Pet Shop', ShoppingBag],
] as const;

const sections = [
  ['services', 'Layanan'], ['membership', 'Membership'], ['transactions', 'Transaksi'], ['medical', 'Rekam Medis'],
] as const;

function ServiceMenu() {
  const setTab = useAppStore((state) => state.setTab);
  return <Card>
    <h2 id="pesan-layanan" tabIndex={-1} className="font-display text-xl font-semibold">Pesan layanan</h2>
    <div className="mt-3 grid gap-2 sm:grid-cols-2">
      {services.map(([tab, label, Icon]) => <Button key={tab} variant="secondary" onClick={() => setTab(tab)} className="justify-start">
        <Icon size={18} aria-hidden="true" />{label}
      </Button>)}
    </div>
  </Card>;
}

export default function CustomerHome({ dashboard = false }: { dashboard?: boolean }) {
  const setTab = useAppStore((state) => state.setTab);
  const [customer, setCustomer] = useState(currentCustomer);
  const [loginOpen, setLoginOpen] = useState(false);
  const [section, setSection] = useState<typeof sections[number][0]>('services');

  if (!dashboard || !customer) return <div className="mx-auto max-w-5xl space-y-5">
    <PublicWelcome onLogin={customer ? undefined : () => setLoginOpen(true)} />
    <ServiceMenu />
    <StorefrontPreview />
    <PublicInformation />
    {loginOpen && <CustomerEmailDialog onClose={() => setLoginOpen(false)} onVerified={(email) => {
      const profile = findVerifiedCustomer(email);
      if (!profile) throw new Error('Email ini belum memiliki profil. Pesan grooming untuk memulai.');
      setCustomerSession(profile.id);
      setCustomer(profile);
      setLoginOpen(false);
      setSection('services');
      setTab('customerDashboard');
    }} />}
  </div>;

  return <div className="mx-auto max-w-5xl space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="font-display text-2xl font-semibold">Dashboard pelanggan</h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">{customer.name}</p>
      </div>
      <Button variant="secondary" onClick={() => { setCustomerSession(null); setCustomer(undefined); setTab('home'); }}>Keluar</Button>
    </header>
    <nav aria-label="Menu dashboard pelanggan" className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
      {sections.map(([id, label]) => <Button key={id} aria-pressed={section === id} variant={section === id ? 'primary' : 'secondary'}
        onClick={() => setSection(id)}>{label}</Button>)}
    </nav>
    {section === 'services' && <>
      <ActiveServices customerId={customer.id} />
      <ServiceMenu />
      <ContactProfile customer={customer} onSave={setCustomer} />
    </>}
    {section === 'membership' && <Membership customerId={customer.id} />}
    {section === 'transactions' && <DocumentsPage key="transactions" section="transactions" />}
    {section === 'medical' && <>
      <PetProfiles customer={customer} onSave={setCustomer} />
      <DocumentsPage key="medical" section="medical" />
    </>}
  </div>;
}

function ActiveServices({ customerId }: { customerId: string }) {
  const active = useQuery({ queryKey: ['customer-services', customerId], queryFn: () => localOperations().activeCustomerServices() });
  return <Card>
    <h2 className="font-display text-xl font-semibold">Layanan aktif</h2>
    {active.isPending ? <p role="status" className="mt-2 text-sm">Memuat layanan…</p> : active.isError ? (
      <p role="alert" className="mt-2 text-sm text-rose-700 dark:text-rose-300">Layanan aktif gagal dimuat.</p>
    ) : active.data.length ? <ul className="mt-2 divide-y divide-slate-200 dark:divide-slate-700">
      {active.data.map((item) => <li key={item.id} className="flex flex-wrap justify-between gap-x-3 py-2 text-sm">
        <div><strong>{item.title}</strong><p>{formatDateID(item.date.slice(0, 10))}</p></div>
        <span>{item.status}</span>
      </li>)}
    </ul> : <p className="mt-2 text-sm">Belum ada layanan aktif.</p>}
  </Card>;
}

function Membership({ customerId }: { customerId: string }) {
  const membership = useQuery({ queryKey: ['membership', customerId], queryFn: () => localOperations().memberData() });
  return <Card className="space-y-3">
    <h2 className="font-display text-xl font-semibold">Membership</h2>
    {membership.isPending ? <p role="status">Memuat membership…</p> : membership.isError ? (
      <p role="alert" className="text-rose-700 dark:text-rose-300">Membership gagal dimuat.</p>
    ) : membership.data && <>
      <p>{membership.data.tier} · <strong>{membership.data.entries.reduce((sum, entry) => sum + entry.delta, 0)} poin</strong></p>
      {membership.data.entries.length ? <ul className="divide-y divide-slate-200 text-sm dark:divide-slate-700">
        {membership.data.entries.map((entry) => <li key={entry.id} className="flex flex-wrap justify-between gap-x-3 py-2">
          <span>{entry.reason} · {formatDateID(entry.date.slice(0, 10))}</span><strong>{entry.delta > 0 ? '+' : ''}{entry.delta} poin</strong>
        </li>)}
      </ul> : <p className="text-sm">Belum ada riwayat poin.</p>}
    </>}
  </Card>;
}

function ContactProfile({ customer, onSave }: { customer: Customer; onSave: (profile: Customer) => void }) {
  const [feedback, setFeedback] = useState('');
  const [failed, setFailed] = useState(false);
  return <Card>
    <details>
      <summary className="cursor-pointer font-semibold">Profil pemilik</summary>
      <form className="mt-3 grid gap-3" onSubmit={(event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const profile = { ...customer, name: field(values, 'name'), phone: field(values, 'phone'), address: field(values, 'address'), emergency: field(values, 'emergency') };
        try { saveCustomer(profile); onSave(profile); setFailed(false); setFeedback('Profil tersimpan.'); }
        catch (error) { setFailed(true); setFeedback(error instanceof Error ? error.message : 'Profil gagal disimpan.'); }
      }}>
        <Field label="Email masuk"><Input readOnly value={customer.email} /></Field>
        <Field label="Nama lengkap" required><Input name="name" required defaultValue={customer.name} /></Field>
        <Field label="Nomor WhatsApp" required><Input name="phone" required type="tel" defaultValue={customer.phone} /></Field>
        <Field label="Alamat"><Input name="address" defaultValue={customer.address} /></Field>
        <Field label="Kontak darurat"><Input name="emergency" type="tel" defaultValue={customer.emergency} /></Field>
        {feedback && <p role={failed ? 'alert' : 'status'}>{feedback}</p>}
        <Button type="submit" className="justify-self-start">Simpan profil</Button>
      </form>
    </details>
  </Card>;
}

function PetProfiles({ customer, onSave }: { customer: Customer; onSave: (profile: Customer) => void }) {
  const [pet, setPet] = useState(() => customer.pets[0] ?? newPet());
  const [weight, setWeight] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const isSaved = customer.pets.some((item) => item.id === pet.id);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      const name = pet.name.trim();
      if (!name) throw new Error('Isi nama hewan.');
      if (weight && (!Number.isFinite(Number(weight)) || Number(weight) <= 0)) throw new Error('Isi berat yang valid.');
      const picture = await attachment(data, 'petPhoto', ['image/jpeg', 'image/png', 'image/webp']);
      const next = await mapAttachments({ ...pet, name, photo: picture ?? pet.photo, weights: weight ? [...pet.weights, { date: todayISO(), kg: Number(weight) }] : pet.weights }, 'store');
      const latest = currentCustomer();
      if (!latest || latest.id !== customer.id) return;
      const updated = { ...latest, pets: [...latest.pets.filter((item) => item.id !== pet.id), next] };
      saveCustomer(updated);
      onSave(updated);
      setPet(next);
      setWeight('');
      setSaved(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Profil hewan gagal disimpan.');
    } finally {
      setSaving(false);
    }
  }

  return <Card className="space-y-3">
    <h2 className="font-display text-xl font-semibold">Hewan saya</h2>
    <Field label="Pilih hewan" className="max-w-sm">
      <Select value={isSaved ? pet.id : ''} disabled={saving} onChange={(event) => {
        setPet(customer.pets.find((item) => item.id === event.target.value) ?? newPet());
        setWeight('');
        setSaved(false);
        setError('');
      }}>
        <option value="">Tambah hewan</option>
        {customer.pets.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.species}</option>)}
      </Select>
    </Field>
    {isSaved && <PetProfileHistory pet={customer.pets.find((item) => item.id === pet.id) ?? pet} customerId={customer.id} />}
    {saved && <p role="status">Profil hewan tersimpan.</p>}
    <details open={!isSaved}>
      <summary className="cursor-pointer font-semibold">{isSaved ? 'Edit profil hewan' : 'Data hewan baru'}</summary>
      <form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={(event) => void submit(event)}>
        {([['name', 'Nama hewan'], ['breed', 'Ras'], ['birthday', 'Tanggal lahir'], ['microchip', 'Microchip'], ['allergy', 'Alergi'], ['color', 'Warna']] as const).map(([key, label]) =>
          <Field key={key} label={label} required={key === 'name'}><Input required={key === 'name'} type={key === 'birthday' ? 'date' : 'text'} value={pet[key] ?? ''}
            onChange={(event) => setPet({ ...pet, [key]: event.target.value })} /></Field>)}
        <Field label="Jenis hewan"><Select value={pet.species} onChange={(event) => setPet({ ...pet, species: event.target.value as typeof pet.species })}>
          {['Kucing', 'Anjing', 'Kelinci', 'Lainnya'].map((species) => <option key={species}>{species}</option>)}
        </Select></Field>
        <Field label="Jenis kelamin"><Select value={pet.gender ?? ''} onChange={(event) => setPet({ ...pet, gender: event.target.value })}>
          <option value="">Pilih</option><option>Jantan</option><option>Betina</option>
        </Select></Field>
        <Field label="Berat baru (kg)"><Input type="number" min=".01" step=".01" value={weight} onChange={(event) => setWeight(event.target.value)} /></Field>
        <Field label="Foto hewan"><Input key={pet.id} name="petPhoto" type="file" accept="image/jpeg,image/png,image/webp" /></Field>
        <label className="flex min-h-11 items-center gap-2 sm:col-span-2"><input type="checkbox" checked={pet.sterile} onChange={(event) => setPet({ ...pet, sterile: event.target.checked })} /> Sudah steril</label>
        {error && <p role="alert" className="text-rose-700 sm:col-span-2 dark:text-rose-300">{error}</p>}
        <Button type="submit" disabled={saving} className="justify-self-start">Simpan profil hewan</Button>
      </form>
    </details>
  </Card>;
}
