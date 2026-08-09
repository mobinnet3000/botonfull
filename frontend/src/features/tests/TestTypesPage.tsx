import { z } from 'zod';
import { Stack } from '@mui/material';
import type { GridColDef } from '@mui/x-data-grid';
import { CrudFeature } from '../../shared/components/CrudFeature';
import { testTypeApi } from '../../core/services/catalog';
import type { TestType } from '../../core/types';
import { useApp } from '../../core/contexts/AppContext';
import { useAuth } from '../../core/auth/AuthContext';
import { canWrite } from '../../core/auth/roles';
import { TextInput, SelectInput, BoolField } from '../../shared/components/form/FormField';
import { EntityForm } from '../../shared/components/form/EntityForm';
import { boolColumn } from '../../shared/components/gridColumns';
import { useEntityForm } from '../../core/hooks/useEntityForm';
import { useSaveMutation } from '../../core/hooks/useSaveMutation';

const schema = z.object({
  code: z.string().min(1, 'کد الزامی است'),
  name: z.string().min(1, 'نام الزامی است'),
  category: z.string().optional(),
  unit: z.string().optional(),
  method_reference: z.string().optional(),
  is_active: z.boolean().optional(),
});
type FormValues = z.infer<typeof schema>;

const CATEGORIES = [
  { value: 'concrete', label: 'بتن' },
  { value: 'cement', label: 'سیمان' },
  { value: 'aggregate', label: 'مصالح سنگی' },
  { value: 'water', label: 'آب' },
  { value: 'soil', label: 'خاک' },
  { value: 'steel', label: 'فولاد' },
  { value: 'asphalt', label: 'آسفالت' },
  { value: 'general', label: 'عمومی' },
];

const QUERY_KEY = ['test-types'];

export default function TestTypesPage() {
  const { t } = useApp();
  const { role } = useAuth();
  const writable = canWrite(role, 'catalog');

  const columns: GridColDef<TestType>[] = [
    { field: 'code', headerName: 'کد', width: 140 },
    { field: 'name', headerName: 'نام', width: 220 },
    { field: 'category_display', headerName: 'دسته', width: 130 },
    { field: 'unit', headerName: 'واحد', width: 90 },
    { field: 'method_reference', headerName: 'مرجع روش', width: 200 },
    boolColumn<TestType>('is_active', 'فعال', { width: 80 }),
  ];

  return (
    <CrudFeature<TestType>
      queryKey={QUERY_KEY}
      title={t('nav.test.types')}
      fetcher={testTypeApi.list}
      removeFn={writable ? testTypeApi.remove : undefined}
      columns={columns}
      createEnabled={writable}
      updateEnabled={writable}
      deleteEnabled={writable}
      renderForm={({ record, onClose }) => <TestTypeForm record={record} onClose={onClose} />}
    />
  );
}

function TestTypeForm({ record, onClose }: { record: TestType | null; onClose: () => void }) {
  const methods = useEntityForm<FormValues>(schema, record);
  const mutation = useSaveMutation<TestType, FormValues>({
    record,
    api: testTypeApi,
    invalidateKeys: [QUERY_KEY],
    onDone: onClose,
  });
  return (
    <EntityForm methods={methods} onSubmit={mutation.mutate} onCancel={onClose} loading={mutation.isPending}>
      <TextInput<FormValues> name="code" label="کد" required />
      <TextInput<FormValues> name="name" label="نام" required />
      <Stack direction="row" gap={2}>
        <SelectInput<FormValues> name="category" label="دسته" options={CATEGORIES} />
        <TextInput<FormValues> name="unit" label="واحد" />
      </Stack>
      <TextInput<FormValues> name="method_reference" label="مرجع روش آزمون" />
      <BoolField<FormValues> name="is_active" label="فعال" />
    </EntityForm>
  );
}
