import { useMutation, useQueryClient, type QueryKey, type UseMutationResult } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { getErrorMessage } from '../api/client';

export interface FeedbackMutationOptions<TData, TVariables> {
  mutationFn: (variables: TVariables) => Promise<TData>;
  /** پیام موفقیت؛ در صورت نبود، اسنک‌بار موفقیت نمایش داده نمی‌شود. */
  successMessage?: string;
  /** کلیدهای کوئری که پس از موفقیت باید بی‌اعتبار شوند. */
  invalidateKeys?: QueryKey[];
  onDone?: (data: TData, variables: TVariables) => void;
}

/** جهش با اسنک‌بار موفقیت/خطا و بی‌اعتبارسازی کوئری‌های مرتبط. */
export function useFeedbackMutation<TData = unknown, TVariables = void>({
  mutationFn,
  successMessage,
  invalidateKeys,
  onDone,
}: FeedbackMutationOptions<TData, TVariables>): UseMutationResult<TData, unknown, TVariables> {
  const { enqueueSnackbar } = useSnackbar();
  const queryClient = useQueryClient();

  return useMutation<TData, unknown, TVariables>({
    mutationFn,
    onSuccess: (data, variables) => {
      if (successMessage) enqueueSnackbar(successMessage, { variant: 'success' });
      for (const queryKey of invalidateKeys ?? []) queryClient.invalidateQueries({ queryKey });
      onDone?.(data, variables);
    },
    onError: (err) => enqueueSnackbar(getErrorMessage(err), { variant: 'error' }),
  });
}
