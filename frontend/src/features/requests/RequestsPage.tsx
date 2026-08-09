import { z } from 'zod';
import type { GridColDef } from '@mui/x-data-grid';
import { CrudFeature } from '../../shared/components/CrudFeature';
import { requestApi } from '../../core/services/domain';
import type { LabRequest } from '../../core/types';
import { useApp } from '../../core/contexts/AppContext';
import { useAuth } from '../../core/auth/AuthContext';
import { canWrite } from '../../core/auth/roles';
import { TextInput, NumberInput, SelectInput, MultiSelectInput, DateTimeField } from '../../shared/components/form/FormField';
import { EntityForm } from '../../shared/components/form/EntityForm';
import { dateColumn, statusColumn } from '../../shared/components/gridColumns';
import { useEntityForm } from '../../core/hooks/useEntityForm';
import { useSaveMutation } from '../../core/hooks/useSaveMutation';
import { useQuery } from '@tanstack/react-query';
import { testTypeApi } from '../../core/services/catalog';

const schema = z.object({
  project: z.any(),
  priority: z.string().optional(),
  requested_tests: z.array(z.any()).optional(),
  due_date: z.string().nullable().optional(),
  comments: z.string().optional(),
  status: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;

const PRIORITIES = [
  { value: 'low', label: 'کم' },
  { value: 'medium', label: 'متوسط' },
  { value: 'high', label: 'زیاد' },
  { value: 'urgent', label: 'فوری' },
];

const STATUSES = [
  { value: 'draft', label: 'پیش‌نویس' },
  { value: 'submitted', label: 'ارسال شده' },
  { value: 'approved', label: 'تأیید شده' },
  { value: 'rejected', label: 'رد شده' },
  { value: 'in_progress', label: 'در حال انجام' },
  { value: 'completed', label: 'تکمیل شده' },
  { value: 'cancelled', label: 'لغو شده' },
];

const QUERY_KEY = ['lab-requests'];

export default function RequestsPage() {
  const { t } = useApp();
  const { role } = useAuth();
  const writable = canWrite(role, 'requests');

  const columns: GridColDef<LabRequest>[] = [
    { field: 'request_number', headerName: 'شماره', width: 140 },
    { field: 'project_name', headerName: 'پروژه', width: 200 },
    statusColumn<LabRequest>('priority', 'اولویت', { width: 100 }),
    statusColumn<LabRequest>('status', 'وضعیت', { width: 140 }),
    { field: 'requested_by_username', headerName: 'درخواست‌دهنده', width: 130 },
    dateColumn<LabRequest>('due_date', 'مهلت', { width: 160, withTime: true }),
  ];

  return (
    <CrudFeature<LabRequest>
      queryKey={QUERY_KEY}
      title={t('nav.requests')}
      fetcher={requestApi.list}
      removeFn={writable ? requestApi.remove : undefined}
      columns={columns}
      createEnabled={writable}
      updateEnabled={writable}
      deleteEnabled={writable}
      renderForm={({ record, onClose }) => <RequestForm record={record} onClose={onClose} />}
    />
  );
}

function RequestForm({ record, onClose }: { record: LabRequest | null; onClose: () => void }) {
  const { data: testTypes } = useQuery({ queryKey: ['test-types'], queryFn: () => testTypeApi.list({ page_size: 100 }) });
  const methods = useEntityForm<FormValues>(schema, record, { requested_tests: record?.requested_tests ?? [] });
  const mutation = useSaveMutation<LabRequest, FormValues>({
    record,
    api: requestApi,
    invalidateKeys: [QUERY_KEY],
    onDone: onClose,
  });
  return (
    <EntityForm methods={methods} onSubmit={mutation.mutate} onCancel={onClose} loading={mutation.isPending}>
      <NumberInput<FormValues> name="project" label="شناسه پروژه" />
      <SelectInput<FormValues> name="priority" label="اولویت" options={PRIORITIES} />
      <MultiSelectInput<FormValues>
        name="requested_tests"
        label="آزمون‌های درخواستی"
        options={(testTypes?.results ?? []).map((tt) => ({ value: tt.id, label: tt.name }))}
      />
      <DateTimeField<FormValues> name="due_date" label="مهلت" />
      <SelectInput<FormValues> name="status" label="وضعیت" options={STATUSES} />
      <TextInput<FormValues> name="comments" label="توضیحات" multiline rows={2} />
    </EntityForm>
  );
}