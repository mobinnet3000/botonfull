import { z } from 'zod';
import { Stack } from '@mui/material';
import type { GridColDef } from '@mui/x-data-grid';
import { useQueryClient } from '@tanstack/react-query';
import { CrudFeature } from '../../shared/components/CrudFeature';
import { userApi } from '../../core/services/platform';
import type { AdminUser } from '../../core/types';
import { useApp } from '../../core/contexts/AppContext';
import { TextInput, SelectInput } from '../../shared/components/form/FormField';
import { EntityForm } from '../../shared/components/form/EntityForm';
import { boolColumn, dateColumn } from '../../shared/components/gridColumns';
import { useEntityForm } from '../../core/hooks/useEntityForm';
import { useFeedbackMutation } from '../../core/hooks/useFeedbackMutation';
import { ROLE_LABELS } from '../../core/auth/roles';

const schema = z.object({
  username: z.string().min(3, 'نام کاربری حداقل ۳ کاراکتر'),
  first_name: z.string().optional(),
  last_name: z.string().optional(),
  email: z.string().email().optional().or(z.literal('')),
  role: z.string().optional(),
  phone_number: z.string().optional(),
  password: z.string().optional(),
  is_active: z.boolean().optional(),
});
type FormValues = z.infer<typeof schema>;

const ROLE_OPTIONS = Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label }));

const QUERY_KEY = ['users'];

export default function UsersPage() {
  const { t } = useApp();
  const qc = useQueryClient();

  const columns: GridColDef<AdminUser>[] = [
    { field: 'username', headerName: 'نام کاربری', width: 160 },
    { field: 'first_name', headerName: 'نام', width: 130 },
    { field: 'last_name', headerName: 'نام خانوادگی', width: 140 },
    { field: 'email', headerName: 'ایمیل', width: 220 },
    { field: 'role_display', headerName: 'نقش', width: 170 },
    { field: 'phone_number', headerName: 'تلفن', width: 130 },
    boolColumn<AdminUser>('is_active', 'فعال'),
    dateColumn<AdminUser>('date_joined', 'عضویت', { width: 160 }),
  ];

  return (
    <CrudFeature<AdminUser>
      queryKey={QUERY_KEY}
      title={t('nav.users')}
      fetcher={userApi.list}
      removeFn={(id) => userApi.remove(id)}
      columns={columns}
      createEnabled
      updateEnabled
      deleteEnabled
      renderForm={({ record, onClose }) => (
        <UserForm record={record} onClose={onClose} onSuccess={() => qc.invalidateQueries({ queryKey: QUERY_KEY })} />
      )}
    />
  );
}

function UserForm({
  record,
  onClose,
  onSuccess,
}: {
  record: AdminUser | null;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { t } = useApp();
  const methods = useEntityForm<FormValues>(schema, record);
  const mutation = useFeedbackMutation<AdminUser, FormValues>({
    mutationFn: (d) => {
      if (record) {
        const payload = { ...d } as Record<string, unknown>;
        delete payload.password;
        return userApi.update(record.id, payload);
      }
      return userApi.create({ ...d } as Partial<AdminUser> & { password?: string });
    },
    successMessage: t('messages.updated'),
    onDone: () => {
      onSuccess();
      onClose();
    },
  });
  return (
    <EntityForm methods={methods} onSubmit={mutation.mutate} onCancel={onClose} loading={mutation.isPending}>
      <TextInput<FormValues> name="username" label="نام کاربری" required />
      <Stack direction="row" gap={2}>
        <TextInput<FormValues> name="first_name" label="نام" />
        <TextInput<FormValues> name="last_name" label="نام خانوادگی" />
      </Stack>
      <TextInput<FormValues> name="email" label="ایمیل" />
      <Stack direction="row" gap={2}>
        <TextInput<FormValues> name="phone_number" label="شماره تماس" />
        <SelectInput<FormValues> name="role" label="نقش" options={ROLE_OPTIONS} />
      </Stack>
      {!record && <TextInput<FormValues> name="password" label="رمز عبور" />}
    </EntityForm>
  );
}