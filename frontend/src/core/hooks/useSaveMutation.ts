import type { QueryKey } from '@tanstack/react-query';
import { useApp } from '../contexts/AppContext';
import { useFeedbackMutation } from './useFeedbackMutation';

export interface EntityApi<T> {
  create: (payload: Partial<T>) => Promise<T>;
  update: (id: number, payload: Partial<T>) => Promise<T>;
}

export interface SaveMutationOptions<T extends { id: number }, TValues> {
  /** رکورد در حال ویرایش؛ در صورت null عملیات ایجاد انجام می‌شود. */
  record: T | null;
  api: EntityApi<T>;
  invalidateKeys?: QueryKey[];
  /** پیش‌فرض: پیام به‌روزرسانی موفق. */
  successMessage?: string;
  onDone?: (saved: T) => void;
  /** تبدیل مقادیر فرم به بدنه درخواست؛ پیش‌فرض ارسال عین مقادیر فرم. */
  toPayload?: (values: TValues) => Partial<T>;
}

/** ذخیره رکورد (ایجاد یا ویرایش) همراه با اسنک‌بار و بی‌اعتبارسازی کوئری‌ها. */
export function useSaveMutation<T extends { id: number }, TValues>({
  record,
  api,
  invalidateKeys,
  successMessage,
  onDone,
  toPayload,
}: SaveMutationOptions<T, TValues>) {
  const { t } = useApp();
  return useFeedbackMutation<T, TValues>({
    mutationFn: (values) => {
      const payload = toPayload ? toPayload(values) : (values as unknown as Partial<T>);
      return record ? api.update(record.id, payload) : api.create(payload);
    },
    successMessage: successMessage ?? t('messages.updated'),
    invalidateKeys,
    onDone,
  });
}
