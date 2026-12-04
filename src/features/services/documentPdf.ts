import { localOperations } from '../../data-layer';
import { pushToast } from '../../components/ui/toastStore';
import type { IssuedDocument } from '../../data-layer/documents';

export async function downloadPdf(document: IssuedDocument) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF();
  const margin = 17;
  const width = pdf.internal.pageSize.getWidth() - margin * 2;
  const height = pdf.internal.pageSize.getHeight();
  let y = margin;
  function line(value: string, size = 11, bold = false) {
    pdf.setFontSize(size).setFont('helvetica', bold ? 'bold' : 'normal');
    for (const text of pdf.splitTextToSize(value, width)) {
      if (y > height - margin) { pdf.addPage(); y = margin; }
      pdf.text(text, margin, y);
      y += size / 2;
    }
  }
  line('Jeje Pet Care', 18, true);
  line(document.title, 15, true);
  line(`${document.number} / v${document.version}`);
  line(`${document.date.slice(0, 10)} | ${document.status}`);
  if (document.reason) line(`Penerbitan: ${document.reason}`);
  y += 5;
  for (const [label, value] of document.rows) {
    line(label, 10, true);
    line(value || '-');
    y += 2;
  }
  for (const photo of document.photos ?? []) {
    let source: string | Uint8Array = photo;
    if (photo === '/demo/images.jpg') {
      const response = await fetch(photo);
      if (!response.ok) throw new Error('Foto contoh gagal dimuat.');
      source = new Uint8Array(await response.arrayBuffer());
    }
    const props = pdf.getImageProperties(source);
    const scale = Math.min(width / props.width, 90 / props.height);
    const imageHeight = props.height * scale;
    if (y + imageHeight > height - margin) { pdf.addPage(); y = margin; }
    pdf.addImage(source, margin, y, props.width * scale, imageHeight);
    y += imageHeight + 5;
  }
  pdf.save(`${document.number}-v${document.version}.pdf`);
}

export function exportServicePdf(id: string) {
  return localOperations().issueDocument(id, '', true).then(downloadPdf).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : 'Dokumen gagal diterbitkan.';
    pushToast({ tone: 'error', title: 'PDF layanan gagal diterbitkan', message: message.includes('versi baru') ? 'Buka Riwayat & Dokumen untuk mencatat alasan dan menerbitkan revisi.' : message });
  });
}
