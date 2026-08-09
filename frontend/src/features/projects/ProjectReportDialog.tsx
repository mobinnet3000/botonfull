import { z } from 'zod';
import { Chip } from '@mui/material';
import { reportApi } from '../../core/services/reports';
import { TextInput, NumberInput, SelectInput } from '../../shared/components/form/FormField';
import { EntityForm } from '../../shared/components/form/EntityForm';
import { useEntityForm } from '../../core/hooks/useEntityForm';
import { useFeedbackMutation } from '../../core/hooks/useFeedbackMutation';
import type { Report } from '../../core/types';
import { useNavigate } from 'react-router-dom';

const schema = z.object({
  title: z.string().min(1, 'عنوان گزارش الزامی است'),
  scope: z.string().optional(),
  sample: z.any().optional(),
});
type FormValues = z.infer<typeof schema>;

const SCOPES = [
  { value: 'project', label: 'کل پروژه' },
  { value: 'member', label: 'عضو سازه‌ای' },
  { value: 'series', label: 'ریزش بتن' },
  { value: 'mold', label: 'قالب' },
  { value: 'test', label: 'آزمون' },
];

export type ReportScope = 'project' | 'member' | 'series' | 'mold' | 'test';

interface ProjectReportDialogProps {
  projectId: number;
  projectName: string;
  scope: ReportScope;
  scopeLabel?: string;
  memberId?: number;
  onClose: () => void;
}

export function ProjectReportDialog({ projectId, projectName, scope, scopeLabel, memberId, onClose }: ProjectReportDialogProps) {
  const navigate = useNavigate();
  const methods = useEntityForm<FormValues>(schema, undefined, {
    title: `گزارش — ${projectName}${scopeLabel ? ` — ${scopeLabel}` : ''}`,
    scope,
    sample: memberId,
  });

  const mutation = useFeedbackMutation<Report, FormValues>({
    mutationFn: (d) =>
      reportApi.create({
        project: projectId,
        title: d.title,
        sample: d.scope === 'member' ? (d.sample ?? null) : null,
        description: '',
      } as Partial<Report>),
    successMessage: 'گزارش ایجاد شد',
    invalidateKeys: [['reports']],
    onDone: (report) => {
      onClose();
      navigate(`/reports/${report.id}`);
    },
  });

  return (
    <EntityForm methods={methods} onSubmit={mutation.mutate} onCancel={onClose} loading={mutation.isPending}>
      <Chip
        label={scopeLabel ? `گزارش ${scopeLabel}` : 'گزارش پروژه'}
        color="primary"
        variant="outlined"
        sx={{ alignSelf: 'flex-start' }}
      />
      <TextInput<FormValues> name="title" label="عنوان گزارش" required />
      <SelectInput<FormValues> name="scope" label="محدوده گزارش" options={SCOPES} />
      {methods.watch('scope') === 'member' && <NumberInput<FormValues> name="sample" label="شناسه عضو سازه‌ای" />}
    </EntityForm>
  );
}
