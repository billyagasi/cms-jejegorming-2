import { useState } from 'react';
import Button from '../../components/ui/Button';
import { Field, Input, Select } from '../../components/ui/Input';
import { localOperations } from '../../data-layer';
import { customerByContact, type Customer } from '../../data-layer/customers';
import type { PetType } from '../../types';
import type { ClinicalPatientOption } from '../clinical/clinicalPatients';

export default function WalkInCustomer({ onSelect, patient }: {
  onSelect: (selected: ClinicalPatientOption) => void;
  patient: { name: string; species: PetType; breed: string; owner: string; phone: string };
}) {
  const [contact, setContact] = useState('');
  const [found, setFound] = useState<Customer>();
  const [searched, setSearched] = useState(false);
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const select = (customer: Customer, pet: Customer['pets'][number]) => onSelect({
    key: pet.id, label: pet.name, customerId: customer.id, petId: pet.id, petName: pet.name,
    petType: pet.species, petBreed: pet.breed, ownerName: customer.name, ownerPhone: customer.phone,
  });
  return <details className="rounded-lg border border-slate-300 p-3 dark:border-slate-700">
    <summary className="font-semibold">Cari atau daftar akun pelanggan</summary>
    <div className="mt-2 grid gap-2">
      <Field label="Nomor WhatsApp atau email pelanggan"><Input value={contact} onChange={event => {
        setContact(event.target.value); setSearched(false); setFound(undefined); setMessage('');
      }} /></Field>
      <Button type="button" variant="secondary" disabled={!contact.trim()} onClick={() => {
        const customer = customerByContact(contact);
        setFound(customer);
        setEmail(customer?.email ?? (contact.includes('@') ? contact.trim() : ''));
        setSearched(true);
        setMessage(customer ? `Akun ditemukan · ${customer.name}` : 'Akun belum ditemukan. Isi nama pemilik, WhatsApp, dan nama pasien di formulir walk-in.');
      }}>Cari akun</Button>
      {found && <Field label="Hewan pada akun"><Select value="" onChange={event => {
        const pet = found.pets.find(row => row.id === event.target.value);
        if (pet) select(found, pet);
      }}><option value="">Pilih hewan terdaftar</option>{found.pets.map(pet => <option key={pet.id} value={pet.id}>{pet.name}</option>)}</Select></Field>}
      {searched && <>
        {!found && <Field label="Email untuk akun baru"><Input type="email" value={email} onChange={event => setEmail(event.target.value)} /></Field>}
        <Button type="button" onClick={() => {
          try {
            const { customer, pet } = localOperations().registerWalkInCustomer({ ...patient, email, customerId: found?.id });
            setFound(customer);
            select(customer, pet);
            setMessage(`${pet.name} ditautkan ke akun ${customer.name}.`);
          } catch (error) { setMessage(error instanceof Error ? error.message : 'Pendaftaran gagal.'); }
        }}>{found ? 'Tambah hewan dari formulir' : 'Daftarkan akun dan hewan'}</Button>
      </>}
      {message && <p role="status" className="text-sm">{message}</p>}
    </div>
  </details>;
}
