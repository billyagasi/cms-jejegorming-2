import { useQuery } from '@tanstack/react-query';
import { localOperations } from '../../data-layer';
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
  const [weight, setWeight] = useState('');
  const setTab = useAppStore((state) => state.setTab);

  function submit(form: HTMLFormElement) {
    const data = new FormData(form);
    const field = (key: string) => String(data.get(key) ?? '').trim();
    setError('');
    try {
      if (customer) {
        if (!pet.name.trim()) throw new Error('Isi nama hewan.');
        const next = { ...pet, weights: weight ? [...pet.weights, { date: todayISO(), kg: Number(weight) }] : pet.weights };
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
  }

  return <div className="mx-auto max-w-2xl space-y-4">
    <Card><h2 className="font-display text-xl font-bold">{customer ? customer.name : 'Jeje Pet Care'}</h2>
      <div className="mt-3 flex flex-wrap gap-2"><Button onClick={() => setTab('portal')}>Reservasi grooming</Button><Button variant="secondary" onClick={() => setTab('appointment')}>Booking klinik</Button><Button variant="secondary" onClick={() => setTab('hotel')}>Hotel Hewan</Button><Button variant="secondary" onClick={() => setTab('shop')}>Pet Shop</Button>{customer && <Button variant="secondary" onClick={() => setTab('documents')}>Riwayat & dokumen</Button>}</div>
    </Card>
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
    <Card><form className="space-y-3" onSubmit={(event) => { event.preventDefault(); submit(event.currentTarget); }}>
      {customer ? <>
        <div className="flex justify-between"><h3>Profil hewan</h3><Button type="button" variant="secondary" onClick={() => { sessionStorage.removeItem('jpc_customer_session'); setCustomer(undefined); setPet(newPet()); setWeight(''); }}>Keluar</Button></div>
        <Select aria-label="Pilih profil hewan" value={customer.pets.some((item) => item.id === pet.id) ? pet.id : ''} onChange={(e) => { setPet(customer.pets.find((item) => item.id === e.target.value) ?? newPet()); setWeight(''); }}>
          <option value="">Tambah hewan</option>{customer.pets.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.id}</option>)}
        </Select>
        {([['name','Nama hewan'], ['breed','Ras'], ['birthday','Tanggal lahir'], ['microchip','Microchip'], ['allergy','Alergi']] as const).map(([key,label]) =>
          <Field key={key} label={label}><Input aria-label={label} required={key === 'name'} type={key === 'birthday' ? 'date' : 'text'} value={pet[key]} onChange={(e) => setPet({ ...pet, [key]: e.target.value })} /></Field>)}
        <Field label="Jenis hewan"><Select value={pet.species} onChange={(e) => setPet({ ...pet, species: e.target.value as typeof pet.species })}>{['Kucing','Anjing','Kelinci','Lainnya'].map((s) => <option key={s}>{s}</option>)}</Select></Field>
        <label><input type="checkbox" checked={pet.sterile} onChange={(e) => setPet({ ...pet, sterile: e.target.checked })} /> Sudah steril</label>
        <Field label="Berat baru (kg)"><Input type="number" min=".01" step=".01" value={weight} onChange={(e) => setWeight(e.target.value)} /></Field>
        {pet.weights.map((w,i) => <p key={i}>{w.date} · {w.kg} kg</p>)}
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
        <Button type="button" variant="secondary" onClick={() => { setRegister(!register); setError(''); }}>{register ? 'Sudah punya akun' : 'Daftar akun'}</Button>
      </>}
      {error && <p role="alert">{error}</p>}
      <Button type="submit">{customer ? 'Simpan profil hewan' : challenge ? 'Verifikasi' : 'Minta kode simulasi'}</Button>
    </form></Card>
  </div>;
}
