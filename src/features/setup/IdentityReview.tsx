import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import Button from '../../components/ui/Button';
import { Select } from '../../components/ui/Input';
import { getRepository } from '../../data-layer';
import { useAppointments, useInpatients, useReservations } from '../../data-layer/hooks';
import { buildClinicalPatients } from '../clinical/clinicalPatients';

export default function IdentityReview() {
  const { data: grooming = [] } = useReservations();
  const { data: clinic = [] } = useAppointments();
  const { data: stays = [] } = useInpatients();
  const patients = buildClinicalPatients(clinic, grooming, stays);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const qc = useQueryClient();
  const merge = useMutation({
    mutationFn: () => getRepository().linkPatient(from, to),
    onSuccess: () => { setFrom(''); setTo(''); return qc.invalidateQueries(); },
  });
  return <details className="rounded-xl border p-4"><summary>Tinjau identitas pasien lama</summary>
    <p className="my-2 text-sm">Pilih dua catatan setelah memverifikasi bahwa pemilik dan hewannya sama.</p>
    <div className="grid gap-3 md:grid-cols-2">{[['Identitas lama',from,setFrom],['Identitas tujuan',to,setTo]].map(([label,value,update]) =>
      <label key={String(label)}>{String(label)}<Select value={String(value)} onChange={(e) => (update as (v: string) => void)(e.target.value)}>
        <option value="">Pilih pasien</option>{patients.map((p) => <option value={p.key} key={p.key}>{p.label}</option>)}
      </Select></label>)}</div>
    <Button disabled={!from || !to || from === to || merge.isPending} onClick={() => {
      if (window.confirm('Hubungkan seluruh riwayat identitas lama ke pasien tujuan?')) merge.mutate();
    }}>Hubungkan riwayat</Button>
  </details>;
}
