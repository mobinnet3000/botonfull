import { z } from 'zod';
import { Stack } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { testExecutionApi } from '../../core/services/domain';
import { testTypeApi } from '../../core/services/catalog';
import { TextInput, NumberInput, SelectInput, DateTimeField, AutocompleteField } from '../../shared/components/form/FormField';
import { EntityForm } from '../../shared/components/form/EntityForm';
import { useEntityForm } from '../../core/hooks/useEntityForm';
import { useSaveMutation } from '../../core/hooks/useSaveMutation';
import type { TestExecution } from '../../core/types';

const schema = z.object({
  sample: z.any(),
  test_type: z.any(),
  machine: z.any(),
  start_time: z.string().optional(),
  finish_time: z.string().nullable().optional(),
  temperature: z.coerce.number().optional(),
  humidity: z.coerce.number().optional(),
  result: z.coerce.number().optional(),
  status: z.string().optional(),
  notes: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;

const STATUSES = [
  { value: 'planned', label: 'برنامه‌ریزی شده' },
  { value: 'in_progress', label: 'در حال اجرا' },
  { value: 'completed', label: 'تکمیل شده' },
];

const QUERY_KEY = ['test-executions'];

export function TestExecutionForm({ record, onClose }: { record: TestExecution | null; onClose: () => void }) {
  const { data: testTypes } = useQuery({ queryKey: ['test-types'], queryFn: () => testTypeApi.list({ page_size: 200 }) });

  const methods = useEntityForm<FormValues>(schema, undefined, {
    sample: record?.sample ?? '',
    test_type: record?.test_type ?? '',
    machine: record?.machine ?? '',
    start_time: record?.start_time ?? '',
    finish_time: record?.finish_time ?? null,
    temperature: record?.temperature ?? undefined,
    humidity: record?.humidity ?? undefined,
    result: record?.result ?? undefined,
    status: record?.status ?? 'planned',
    notes: record?.notes ?? '',
  });

  const mutation = useSaveMutation<TestExecution, FormValues>({
    record,
    api: testExecutionApi,
    invalidateKeys: [QUERY_KEY],
    successMessage: record ? 'آزمون به‌روزرسانی شد' : 'آزمون ثبت شد',
    onDone: onClose,
  });

  return (
    <EntityForm methods={methods} onSubmit={mutation.mutate} onCancel={onClose} loading={mutation.isPending}>
      <NumberInput<FormValues> name="sample" label="شناسه نمونه" />
      <AutocompleteField<FormValues>
        name="test_type"
        label="نوع آزمون"
        options={(testTypes?.results ?? []).map((tt) => ({ value: tt.id, label: tt.name }))}
      />
      <NumberInput<FormValues> name="machine" label="شناسه دستگاه" />
      <DateTimeField<FormValues> name="start_time" label="زمان شروع" />
      <Stack direction="row" gap={2}>
        <NumberInput<FormValues> name="temperature" label="دما" />
        <NumberInput<FormValues> name="humidity" label="رطوبت" />
        <NumberInput<FormValues> name="result" label="نتیجه" />
      </Stack>
      <SelectInput<FormValues> name="status" label="وضعیت" options={STATUSES} />
      <TextInput<FormValues> name="notes" label="یادداشت" multiline rows={2} />
    </EntityForm>
  );
}