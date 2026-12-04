import { useMutation, useQueryClient } from '@tanstack/react-query';

export function useServiceMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (save: () => Promise<void>) => save(),
    onSuccess: () => queryClient.invalidateQueries(),
  });
}
