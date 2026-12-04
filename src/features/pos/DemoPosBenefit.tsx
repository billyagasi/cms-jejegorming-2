import { useQuery } from '@tanstack/react-query';
import { localOperations } from '../../data-layer';
import Button from '../../components/ui/Button';
import { useServiceMutation } from '../services/useServiceMutation';

export default function DemoPosBenefit({ invoiceId, canFinalize }: { invoiceId: string; canFinalize: boolean }) {
  const query = useQuery({ queryKey: ['demo-pos-benefit', invoiceId], queryFn: () => localOperations().demoPosBenefit(invoiceId) });
  const mutation = useServiceMutation();
  const benefit = query.data;
  if (!benefit) return null;
  return <section className="mx-auto mb-3 max-w-xs space-y-2 rounded-lg border border-brand-200 p-3">
    <h4 className="font-semibold">Benefit Silver · Simulasi</h4>
    <p className="text-sm">2 poin per Rp25.000 dari pembayaran lunas.</p>
    <p role="status" className="text-sm">{benefit.recorded ? 'Poin sudah tercatat untuk invoice ini.' :
      benefit.points ? `${benefit.points} poin tersedia.` : 'Belum ada poin yang dapat dicatat.'}</p>
    {!benefit.recorded && benefit.points > 0 && canFinalize && <Button size="sm" disabled={mutation.isPending} onClick={() =>
      mutation.mutate(async () => { await localOperations().demoPosBenefit(invoiceId, true); })}>Catat poin demo</Button>}
    {mutation.error && <p role="alert">{mutation.error.message}</p>}
  </section>;
}
