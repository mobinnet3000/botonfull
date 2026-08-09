import { z } from 'zod';
import { Stack } from '@mui/material';
import type { GridColDef } from '@mui/x-data-grid';
import { CrudFeature } from '../../shared/components/CrudFeature';
import { curingTankApi, curingRecordApi } from '../../core/services/domain';
import type { CuringTank, CuringRecord } from '../../core/types';
import { useApp } from '../../core/contexts/AppContext';
import { useAuth } from '../../core/auth/AuthContext';
import { canWrite } from '../../core/auth/roles';
import { TextInput, NumberInput, DateTimeField } from '../../shared/components/form/FormField';
import { EntityForm } from '../../shared/components/form/EntityForm';
import { boolColumn, dateColumn } from '../../shared/components/gridColumns';
import { useEntityForm } from '../../core/hooks/useEntityForm';
import { useSaveMutation } from '../../core/hooks/useSaveMutation';

const tankSchema = z.object({
  code: z.string().min(1, 'کد الزامی است'),
  name: z.string().min(1, 'نام الزامی است'),
  capacity: z.coerce.number().optional(),
  water_temperature: z.coerce.number().optional(),
  location: z.string().optional(),
  notes: z.string().optional(),
  is_active: z.boolean().optional(),
});
type TankValues = z.infer<typeof tankSchema>;

const recordSchema = z.object({
  tank: z.any(),
  sample: z.any(),
  entry_date: z.string().optional(),
  exit_date: z.string().nullable().optional(),
  notes: z.string().optional(),
});
type RecordValues = z.infer<typeof recordSchema>;

const TANKS_KEY = ['curing-tanks'];
const RECORDS_KEY = ['curing-records'];

export default function CuringPage() {
  const { t } = useApp();
  const { role } = useAuth();
  const writable = canWrite(role, 'curing');

  const tankColumns: GridColDef<CuringTank>[] = [
    { field: 'code', headerName: 'کد', width: 110 },
    { field: 'name', headerName: 'نام مخزن', width: 200 },
    { field: 'capacity', headerName: 'ظرفیت', width: 100 },
    { field: 'water_temperature', headerName: 'دمای آب', width: 110, renderCell: (p) => (p.value === null ? '—' : `${p.value}°C`) },
    { field: 'current_sample_count', headerName: 'نمونه فعلی', width: 120 },
    boolColumn<CuringTank>('is_active', 'فعال', { width: 80 }),
  ];

  const recordColumns: GridColDef<CuringRecord>[] = [
    { field: 'sample_code', headerName: 'نمونه', width: 140 },
    { field: 'tank_name', headerName: 'مخزن', width: 180 },
    dateColumn<CuringRecord>('entry_date', 'ورود', { width: 170, withTime: true }),
    dateColumn<CuringRecord>('exit_date', 'خروج', { width: 170, withTime: true }),
    { field: 'notes', headerName: 'یادداشت', width: 220 },
  ];

  return (
    <Stack gap={4}>
      <CrudFeature<CuringTank>
        queryKey={TANKS_KEY}
        title={t('nav.curing')}
        fetcher={curingTankApi.list}
        removeFn={writable ? curingTankApi.remove : undefined}
        columns={tankColumns}
        createEnabled={writable}
        updateEnabled={writable}
        deleteEnabled={writable}
        renderForm={({ record, onClose }) => <TankForm record={record} onClose={onClose} />}
      />
      <CrudFeature<CuringRecord>
        queryKey={RECORDS_KEY}
        title="رکوردهای عمل‌آوری"
        fetcher={curingRecordApi.list}
        removeFn={writable ? curingRecordApi.remove : undefined}
        columns={recordColumns}
        createEnabled={writable}
        updateEnabled={writable}
        deleteEnabled={writable}
        renderForm={({ record, onClose }) => <RecordForm record={record} onClose={onClose} />}
      />
    </Stack>
  );
}

function TankForm({ record, onClose }: { record: CuringTank | null; onClose: () => void }) {
  const methods = useEntityForm<TankValues>(tankSchema, record);
  const mutation = useSaveMutation<CuringTank, TankValues>({
    record,
    api: curingTankApi,
    invalidateKeys: [TANKS_KEY],
    onDone: onClose,
  });
  return (
    <EntityForm methods={methods} onSubmit={mutation.mutate} onCancel={onClose} loading={mutation.isPending}>
      <TextInput<TankValues> name="code" label="کد" required />
      <TextInput<TankValues> name="name" label="نام مخزن" required />
      <Stack direction="row" gap={2}>
        <NumberInput<TankValues> name="capacity" label="ظرفیت" />
        <NumberInput<TankValues> name="water_temperature" label="دمای آب" />
      </Stack>
      <TextInput<TankValues> name="location" label="موقعیت" />
      <TextInput<TankValues> name="notes" label="یادداشت" multiline rows={2} />
    </EntityForm>
  );
}

function RecordForm({ record, onClose }: { record: CuringRecord | null; onClose: () => void }) {
  const methods = useEntityForm<RecordValues>(recordSchema, record);
  const mutation = useSaveMutation<CuringRecord, RecordValues>({
    record,
    api: curingRecordApi,
    invalidateKeys: [RECORDS_KEY],
    onDone: onClose,
  });
  return (
    <EntityForm methods={methods} onSubmit={mutation.mutate} onCancel={onClose} loading={mutation.isPending}>
      <NumberInput<RecordValues> name="tank" label="شناسه مخزن" />
      <NumberInput<RecordValues> name="sample" label="شناسه نمونه" />
      <DateTimeField<RecordValues> name="entry_date" label="تاریخ ورود" />
      <DateTimeField<RecordValues> name="exit_date" label="تاریخ خروج" />
      <TextInput<RecordValues> name="notes" label="یادداشت" multiline rows={2} />
    </EntityForm>
  );
}
