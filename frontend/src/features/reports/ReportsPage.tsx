import { z } from 'zod';
import type { GridColDef } from '@mui/x-data-grid';
import { useNavigate } from 'react-router-dom';
import { CrudFeature } from '../../shared/components/CrudFeature';
import { reportApi } from '../../core/services/reports';
import type { Report } from '../../core/types';
import { useApp } from '../../core/contexts/AppContext';
import { useAuth } from '../../core/auth/AuthContext';
import { canWrite } from '../../core/auth/roles';
import { TextInput, NumberInput } from '../../shared/components/form/FormField';
import { EntityForm } from '../../shared/components/form/EntityForm';
import { dateColumn, statusColumn } from '../../shared/components/gridColumns';
import { useEntityForm } from '../../core/hooks/useEntityForm';
import { useFeedbackMutation } from '../../core/hooks/useFeedbackMutation';

const schema = z.object({
  project: z.any(),
  sample: z.any().optional(),
  title: z.string().min(1, 'عنوان الزامی است'),
  description: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;

const QUERY_KEY = ['reports'];

export default function ReportsPage() {
  const { t } = useApp();
  const { role } = useAuth();
  const navigate = useNavigate();
  const writable = canWrite(role, 'reports');

  const columns: GridColDef<Report>[] = [
    { field: 'report_number', headerName: 'شماره', width: 140 },
    { field: 'title', headerName: 'عنوان', width: 240 },
    { field: 'project_name', headerName: 'پروژه', width: 200 },
    statusColumn<Report>('status', 'وضعیت'),
    { field: 'version', headerName: 'نسخه', width: 80 },
    { field: 'created_by_username', headerName: 'ایجادکننده', width: 130 },
    dateColumn<Report>('updated_at', 'بروزرسانی', { width: 170, withTime: true }),
  ];

  return (
    <CrudFeature<Report>
      queryKey={QUERY_KEY}
      title={t('nav.reports')}
      fetcher={reportApi.list}
      removeFn={writable ? reportApi.remove : undefined}
      columns={columns}
      createEnabled={writable}
      updateEnabled={false}
      deleteEnabled={writable}
      onRowClick={(row) => navigate(`/reports/${row.id}`)}
      renderForm={({ record, onClose }) => <ReportForm record={record} onClose={onClose} />}
    />
  );
}

function ReportForm({ record, onClose }: { record: Report | null; onClose: () => void }) {
  const { t } = useApp();
  const methods = useEntityForm<FormValues>(schema, record);
  const mutation = useFeedbackMutation<Report, FormValues>({
    mutationFn: (d) => reportApi.create(d as Partial<Report>),
    successMessage: t('messages.created'),
    invalidateKeys: [QUERY_KEY],
    onDone: onClose,
  });
  return (
    <EntityForm methods={methods} onSubmit={mutation.mutate} onCancel={onClose} loading={mutation.isPending}>
      <NumberInput<FormValues> name="project" label="شناسه پروژه" />
      <NumberInput<FormValues> name="sample" label="شناسه نمونه (اختیاری)" />
      <TextInput<FormValues> name="title" label="عنوان" required />
      <TextInput<FormValues> name="description" label="توضیحات" multiline rows={3} />
    </EntityForm>
  );
}
