import { useForm, FormProvider } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Stack } from '@mui/material';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { testExecutionApi } from '../../core/services/domain';
import { testTypeApi } from '../../core/services/catalog';
import { TextInput, NumberInput, SelectInput, DateTimeField, AutocompleteField } from '../../shared/components/form/FormField';
import { FormActions } from '../../shared/components/form/FormActions';
import type { TestExecution } from '../../core/types';
import { getErrorMessage } from '../../core/api/client';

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

export function TestExecutionForm({ record, onClose }: { record: TestExecution | null; onClose: () => void }) {
  const { enqueueSnackbar } = useSnackbar();
  const qc = useQueryClient();
  const { data: testTypes } = useQuery({ queryKey: ['test-types'], queryFn: () => testTypeApi.list({ page_size: 200 }) });

  const methods = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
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
    },
  });

  const mutation = useMutation({
    mutationFn: (d: FormValues) =>
      record ? testExecutionApi.update(record.id, d as Partial<TestExecution>) : testExecutionApi.create(d as Partial<TestExecution>),
    onSuccess: () => {
      enqueueSnackbar(record ? 'آزمون به‌روزرسانی شد' : 'آزمون ثبت شد', { variant: 'success' });
      qc.invalidateQueries({ queryKey: ['test-executions'] });
      onClose();
    },
    onError: (err) => enqueueSnackbar(getErrorMessage(err), { variant: 'error' }),
  });

  return (
    <FormProvider {...methods}>
      <form onSubmit={methods.handleSubmit((d) => mutation.mutate(d))}>
        <Stack gap={2}>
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
          <SelectInput<FormValues>
            name="status"
            label="وضعیت"
            options={[
              { value: 'planned', label: 'برنامه‌ریزی شده' },
              { value: 'in_progress', label: 'در حال اجرا' },
              { value: 'completed', label: 'تکمیل شده' },
            ]}
          />
          <TextInput<FormValues> name="notes" label="یادداشت" multiline rows={2} />
          <FormActions onCancel={onClose} loading={mutation.isPending} />
        </Stack>
      </form>
    </FormProvider>
  );
}