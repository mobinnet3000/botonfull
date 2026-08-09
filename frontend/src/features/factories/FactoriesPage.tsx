import { z } from 'zod';
import type { GridColDef } from '@mui/x-data-grid';
import { CrudFeature } from '../../shared/components/CrudFeature';
import { factoryApi } from '../../core/services/catalog';
import type { Factory } from '../../core/types';
import { useApp } from '../../core/contexts/AppContext';
import { useAuth } from '../../core/auth/AuthContext';
import { canWrite } from '../../core/auth/roles';
import { TextInput } from '../../shared/components/form/FormField';
import { EntityForm } from '../../shared/components/form/EntityForm';
import { useEntityForm } from '../../core/hooks/useEntityForm';
import { useSaveMutation } from '../../core/hooks/useSaveMutation';

const schema = z.object({
  name: z.string().min(1, 'نام کارخانه الزامی است'),
  phone_number: z.string().optional(),
  address: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;

const QUERY_KEY = ['factories'];

export default function FactoriesPage() {
  const { t } = useApp();
  const { role } = useAuth();
  const writable = canWrite(role, 'factories');

  const columns: GridColDef<Factory>[] = [
    { field: 'name', headerName: 'نام کارخانه', width: 240 },
    { field: 'manager_username', headerName: 'مدیر', width: 140 },
    { field: 'phone_number', headerName: 'تلفن', width: 140 },
    { field: 'address', headerName: 'آدرس', width: 260 },
  ];

  return (
    <CrudFeature<Factory>
      queryKey={QUERY_KEY}
      title={t('nav.factories')}
      fetcher={factoryApi.list}
      removeFn={writable ? factoryApi.remove : undefined}
      columns={columns}
      createEnabled={writable}
      updateEnabled={writable}
      deleteEnabled={writable}
      renderForm={({ record, onClose }) => <FactoryForm record={record} onClose={onClose} />}
    />
  );
}

function FactoryForm({ record, onClose }: { record: Factory | null; onClose: () => void }) {
  const methods = useEntityForm<FormValues>(schema, record);
  const mutation = useSaveMutation<Factory, FormValues>({
    record,
    api: factoryApi,
    invalidateKeys: [QUERY_KEY],
    onDone: onClose,
  });
  return (
    <EntityForm methods={methods} onSubmit={mutation.mutate} onCancel={onClose} loading={mutation.isPending}>
      <TextInput<FormValues> name="name" label="نام کارخانه" required />
      <TextInput<FormValues> name="phone_number" label="تلفن" />
      <TextInput<FormValues> name="address" label="آدرس" multiline rows={2} />
    </EntityForm>
  );
}
