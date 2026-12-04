import type { GroomingStep, Surgery } from '../types';

export function groomingStagesComplete(steps: GroomingStep[]) {
  return steps.length >= 5 && new Set(steps.map(step => step.id)).size >= 5 &&
    steps.every(step => step.status === 'completed');
}

export function surgeryTransitionError(surgery: Surgery) {
  if (!['Berlangsung', 'Masa Pemulihan', 'Selesai'].includes(surgery.status)) return '';
  if (!surgery.consentSigner?.trim() || !surgery.preOpAssessment?.trim() ||
      !surgery.anesthesiaNotes?.trim() || surgery.estimate == null ||
      !Number.isFinite(surgery.estimate) || surgery.estimate < 0) {
    return 'Lengkapi persetujuan pemilik, estimasi, pemeriksaan praoperasi dan anestesi.';
  }
  if (['Masa Pemulihan', 'Selesai'].includes(surgery.status) &&
      (!surgery.procedureNotes?.trim() || !surgery.recoveryNotes?.trim())) {
    return 'Isi catatan tindakan dan pemulihan sebelum menyelesaikan operasi.';
  }
  return '';
}
