import { Stack } from '@mui/material';
import { FormProvider, type FieldValues, type UseFormReturn } from 'react-hook-form';
import type { ReactNode } from 'react';
import { FormActions } from './FormActions';

export interface EntityFormProps<TValues extends FieldValues> {
  methods: UseFormReturn<TValues>;
  onSubmit: (values: TValues) => void;
  onCancel: () => void;
  loading?: boolean;
  children: ReactNode;
}

/** پوسته مشترک فرم‌ها: زمینه فرم، چیدمان فیلدها و دکمه‌های ذخیره/انصراف. */
export function EntityForm<TValues extends FieldValues>({
  methods,
  onSubmit,
  onCancel,
  loading,
  children,
}: EntityFormProps<TValues>) {
  return (
    <FormProvider {...methods}>
      <form onSubmit={methods.handleSubmit(onSubmit)}>
        <Stack gap={2}>
          {children}
          <FormActions onCancel={onCancel} loading={loading} />
        </Stack>
      </form>
    </FormProvider>
  );
}
