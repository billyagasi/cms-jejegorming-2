import { useQuery } from '@tanstack/react-query';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { localOperations } from '../../data-layer';
import { mapAttachments } from '../../data-layer/attachments';
import type { CustomerPet } from '../../data-layer/customers';
import { todayISO } from '../../lib/format';

export default function PetProfileHistory({ pet, customerId }: { pet: CustomerPet; customerId: string }) {
  const { data, isPending, isError } = useQuery({
    queryKey: ['pet-vaccines', customerId, pet.id],
    queryFn: () => localOperations().customerVaccineRecords(pet.id),
  });
  const { data: photo } = useQuery({ queryKey: ['pet-photo', customerId, pet.id, pet.photo], enabled: !!pet.photo,
    queryFn: () => mapAttachments(pet.photo, 'load') });
  const today = todayISO();
  const years = pet.birthday && today >= pet.birthday
    ? Number(today.slice(0, 4)) - Number(pet.birthday.slice(0, 4)) - Number(today.slice(5) < pet.birthday.slice(5))
    : undefined;
  const weights = [...pet.weights].sort((a, b) => a.date.localeCompare(b.date));
  return <section className="grid gap-3" aria-label="Riwayat profil">
    {photo && <img src={photo} alt={`Foto ${pet.name}`} className="size-28 rounded-xl object-cover" />}
    {years !== undefined && <p className="text-sm">Umur · {years > 0 ? `${years} tahun` : 'Kurang dari 1 tahun'}</p>}
    <h4 className="font-semibold">Riwayat berat</h4>
    {weights.length > 1 && <div className="h-36 min-w-0" aria-hidden="true">
      <ResponsiveContainer><AreaChart data={weights}>
        <XAxis dataKey="date" tickFormatter={date => date.slice(5)} />
        <YAxis width={38} />
        <Tooltip formatter={value => [`${value} kg`, 'Berat']} />
        <Area dataKey="kg" stroke="#0f766e" fill="#99f6e4" />
      </AreaChart></ResponsiveContainer>
    </div>}
    {weights.length ? <ul className="text-sm">{weights.map((entry, i) => <li key={i}>{entry.date} · {entry.kg} kg</li>)}</ul>
      : <p className="text-sm">Belum ada penimbangan.</p>}
    <h4 className="font-semibold">Buku vaksin</h4>
    {isPending ? <p role="status">Memuat data vaksin…</p> : isError ? <p role="alert">Data vaksin gagal dimuat.</p> :
      data.length ? <ul className="space-y-2 text-sm">{data.map(row => <li key={row.id}>
        <strong>{row.vaccineName}</strong> · {row.givenDate}
        {row.nextDueDate && <p>Booster · {row.nextDueDate}</p>}
        {row.batchNumber && <p>Batch · {row.batchNumber}</p>}
        {row.proof && <img className="mt-2 max-h-32 rounded-lg" src={row.proof} alt={`Bukti vaksin ${row.vaccineName}`} />}
      </li>)}</ul> : <p className="text-sm">Belum ada vaksin tercatat untuk hewan ini.</p>}
  </section>;
}
