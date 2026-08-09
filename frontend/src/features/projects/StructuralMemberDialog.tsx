import { z } from 'zod';
import { structuralMemberApi } from '../../core/services/domain';
import { TextInput, SelectInput } from '../../shared/components/form/FormField';
import { EntityForm } from '../../shared/components/form/EntityForm';
import { useEntityForm } from '../../core/hooks/useEntityForm';
import { useFeedbackMutation } from '../../core/hooks/useFeedbackMutation';

const schema = z.object({
  name: z.string().min(1, 'نام عضو سازه‌ای الزامی است'),
  member_type: z.string().optional(),
  description: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;

const MEMBER_TYPES = [
  { value: 'foundation', label: 'فنداسیون' },
  { value: 'column', label: 'ستون' },
  { value: 'beam', label: 'تیر' },
  { value: 'wall', label: 'دیوار' },
  { value: 'slab', label: 'سقف' },
  { value: 'stair', label: 'پله' },
  { value: 'other', label: 'سایر' },
];

interface StructuralMemberDialogProps {
  projectId: number;
  onClose: () => void;
}

export function StructuralMemberDialog({ projectId, onClose }: StructuralMemberDialogProps) {
  const methods = useEntityForm<FormValues>(schema, undefined, {
    name: '',
    member_type: 'foundation',
    description: '',
  });

  const mutation = useFeedbackMutation<unknown, FormValues>({
    mutationFn: (d) =>
      structuralMemberApi.create({
        project: projectId,
        name: d.name,
        member_type: (d.member_type as 'foundation') ?? 'other',
        description: d.description ?? '',
      }),
    successMessage: 'عضو سازه‌ای ایجاد شد',
    invalidateKeys: [['projects', projectId]],
    onDone: onClose,
  });

  return (
    <EntityForm methods={methods} onSubmit={mutation.mutate} onCancel={onClose} loading={mutation.isPending}>
      <TextInput<FormValues> name="name" label="نام عضو سازه‌ای (مثال: فنداسیون شمالی)" required />
      <SelectInput<FormValues> name="member_type" label="نوع عضو" options={MEMBER_TYPES} />
      <TextInput<FormValues> name="description" label="توضیحات" multiline rows={2} />
    </EntityForm>
  );
}