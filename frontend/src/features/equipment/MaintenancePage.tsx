import { z } from 'zod';
import type { GridColDef } from '@mui/x-data-grid';
import { CrudFeature } from '../../shared/components/CrudFeature';
import { maintenanceApi } from '../../core/services/domain';
import type { MaintenanceRecord } from '../../core/types';
import { useApp } from '../../core/contexts/AppContext';
import { useAuth } from '../../core/auth/AuthContext';
import { canWrite } from '../../core/auth/roles';
import { TextInput, SelectInput, NumberInput, DateField } from '../../shared/components/form/FormField';
import { EntityForm } from '../../shared/components/form/EntityForm';
import { dateColumn } from '../../shared/components/gridColumns';
import { useEntityForm } from '../../core/hooks/useEntityForm';
import { useSaveMutation } from '../../core/hooks/useSaveMutation';

const schema = z.object({
  equipment: z.any(),
  maintenance_type: z.string().optional(),
  date: z.string().optional(),
  next_due_date: z.string().nullable().optional(),
  notes: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;

const MAINTENANCE_TYPES = [
  { value: 'calibration', label: 'کالیبراسیون' },
  { value: 'maintenance', label: 'نگهداری' },
  { value: 'repair', label: 'تعمیر' },
];

const QUERY_KEY = ['maintenance-records'];

export default function MaintenancePage() {
  const { t } = useApp();
  const { role } = useAuth();
  const writable = canWrite(role, 'equipment');

  const columns: GridColDef<MaintenanceRecord>[] = [
    { field: 'equipment', headerName: 'دستگاه', width: 100, renderCell: (p) => `#${p.value}` },
    { field: 'maintenance_type', headerName: 'نوع', width: 130 },
    { field: 'technician_username', headerName: 'تکنسین', width: 130 },
    dateColumn<MaintenanceRecord>('date', 'تاریخ', { width: 140 }),
    dateColumn<MaintenanceRecord>('next_due_date', 'نوبت بعدی', { width: 140 }),
    { field: 'notes', headerName: 'یادداشت', width: 260 },
  ];

  return (
    <CrudFeature<MaintenanceRecord>
      queryKey={QUERY_KEY}
      title={t('nav.maintenance')}
      fetcher={maintenanceApi.list}
      removeFn={writable ? maintenanceApi.remove : undefined}
      columns={columns}
      createEnabled={writable}
      updateEnabled={writable}
      deleteEnabled={writable}
      renderForm={({ record, onClose }) => <MaintenanceForm record={record} onClose={onClose} />}
    />
  );
}

function MaintenanceForm({ record, onClose }: { record: MaintenanceRecord | null; onClose: () => void }) {
  const methods = useEntityForm<FormValues>(schema, record);
  const mutation = useSaveMutation<MaintenanceRecord, FormValues>({
    record,
    api: maintenanceApi,
    invalidateKeys: [QUERY_KEY],
    onDone: onClose,
  });
  return (
    <EntityForm methods={methods} onSubmit={mutation.mutate} onCancel={onClose} loading={mutation.isPending}>
      <NumberInput<FormValues> name="equipment" label="شناسه دستگاه" />
      <SelectInput<FormValues> name="maintenance_type" label="نوع" options={MAINTENANCE_TYPES} />
      <DateField<FormValues> name="date" label="تاریخ" />
      <DateField<FormValues> name="next_due_date" label="نوبت بعدی" />
      <TextInput<FormValues> name="notes" label="یادداشت" multiline rows={2} />
    </EntityForm>
  );
}