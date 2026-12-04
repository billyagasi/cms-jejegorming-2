import Button, { type ButtonProps } from '../components/ui/Button';
import { useRbac } from './useRbac';
import type { StaffAction } from './permissions';

export default function StaffActionButton({ action, disabled, ...props }: ButtonProps & { action: StaffAction }) {
  const { can } = useRbac();
  return <Button {...props} disabled={disabled || !can(action)} />;
}
