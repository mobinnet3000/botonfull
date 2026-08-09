import { z } from 'zod';
import type { GridColDef } from '@mui/x-data-grid';
import { CrudFeature } from '../../shared/components/CrudFeature';
import { sampleTypeApi } from '../../core/services/catalog';
import type { SampleType } from '../../core/types';
import { useApp } from '../../core/contexts/AppContext';
import { useAuth } from '../../core/auth/AuthContext';
import { canWrite } from '../../core/auth/roles';
import { TextInput, BoolField } from '../../shared/components/form/FormField';
import { EntityForm } from '../../shared/components/form/EntityForm';
import { boolColumn } from '../../shared/components/gridColumns';
import { useEntityForm } from '../../core/hooks/useEntityForm';
import { useSaveMutation } from '../../core/hooks/useSaveMutation';

const schema = z.object({
  code: z.string().min(1, 'کد الزامی است'),
  name: z.string().min(1, 'نام الزامی است'),
  description: z.string().optional(),
  is_active: z.boolean().optional(),
});
type FormValues = z.infer<typeof schema>;

const QUERY_KEY = ['sample-types'];

export default function SampleTypesPage() {
  const { t } = useApp();
  const { role } = useAuth();
  const writable = canWrite(role, 'catalog');

  const columns: GridColDef<SampleType>[] = [
    { field: 'code', headerName: 'کد', width: 120 },
    { field: 'name', headerName: 'نام', width: 220 },
    { field: 'description', headerName: 'توضیحات', width: 320 },
    boolColumn<SampleType>('is_active', 'فعال'),
  ];

  return (
    <CrudFeature<SampleType>
      queryKey={QUERY_KEY}
      title={t('nav.sample.types')}
      fetcher={sampleTypeApi.list}
      removeFn={writable ? sampleTypeApi.remove : undefined}
      columns={columns}
      createEnabled={writable}
      updateEnabled={writable}
      deleteEnabled={writable}
      renderForm={({ record, onClose }) => <SampleTypeForm record={record} onClose={onClose} />}
    />
  );
}

function SampleTypeForm({ record, onClose }: { record: SampleType | null; onClose: () => void }) {
  const methods = useEntityForm<FormValues>(schema, record);
  const mutation = useSaveMutation<SampleType, FormValues>({
    record,
    api: sampleTypeApi,
    invalidateKeys: [QUERY_KEY],
    onDone: onClose,
  });
  return (
    <EntityForm methods={methods} onSubmit={mutation.mutate} onCancel={onClose} loading={mutation.isPending}>
      <TextInput<FormValues> name="code" label="کد" required />
      <TextInput<FormValues> name="name" label="نام" required />
      <TextInput<FormValues> name="description" label="توضیحات" multiline rows={2} />
      <BoolField<FormValues> name="is_active" label="فعال" />
    </EntityForm>
  );
}
