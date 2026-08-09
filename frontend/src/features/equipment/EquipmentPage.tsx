import { z } from 'zod';
import { Stack, Chip } from '@mui/material';
import type { GridColDef } from '@mui/x-data-grid';
import { CrudFeature } from '../../shared/components/CrudFeature';
import { equipmentApi } from '../../core/services/domain';
import type { Equipment } from '../../core/types';
import { useApp } from '../../core/contexts/AppContext';
import { useAuth } from '../../core/auth/AuthContext';
import { canWrite } from '../../core/auth/roles';
import { TextInput, SelectInput, DateField } from '../../shared/components/form/FormField';
import { EntityForm } from '../../shared/components/form/EntityForm';
import { dateColumn, statusColumn } from '../../shared/components/gridColumns';
import { useEntityForm } from '../../core/hooks/useEntityForm';
import { useSaveMutation } from '../../core/hooks/useSaveMutation';

const schema = z.object({
  code: z.string().min(1, 'کد الزامی است'),
  name: z.string().min(1, 'نام الزامی است'),
  manufacturer: z.string().optional(),
  model: z.string().optional(),
  serial_number: z.string().optional(),
  calibration_date: z.string().nullable().optional(),
  next_calibration_date: z.string().nullable().optional(),
  status: z.string().optional(),
  notes: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;

const STATUSES = [
  { value: 'active', label: 'فعال' },
  { value: 'maintenance', label: 'در تعمیر' },
  { value: 'out_of_service', label: 'از کار افتاده' },
  { value: 'retired', label: 'بازنشسته' },
];

const QUERY_KEY = ['equipment'];

export default function EquipmentPage() {
  const { t } = useApp();
  const { role } = useAuth();
  const writable = canWrite(role, 'equipment');

  const columns: GridColDef<Equipment>[] = [
    { field: 'code', headerName: 'کد', width: 110 },
    { field: 'name', headerName: 'نام دستگاه', width: 220 },
    { field: 'manufacturer', headerName: 'سازنده', width: 150 },
    { field: 'model', headerName: 'مدل', width: 130 },
    statusColumn<Equipment>('status', 'وضعیت'),
    {
      field: 'is_calibration_expired',
      headerName: 'کالیبراسیون',
      width: 120,
      renderCell: (p) =>
        p.value ? <Chip size="small" color="error" label="منقضی" /> : <Chip size="small" color="success" label="معتبر" />,
    },
    dateColumn<Equipment>('next_calibration_date', 'کالیبراسیون بعدی'),
  ];

  return (
    <CrudFeature<Equipment>
      queryKey={QUERY_KEY}
      title={t('nav.equipment')}
      fetcher={equipmentApi.list}
      removeFn={writable ? equipmentApi.remove : undefined}
      columns={columns}
      createEnabled={writable}
      updateEnabled={writable}
      deleteEnabled={writable}
      renderForm={({ record, onClose }) => <EquipmentForm record={record} onClose={onClose} />}
    />
  );
}

function EquipmentForm({ record, onClose }: { record: Equipment | null; onClose: () => void }) {
  const methods = useEntityForm<FormValues>(schema, record);
  const mutation = useSaveMutation<Equipment, FormValues>({
    record,
    api: equipmentApi,
    invalidateKeys: [QUERY_KEY],
    onDone: onClose,
  });
  return (
    <EntityForm methods={methods} onSubmit={mutation.mutate} onCancel={onClose} loading={mutation.isPending}>
      <Stack direction="row" gap={2}>
        <TextInput<FormValues> name="code" label="کد" required />
        <TextInput<FormValues> name="name" label="نام دستگاه" required />
      </Stack>
      <Stack direction="row" gap={2}>
        <TextInput<FormValues> name="manufacturer" label="سازنده" />
        <TextInput<FormValues> name="model" label="مدل" />
      </Stack>
      <Stack direction="row" gap={2}>
        <TextInput<FormValues> name="serial_number" label="شماره سریال" />
        <SelectInput<FormValues> name="status" label="وضعیت" options={STATUSES} />
      </Stack>
      <Stack direction="row" gap={2}>
        <DateField<FormValues> name="calibration_date" label="تاریخ کالیبراسیون" />
        <DateField<FormValues> name="next_calibration_date" label="کالیبراسیون بعدی" />
      </Stack>
      <TextInput<FormValues> name="notes" label="یادداشت" multiline rows={2} />
    </EntityForm>
  );
}
