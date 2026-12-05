import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRbac } from '../../app/useRbac';
import { useAppStore } from '../../app/store';
import { localOperations } from '../../data-layer';
import { currentCustomer } from '../../data-layer/customers';
import { hotelBill, nights, type HotelRoom, type HotelStay } from '../../data-layer/services';
import type { PetType } from '../../types';
import { formatRupiah, generateId, todayISO } from '../../lib/format';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import { Input, Select, Textarea } from '../../components/ui/Input';
import { attachment, field, FormField, photo, ServiceForm } from './ServiceForm';
import { useServiceMutation } from './useServiceMutation';

export default function HotelPage() {
  const { isAuthenticated: staff, can } = useRbac();
  const customer = currentCustomer();
  const setTab = useAppStore((state) => state.setTab);
  const query = useQuery({ queryKey: ['hotel', staff, customer?.id], queryFn: () => localOperations().hotelData(staff) });
  const mutation = useServiceMutation();
  const [id, setId] = useState(() => generateId('HOT'));
  const [newRoomKey, setNewRoomKey] = useState(0);
  const [date, setDate] = useState(todayISO);
  const [bookingPet, setBookingPet] = useState('');
  const species = customer?.pets.find((pet) => pet.id === bookingPet)?.species;
  const [departure, setDeparture] = useState('');
  const data = query.data;
  const rooms = data?.rooms ?? [];
  const hasSchedule = nights(date, departure) > 0;
  const openRooms = rooms.filter((room) => !data?.unavailable.some((stay) => room.id === stay.roomId && date < stay.departure && departure > stay.date));
  const dates = <div className="grid gap-3 sm:grid-cols-2">
    <label className="grid gap-1">Tanggal masuk<Input required type="date" min={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} /></label>
    <label className="grid gap-1">Tanggal keluar<Input required type="date" min={date} value={departure} onChange={(e) => setDeparture(e.target.value)} /></label>
  </div>;
  return <div className="space-y-4">
    <h2 className="font-display text-2xl font-bold">Hotel Hewan</h2>
    {!staff && <p className="text-sm text-slate-600 dark:text-slate-300">Lihat tarif per malam dan cek kandang untuk tanggal penitipan Anda.</p>}
    {(query.error || mutation.error) && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{(mutation.error ?? query.error)?.message}</p>}
    {query.isPending && <p role="status">Memuat kamar dan booking…</p>}
    <div className="grid gap-4 lg:grid-cols-2">
      {staff ? <Card className="space-y-3"><h3 className="font-bold">Kandang dan tarif</h3>
        {[...rooms, null].map((room) => <RoomEditor key={room?.id ?? newRoomKey} room={room} disabled={!can('edit') || mutation.isPending} save={(value) => mutation.mutate(() => localOperations().saveHotelRoom(value), { onSuccess: () => { if (!room) setNewRoomKey((key) => key + 1); } })} />)}
      </Card> : <Card className="space-y-3"><h3 className="font-bold">Booking penitipan</h3>
        {!customer?.pets.length ? <>{dates}
          <p className="text-sm">{customer ? 'Tambahkan profil hewan untuk membuat booking.' : 'Masuk untuk memilih hewan dan membuat booking.'}</p>
          <Button onClick={() => setTab(customer ? 'customerDashboard' : 'home')}>Buka profil pelanggan</Button></> :
          <ServiceForm label="Pesan kandang" disabled={mutation.isPending || !openRooms.length || nights(date, departure) < 1} onSubmit={(form) => {
            mutation.mutate(async () => localOperations().bookHotel({ id, petId: field(form, 'pet'), roomId: field(form, 'room'), date, departure,
              emergency: field(form, 'emergency'), care: field(form, 'care'), consent: form.has('consent'), vaccineProof: await attachment(form, 'vaccine', ['image/jpeg','image/png','image/webp','application/pdf']) }), { onSuccess: () => setId(generateId('HOT')) });
          }}>
            <label className="grid gap-1">Hewan<Select required name="pet" value={bookingPet} onChange={(e) => setBookingPet(e.target.value)}><option value="" disabled>Pilih hewan</option>{customer.pets.map((pet) => <option key={pet.id} value={pet.id}>{pet.name} · {pet.species}</option>)}</Select></label>
            {dates}
            <label className="grid gap-1">Kandang tersedia<Select name="room" required defaultValue=""><option value="" disabled>Pilih kandang</option>{openRooms.map((room) => <option key={room.id} value={room.id}>{room.name} · {formatRupiah((species ? room.rateBySpecies?.[species] : undefined) ?? room.rate)}/malam</option>)}</Select></label>
            {!openRooms.length && <p className="text-sm">Tidak ada kandang tersedia pada tanggal ini.</p>}
            <FormField label="Kontak darurat" name="emergency" value={customer.emergency || customer.phone} />
            <label className="grid gap-1">Makanan, jadwal makan, obat, dan kebutuhan khusus<Textarea required name="care" /></label>
            <FormField label="Bukti vaksin (opsional)" name="vaccine" type="file" required={false} />
            <label><input type="checkbox" name="consent" required /> Saya menyetujui penitipan sesuai jadwal dan rencana perawatan di atas.</label>
          </ServiceForm>}
      </Card>}
      <Card><h3 className="mb-2 font-bold">Kalender kandang</h3>
        <ul className="divide-y dark:divide-slate-700">{rooms.map((room) => <li key={room.id} className="space-y-1 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">{room.name}</p>
            {hasSchedule && !staff && (openRooms.includes(room) ? <Badge tone="emerald">Tersedia</Badge> : <Badge tone="amber">Terisi</Badge>)}
          </div>
          <p className="text-sm">{formatRupiah((species ? room.rateBySpecies?.[species] : undefined) ?? room.rate)}/malam</p>
          {data?.unavailable.filter((stay) => stay.roomId === room.id && stay.departure > todayISO()).map((stay) =>
            <p key={stay.date + stay.departure} className="text-sm text-slate-600 dark:text-slate-300">Terisi {stay.date} hingga {stay.departure}</p>)}
        </li>)}</ul>
        {!rooms.length && !query.isPending && <p>Belum ada kandang.</p>}
      </Card>
    </div>
    {(staff || customer) && <><h3 className="font-bold">{staff ? 'Booking penitipan' : 'Booking saya'}</h3>
    {data && !data.stays.length && <p className="text-sm">Belum ada booking.</p>}
    <div className="grid gap-4 lg:grid-cols-2">{data?.stays.map((stay) => <StayCard key={stay.id} stay={stay} staff={staff} edit={can('edit')} approve={can('approve')} pending={mutation.isPending}
      save={(action) => mutation.mutate(action)} />)}</div></>}
  </div>;
}

const speciesOptions: PetType[] = ['Kucing', 'Anjing', 'Kelinci', 'Lainnya'];

function RoomEditor({ room, save, disabled }: { room: HotelRoom | null; save: (room: HotelRoom) => void; disabled: boolean }) {
  const [id] = useState(() => generateId('RM'));
  return <details><summary className="cursor-pointer py-1">{room?.name ?? 'Tambah kandang'}</summary>
    <ServiceForm label="Simpan kandang" disabled={disabled} onSubmit={(form) => {
      const rateBySpecies = Object.fromEntries(speciesOptions.filter((pet) => field(form, pet) !== '').map((pet) => [pet, Number(form.get(pet))]));
      save({ id: room?.id ?? id, name: field(form, 'name'), rate: Number(form.get('rate')), active: form.has('active'),
        rateBySpecies, checkInTime: field(form, 'checkIn'), checkOutTime: field(form, 'checkOut'),
        earlyFee: Number(form.get('early')), lateFee: Number(form.get('late')), roundTo: Number(form.get('round') || 1) });
    }}>
      <FormField label="Nama atau tipe kandang" name="name" value={room?.name} />
      <FormField label="Tarif per malam (Rp)" name="rate" type="number" min={0} value={room?.rate} />
      <details><summary>Tarif dan jam khusus</summary><div className="grid gap-2 pt-2 sm:grid-cols-2">
        {speciesOptions.map((pet) => <FormField key={pet} label={`Tarif ${pet} per malam (Rp)`} name={pet} type="number" min={0} required={false} value={room?.rateBySpecies?.[pet]} />)}
        <FormField label="Jam check-in" name="checkIn" type="time" required={false} value={room?.checkInTime} />
        <FormField label="Jam check-out" name="checkOut" type="time" required={false} value={room?.checkOutTime} />
        <FormField label="Biaya early check-in (Rp)" name="early" type="number" min={0} required={false} value={room?.earlyFee} />
        <FormField label="Biaya late check-out (Rp)" name="late" type="number" min={0} required={false} value={room?.lateFee} />
        <FormField label="Pembulatan ke atas (kelipatan Rp)" name="round" type="number" min={1} required={false} value={room?.roundTo} />
      </div></details>
      <label><input type="checkbox" name="active" defaultChecked={room?.active ?? true} /> Terima booking baru</label>
    </ServiceForm>
  </details>;
}

function StayCard({ stay, staff, edit, approve, pending, save }: {
  stay: HotelStay; staff: boolean; edit: boolean; approve: boolean; pending: boolean; save: (operation: () => Promise<void>) => void;
}) {
  const update = (action: Parameters<ReturnType<typeof localOperations>['updateStay']>[1]) => localOperations().updateStay(stay.id, action);
  return <Card className="space-y-3"><div className="flex flex-wrap justify-between gap-2"><h4 className="font-bold">{stay.petName} · {stay.room.name}</h4><Badge tone="brand">{stay.status}</Badge></div>
    <p className="text-sm">{stay.date} hingga {stay.departure} · {formatRupiah(hotelBill(stay).reduce((sum, line) => sum + line.subtotal, 0))}</p>
    <p className="break-words text-sm">{stay.id} · {stay.ownerName} · {stay.emergency}</p>
    <p className="whitespace-pre-wrap text-sm">{stay.care}</p>
    {stay.vaccineProof && <a className="text-sm underline" href={stay.vaccineProof} download="bukti-vaksin">Unduh bukti vaksin</a>}
    {stay.arrival && <p className="text-sm">Masuk · {stay.arrival.condition} · {stay.arrival.weight} kg · {stay.arrival.actor}</p>}
    {stay.arrival?.photo && <img className="max-h-32 rounded" src={stay.arrival.photo} alt="Kondisi saat masuk" />}
    {stay.reports.map((report) => <details key={report.day + report.period} className="text-sm"><summary>{report.day} · {report.period} · {report.actor}</summary>
      <p>{report.condition}</p><p>Makan {report.meal || '—'} · minum {report.water || '—'} · BAB/BAK {report.elimination || '—'}</p>
      <p>{report.activity} {report.medication}</p>{report.photo && <img className="max-h-40 rounded" src={report.photo} alt="Dokumentasi perawatan hotel" />}
      {report.video && <video className="max-h-48 w-full" controls preload="metadata" src={report.video} aria-label="Video aktivitas hotel" />}
    </details>)}
    {stay.departureNotes && <p className="text-sm">Evaluasi akhir · {stay.departureNotes}</p>}
    {stay.handover && <p className="text-sm">Diterima {stay.handover.recipient} · {stay.handover.actor}</p>}
    {staff && stay.status === 'Booked' && <details><summary>Check-in</summary>
      <ServiceForm label="Catat check-in" disabled={!edit || pending} onSubmit={(form) => save(async () => update({ kind: 'arrival', condition: field(form, 'condition'),
        weight: Number(form.get('weight')), belongings: field(form, 'belongings'), photo: await photo(form) }))}>
        <FormField label="Kondisi awal" name="condition" /><label className="grid gap-1">Berat (kg)<Input type="number" step=".01" min=".01" required name="weight" /></label>
        <FormField label="Barang bawaan" name="belongings" required={false} /><FormField label="Foto check-in" name="photo" type="file" required={false} />
      </ServiceForm>
      <Button className="mt-3" variant="secondary" disabled={!approve || pending} onClick={() => save(() => update({ kind: 'cancel' }))}>Batalkan booking</Button>
    </details>}
    {staff && stay.status === 'Checked In' && <>
      <details><summary>Laporan pagi dan sore</summary>
        <ServiceForm label="Simpan laporan" disabled={!edit || pending} onSubmit={(form) => save(async () => update({ kind: 'report', report: {
          day: field(form, 'day'), period: field(form, 'period') === 'Sore' ? 'Sore' : 'Pagi', condition: field(form, 'condition'),
          meal: field(form, 'meal'), water: field(form, 'water'), elimination: field(form, 'elimination'), activity: field(form, 'activity'),
          medication: field(form, 'medication'), photo: await photo(form), video: await attachment(form, 'video', ['video/mp4','video/webm']),
        } }))}>
          <FormField label="Tanggal laporan" name="day" type="date" value={todayISO()} />
          <label className="grid gap-1">Periode<Select name="period"><option>Pagi</option><option>Sore</option></Select></label>
          <FormField label="Kondisi umum" name="condition" />
          {[['meal','Porsi makan'],['water','Takaran minum'],['elimination','BAB dan BAK'],['activity','Aktivitas dan kebersihan kandang'],['medication','Pemberian obat']].map(([name,label]) => <FormField key={name} label={label} name={name} required={false} />)}
          <FormField label="Foto laporan" name="photo" type="file" required={false} />
          <FormField label="Video aktivitas" name="video" type="file" required={false} />
        </ServiceForm>
      </details>
      <details><summary>Siapkan serah terima dan tagihan</summary><ServiceForm label="Kirim tagihan ke POS" disabled={!edit || pending} onSubmit={(form) => save(() => update({
        kind: 'prepare', notes: field(form, 'notes'),
        extra: field(form, 'extra') ? { name: field(form, 'extra'), price: Number(form.get('price')) } : undefined,
      }))}><FormField label="Evaluasi akhir" name="notes" /><FormField label="Biaya tambahan" name="extra" required={false} /><FormField label="Nominal tambahan (Rp)" name="price" type="number" min={0} required={false} /></ServiceForm></details>
    </>}
    {staff && stay.status === 'Siap Serah Terima' && <ServiceForm label="Catat serah terima" disabled={!approve || pending} onSubmit={(form) => save(() => update({ kind: 'handover', recipient: field(form, 'recipient') }))}>
      <FormField label="Nama penerima yang diverifikasi" name="recipient" />
    </ServiceForm>}
  </Card>;
}
