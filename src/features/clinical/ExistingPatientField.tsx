import { useState } from 'react';
import { customers } from '../../data-layer/customers';
import { useAppointments, useInpatients, useReservations } from '../../data-layer/hooks';
import { Field, Input, Select } from '../../components/ui/Input';
import { buildClinicalPatients, type ClinicalPatientOption } from './clinicalPatients';

export default function ExistingPatientField({ value, onSelect }: {
  value: string;
  onSelect: (patient: ClinicalPatientOption | undefined) => void;
}) {
  const { data: reservations = [] } = useReservations();
  const { data: appointments = [] } = useAppointments();
  const { data: inpatients = [] } = useInpatients();
  const patients = buildClinicalPatients(appointments, reservations, inpatients);

  const [search, setSearch] = useState('');
  const ids = new Set(patients.map((patient) => patient.petId));
  for (const customer of customers()) {
    for (const pet of customer.pets) {
      if (!ids.has(pet.id)) patients.push({
        key: pet.id, customerId: customer.id, petId: pet.id, petName: pet.name, petType: pet.species, petBreed: pet.breed,
        ownerName: customer.name, ownerPhone: customer.phone, label: `${pet.name} · ${customer.name} · ${pet.id}`,
      });
    }
  }
  return (
    <Field label="Identitas pasien">
      <Input aria-label="Cari pemilik atau pasien" placeholder="Nama, nomor telepon, atau ID pasien" value={search} onChange={(e) => setSearch(e.target.value)} />
      <Select aria-label="Identitas pasien" value={value} onChange={(event) => onSelect(patients.find((patient) => patient.key === event.target.value))}>
        <option value="">Pasien baru</option>
        {patients.filter((patient) => patient.key === value || [patient.label, patient.ownerPhone].join(' ').toLowerCase().includes(search.trim().toLowerCase())).map((patient) => <option key={patient.key} value={patient.key}>{patient.label}</option>)}
      </Select>
    </Field>
  );
}
