import type { AppConfig, Reservation } from '../types';

export function checkBooking(
  date: string, slot: string, kind: 'clinic' | 'grooming', pets: (string | undefined)[],
  config: AppConfig, grooming: Reservation[], clinic: { date: string; timeSlot: string; status: string; pets: { petId?: string }[]; doctorName?: string }[], doctor?: string,
) {
  if (config.weeklyHolidays.includes(new Date(date + 'T12:00:00').getDay()) || config.specialHolidays.some((d) => d.date === date)) throw new Error('Layanan tutup pada tanggal ini.');
  const inSlot = (item: { date: string; timeSlot: string; status: string }) => item.date === date && item.timeSlot === slot && item.status !== 'Cancelled';
  const reservations = grooming.filter(inSlot);
  const appointments = clinic.filter(inSlot);
  const busy = new Set([...reservations.map((r) => r.petId), ...appointments.flatMap((r) => r.pets.map((p) => p.petId))].filter(Boolean));
  for (const id of pets) {
    if (id && busy.has(id)) throw new Error('Hewan sudah terdaftar pada sesi ini.');
    if (id) busy.add(id);
  }
  const limit = kind === 'clinic' ? config.appointmentSettings.maxPetsPerHour : config.sessionQuotas[slot];
  const count = kind === 'clinic' ? appointments.reduce((n,a) => n + a.pets.length, 0) : reservations.length;
  if (limit === undefined || count + pets.length > limit) throw new Error('Kapasitas sesi tidak mencukupi.');
  if (kind === 'clinic' && !config.appointmentSettings.sessionHours.includes(slot)) throw new Error('Sesi praktik tidak tersedia.');
  const days = doctor && config.appointmentSettings.doctorDays?.[doctor];
  if (days && !days.includes(new Date(date + 'T12:00:00').getDay())) throw new Error('Dokter tidak praktik pada hari tersebut.');
  if (doctor && !config.doctors.includes(doctor)) throw new Error('Dokter tidak tersedia.');
}
