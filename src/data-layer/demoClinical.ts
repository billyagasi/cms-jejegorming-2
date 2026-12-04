import type { Appointment, ClinicalFollowUp, GroomingStep, Inpatient, Reservation, Surgery, VaccinationRecord } from '../types';
import type { Customer } from './customers';
import { daysFromNow, isoAt } from './demoDates';

export function buildDemoClinical(customer: Customer) {
  const activePet = customer.pets[0];
  const owner = { customerId: customer.id, ownerName: customer.name, ownerPhone: customer.phone };
  const patient = { ...owner, petId: activePet.id, petName: activePet.name, petType: activePet.species, petBreed: activePet.breed };
  const doctor = 'drh. Ratna Wijaya';
  const now = isoAt(0, 8);
  const history = isoAt(-3, 11);
  const steps: GroomingStep[] = ['Pemeriksaan awal', 'Perawatan dasar', 'Mandi', 'Pengeringan', 'Pemeriksaan akhir'].map((name, i) =>
    ({ id: `step-${i + 1}`, name, status: 'completed', pic: 'senior', startedAt: isoAt(-3, 9), finishedAt: history }));
  const finished: Reservation = {
    ...patient, id: 'demo-nara-grooming-history', status: 'Completed', steps, date: daysFromNow(-3), timeSlot: '09:00 - 10:00',
    packageType: 'Mandi Bersih (Basic)', price: 65000, basePrice: 65000, createdAt: history,
    resume: { skinCondition: 'Baik', hairCondition: 'Bersih', earCondition: 'Bersih', nailCondition: 'Dirapikan', inspector: 'senior',
      beforePhoto: '/demo/images.jpg', afterPhoto: '/demo/images.jpg',
      groomingNotes: 'Foto sebelum dan sesudah menggunakan gambar ilustrasi yang sama untuk demo.', recommendations: 'Sisir bulu secara rutin.' },
  };
  const grooming: Reservation[] = [finished, { ...finished, id: 'demo-nara-grooming-queue', date: daysFromNow(1),
    status: 'Waiting', resume: undefined, steps: steps.map(({ id, name, pic }) => ({ id, name, pic, status: 'pending' })), createdAt: now }];
  const visit: Appointment = {
    ...owner, id: 'demo-nara-clinic-history', date: daysFromNow(-3), timeSlot: '11:00 - 12:00', doctorName: doctor,
    accommodation: 'Diantar Sendiri', status: 'Completed', completedAt: history, createdAt: history, billClosed: true,
    service: { name: 'Pemeriksaan umum', price: 85000, category: 'Klinik', description: 'Pemeriksaan rutin demo' },
    pets: [{ ...patient, visitId: 'VIS-demo-nara-clinic-history', reasons: ['Check-up'], conditionStory: 'Pemeriksaan rutin demo.',
      diagnosis: 'Kondisi umum stabil', complaints: [], preVisitAnswers: [], treatments: [], examination: { weight: 4.2 } }],
  };
  const clinic: Appointment[] = [visit, { ...visit, id: 'demo-nara-clinic-queue', date: daysFromNow(0), timeSlot: '13:00 - 14:00', status: 'Waiting',
    completedAt: undefined, billClosed: false, createdAt: now, pets: visit.pets.map(pet => ({ ...pet,
      visitId: 'VIS-demo-nara-clinic-queue', diagnosis: undefined, examination: undefined, conditionStory: 'Kontrol setelah rawat inap.' })) }];
  const stay: Inpatient = {
    ...patient, id: 'demo-nara-inpatient', cageNumber: 'Rawat Inap Demo B', doctorName: doctor, emergencyContact: customer.emergency,
    consentSigner: customer.name, admissionDate: daysFromNow(-3), dischargeDate: daysFromNow(-2), status: 'Sudah Pulang',
    diagnosis: 'Observasi contoh', dischargeApproval: { actor: 'dokter-demo', role: 'Dokter Hewan', timestamp: isoAt(-2, 16) },
    dailyNotes: ['08:00', '16:00'].map((time, i) => ({ id: `demo-nara-note-${i}`, date: daysFromNow(-2), time,
      temperature: 38.5, condition: i ? 'Aktif dan makan dengan baik' : 'Observasi pagi', checkedBy: doctor, treatment: 'Pemantauan kondisi',
      inventoryItems: [], createdAt: isoAt(-2, i ? 16 : 8) })), createdAt: history, updatedAt: isoAt(-2, 16),
  };
  const operation: Surgery = {
    id: 'demo-nara-surgery', patient, surgeonName: doctor, date: daysFromNow(-12), time: '10:00', status: 'Selesai',
    urgency: 'Rutin', procedureName: 'Tindakan elektif (Demo)', consentSigner: customer.name, estimate: 350000,
    preOpAssessment: 'Evaluasi praoperasi tercatat.', anesthesiaNotes: 'Catatan anestesi simulasi.',
    procedureNotes: 'Prosedur contoh selesai sesuai rencana.', recoveryNotes: 'Pasien stabil setelah observasi.', resourceItems: [],
    createdAt: isoAt(-12, 8), updatedAt: isoAt(-12, 13),
  };
  const vaccine: VaccinationRecord = {
    id: 'demo-nara-vaccine', patient, vaccineName: 'Vaksin inti (Demo)', vaccineType: 'Inti', givenDate: daysFromNow(-35),
    nextDueDate: daysFromNow(7), expiresOn: daysFromNow(150), veterinarianName: doctor, batchNumber: 'DEMO-VAC-01',
    status: 'Perlu Booster', createdAt: isoAt(-35, 9), updatedAt: isoAt(-35, 9),
  };
  const reminder: ClinicalFollowUp = {
    id: 'demo-nara-control', patient, sourceType: 'Rawat Inap', sourceId: stay.id, followUpDate: daysFromNow(2),
    status: 'Pending', staffInCharge: doctor, lastCondition: 'Stabil', recommendedAction: 'Kontrol terjadwal',
    contactChannel: 'WhatsApp', createdAt: now, updatedAt: now,
  };
  const activeStay: Inpatient = {
    ...stay, id: 'demo-nara-inpatient-active', petId: customer.pets[1].id, petName: customer.pets[1].name,
    petType: customer.pets[1].species, petBreed: customer.pets[1].breed, cageNumber: 'Rawat Inap Demo C',
    admissionDate: daysFromNow(0), dischargeDate: undefined, dischargeApproval: undefined, status: 'Observasi',
    dailyNotes: stay.dailyNotes.map((note, i) => ({ ...note, id: `demo-nara-current-note-${i}`, date: daysFromNow(0), createdAt: isoAt(0, i ? 16 : 8) })),
  };
  return { grooming, clinic, stays: [stay, activeStay], operations: [operation, {
    ...operation, id: 'demo-nara-surgery-upcoming', date: daysFromNow(3), status: 'Direncanakan' as const,
    consentSigner: undefined, recoveryNotes: undefined, procedureNotes: undefined,
  }], vaccines: [vaccine], followUps: [reminder] };
}
