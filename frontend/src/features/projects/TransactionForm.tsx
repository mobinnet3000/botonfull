import { z } from 'zod';
import { Stack } from '@mui/material';
import dayjs from 'dayjs';
import { transactionApi } from '../../core/services/calendar';
import { TextInput, NumberInput, SelectInput, DateTimeField, BoolField } from '../../shared/components/form/FormField';
import { EntityForm } from '../../shared/components/form/EntityForm';
import { useEntityForm } from '../../core/hooks/useEntityForm';
import { useFeedbackMutation } from '../../core/hooks/useFeedbackMutation';
import type { Transaction, TransactionType, TransactionCategory, TransactionMethod } from '../../core/types';
import { TRANSACTION_CATEGORIES } from './AccountingTab';

const schema = z.object({
  type: z.string().min(1),
  description: z.string().min(1, 'توضیحات الزامی است'),
  amount: z.coerce.number().positive('مبلغ باید بزرگتر از صفر باشد'),
  date: z.string().optional(),
  category: z.string().optional(),
  method: z.string().optional(),
  is_settled: z.boolean().optional(),
  notes: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;

const TRANSACTION_TYPES = [
  { value: 'income', label: 'درآمد / واریز' },
  { value: 'expense', label: 'هزینه / برداشت' },
];

const TRANSACTION_METHODS = [
  { value: 'cash', label: 'نقدی' },
  { value: 'bank', label: 'بانکی' },
  { value: 'check', label: 'چک' },
];

interface TransactionFormProps {
  projectId: number;
  record: Transaction | null;
  onClose: () => void;
  onSaved: () => void;
}

export function TransactionForm({ projectId, record, onClose, onSaved }: TransactionFormProps) {
  const methods = useEntityForm<FormValues>(schema, undefined, {
    type: record?.type ?? 'income',
    description: record?.description ?? '',
    amount: record ? Number(record.amount) : undefined,
    date: record?.date ?? dayjs().toISOString(),
    category: record?.category ?? 'other',
    method: record?.method ?? 'bank',
    is_settled: record?.is_settled ?? true,
    notes: record?.notes ?? '',
  });

  const watchType = methods.watch('type');

  const mutation = useFeedbackMutation<Transaction, FormValues>({
    mutationFn: (d) => {
      const payload = {
        project: projectId,
        type: d.type as TransactionType,
        description: d.description,
        amount: d.amount,
        date: d.date ?? dayjs().toISOString(),
        category: (d.category ?? 'other') as TransactionCategory,
        method: (d.method ?? 'bank') as TransactionMethod,
        is_settled: d.is_settled ?? true,
        notes: d.notes ?? '',
      };
      return record ? transactionApi.update(record.id, payload) : transactionApi.create(payload);
    },
    successMessage: record ? 'تراکنش به‌روزرسانی شد' : 'تراکنش ثبت شد',
    onDone: () => {
      onSaved();
      onClose();
    },
  });

  return (
    <EntityForm methods={methods} onSubmit={mutation.mutate} onCancel={onClose} loading={mutation.isPending}>
      <SelectInput<FormValues> name="type" label="نوع" options={TRANSACTION_TYPES} />
      <TextInput<FormValues> name="description" label="شرح" required />
      <NumberInput<FormValues> name="amount" label="مبلغ" />
      <Stack direction="row" gap={2}>
        <SelectInput<FormValues> name="category" label="دسته‌بندی" options={TRANSACTION_CATEGORIES} />
        <SelectInput<FormValues> name="method" label="روش" options={TRANSACTION_METHODS} />
      </Stack>
      <DateTimeField<FormValues> name="date" label="تاریخ" />
      {watchType === 'income' && <BoolField<FormValues> name="is_settled" label="وصول شده (در غیر این صورت مطالبه ثبت می‌شود)" />}
      <TextInput<FormValues> name="notes" label="یادداشت" multiline rows={2} />
    </EntityForm>
  );
}