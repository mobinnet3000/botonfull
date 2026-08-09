import { Suspense, lazy, useMemo, useState } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Divider,
  FormControlLabel,
  Grid,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import {
  Palette as PaletteIcon,
  Science as ScienceIcon,
  Factory as FactoryIcon,
  PrecisionManufacturing as EquipmentIcon,
  Security as SecurityIcon,
  LocalHospital as LabIcon,
} from '@mui/icons-material';
import { useForm, FormProvider } from 'react-hook-form';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { useApp } from '../../core/contexts/AppContext';
import { useAuth } from '../../core/auth/AuthContext';
import { usePageTitle } from '../../core/hooks/usePageTitle';
import { ROLE_LABELS } from '../../core/auth/roles';
import { meApi, labProfileApi } from '../../core/services/platform';
import { FormActions } from '../../shared/components/form/FormActions';
import { getErrorMessage } from '../../core/api/client';

const SampleTypesPage = lazy(() => import('../sample-types/SampleTypesPage'));
const TestTypesPage = lazy(() => import('../tests/TestTypesPage'));
const ClientsPage = lazy(() => import('../clients/ClientsPage'));
const FactoriesPage = lazy(() => import('../factories/FactoriesPage'));
const EquipmentPage = lazy(() => import('../equipment/EquipmentPage'));
const MaintenancePage = lazy(() => import('../equipment/MaintenancePage'));
const CuringPage = lazy(() => import('../curing/CuringPage'));

const Loading = () => (
  <Card variant="outlined">
    <CardContent>
      <Typography color="text.secondary" textAlign="center" py={4}>در حال بارگذاری...</Typography>
    </CardContent>
  </Card>
);

const PAGE_LOADERS = {
  catalog: (
    <Stack gap={3}>
      <SampleTypesPage />
      <TestTypesPage />
    </Stack>
  ),
  clients: (
    <Stack gap={3}>
      <ClientsPage />
      <FactoriesPage />
    </Stack>
  ),
  laboratory: (
    <Stack gap={3}>
      <EquipmentPage />
      <MaintenancePage />
      <CuringPage />
    </Stack>
  ),
} as const;

type SettingsTab = keyof typeof PAGE_LOADERS | 'appearance' | 'lab' | 'security';

export default function SettingsPage() {
  const { t } = useApp();
  const { user } = useAuth();
  const { mode, toggleMode, lang, setLang, sidebarCollapsed, toggleSidebar } = useApp();
  usePageTitle(t('nav.settings'));
  const [tab, setTab] = useState<SettingsTab>('appearance');

  const roleLabel = user ? (ROLE_LABELS[user.role] ?? user.role) : '';

  return (
    <Box className="fadeIn">
      <Typography variant="h5" fontWeight={700} mb={1}>
        {t('nav.settings')}
      </Typography>
      <Typography variant="body2" color="text.secondary" mb={2}>
        تنظیمات سامانه، کاتالوگ، آزمایشگاه و تجهیزات در یکجا
      </Typography>

      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }} variant="scrollable" scrollButtons="auto">
        <Tab value="appearance" label="نمایش و زبان" icon={<PaletteIcon fontSize="small" />} iconPosition="start" />
        <Tab value="lab" label="آزمایشگاه" icon={<LabIcon fontSize="small" />} iconPosition="start" />
        <Tab value="catalog" label="کاتالوگ" icon={<ScienceIcon fontSize="small" />} iconPosition="start" />
        <Tab value="clients" label="مشتریان و کارخانه‌ها" icon={<FactoryIcon fontSize="small" />} iconPosition="start" />
        <Tab value="laboratory" label="تجهیزات و عمل‌آوری" icon={<EquipmentIcon fontSize="small" />} iconPosition="start" />
        <Tab value="security" label="امنیت و حساب" icon={<SecurityIcon fontSize="small" />} iconPosition="start" />
      </Tabs>

      {tab === 'appearance' && <AppearanceTab mode={mode} toggleMode={toggleMode} lang={lang} setLang={setLang} sidebarCollapsed={sidebarCollapsed} toggleSidebar={toggleSidebar} />}
      {tab === 'lab' && <LabTab />}
      {tab === 'security' && <SecurityTab roleLabel={roleLabel} />}
      {(tab === 'catalog' || tab === 'clients' || tab === 'laboratory') && (
        <Suspense fallback={<Loading />}>{PAGE_LOADERS[tab]}</Suspense>
      )}
    </Box>
  );
}

function AppearanceTab({
  mode, toggleMode, lang, setLang, sidebarCollapsed, toggleSidebar,
}: {
  mode: 'light' | 'dark';
  toggleMode: () => void;
  lang: 'fa' | 'en';
  setLang: (l: 'fa' | 'en') => void;
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
}) {
  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, md: 6 }}>
        <Card variant="outlined">
          <CardContent>
            <Typography variant="subtitle1" fontWeight={700} mb={2}>ظاهر</Typography>
            <Stack gap={2}>
              <FormControlLabel control={<Switch checked={mode === 'dark'} onChange={toggleMode} />} label="حالت تیره" />
              <FormControlLabel control={<Switch checked={sidebarCollapsed} onChange={toggleSidebar} />} label="فشرده‌سازی منوی کناری" />
            </Stack>
          </CardContent>
        </Card>
      </Grid>
      <Grid size={{ xs: 12, md: 6 }}>
        <Card variant="outlined">
          <CardContent>
            <Typography variant="subtitle1" fontWeight={700} mb={2}>زبان</Typography>
            <Stack direction="row" gap={2} alignItems="center">
              <Button variant="outlined" onClick={() => setLang(lang === 'fa' ? 'en' : 'fa')}>
                {lang === 'fa' ? 'Switch to English' : 'تغییر به فارسی'}
              </Button>
              <Typography variant="caption" color="text.secondary">
                زبان فعلی: {lang === 'fa' ? 'فارسی (RTL)' : 'English (LTR)'}
              </Typography>
            </Stack>
            <Divider sx={{ my: 2 }} />
            <Typography variant="subtitle2" fontWeight={700} mb={1}>پروفایل</Typography>
            <MeProfileForm />
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );
}

function MeProfileForm() {
  const { user, refresh } = useAuth();
  const { enqueueSnackbar } = useSnackbar();
  const methods = useForm({
    defaultValues: {
      first_name: user?.first_name ?? '',
      last_name: user?.last_name ?? '',
      email: user?.email ?? '',
      phone_number: user?.phone_number ?? '',
    },
  });
  const mutation = useMutation({
    mutationFn: (d: { first_name?: string; last_name?: string; email?: string; phone_number?: string }) => meApi.update(d),
    onSuccess: async () => {
      enqueueSnackbar('ذخیره شد', { variant: 'success' });
      await refresh();
    },
    onError: (err) => enqueueSnackbar(getErrorMessage(err), { variant: 'error' }),
  });
  return (
    <FormProvider {...methods}>
      <form onSubmit={methods.handleSubmit((d) => mutation.mutate(d))}>
        <Stack gap={2}>
          <Stack direction="row" gap={2}>
            <TextField label="نام" {...methods.register('first_name')} fullWidth size="small" />
            <TextField label="نام خانوادگی" {...methods.register('last_name')} fullWidth size="small" />
          </Stack>
          <Stack direction="row" gap={2}>
            <TextField label="ایمیل" {...methods.register('email')} fullWidth size="small" />
            <TextField label="شماره تماس" {...methods.register('phone_number')} fullWidth size="small" />
          </Stack>
          <FormActions onCancel={() => methods.reset()} loading={mutation.isPending} />
        </Stack>
      </form>
    </FormProvider>
  );
}

function LabTab() {
  const { user } = useAuth();
  const { enqueueSnackbar } = useSnackbar();
  const { data: labs } = useQuery({ queryKey: ['lab-profiles'], queryFn: () => labProfileApi.list({ page_size: 10 }), staleTime: 60_000 });
  const lab = labs?.results?.[0] ?? user?.lab_profile ?? null;

  const methods = useForm({
    defaultValues: useMemo(() => ({
      lab_name: lab?.lab_name ?? '',
      lab_phone_number: lab?.lab_phone_number ?? '',
      lab_mobile_number: lab?.lab_mobile_number ?? '',
      lab_address: lab?.lab_address ?? '',
      province: lab?.province ?? '',
      city: lab?.city ?? '',
      telegram_id: lab?.telegram_id ?? '',
    }), [lab?.lab_name, lab?.lab_phone_number, lab?.lab_mobile_number, lab?.lab_address, lab?.province, lab?.city, lab?.telegram_id]),
  });

  const mutation = useMutation({
    mutationFn: (d: Record<string, string>) => (lab ? labProfileApi.update(lab.id, d) : Promise.reject(new Error('پروفایل آزمایشگاه یافت نشد'))),
    onSuccess: () => {
      enqueueSnackbar('اطلاعات آزمایشگاه ذخیره شد', { variant: 'success' });
    },
    onError: (e) => enqueueSnackbar(getErrorMessage(e), { variant: 'error' }),
  });

  if (!lab) {
    return (
      <Card variant="outlined">
        <CardContent>
          <Typography color="text.secondary" textAlign="center" py={4}>
            پروفایل آزمایشگاه برای این حساب تعریف نشده است.
          </Typography>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card variant="outlined">
      <CardContent>
        <Stack direction="row" alignItems="center" gap={1} mb={2}>
          <Typography variant="subtitle1" fontWeight={700} sx={{ flexGrow: 1 }}>مشخصات آزمایشگاه</Typography>
          {lab.lab_code && <Typography variant="caption" color="text.secondary">کد عضویت: {lab.lab_code}</Typography>}
        </Stack>
        <FormProvider {...methods}>
          <form onSubmit={methods.handleSubmit((d) => mutation.mutate(d as Record<string, string>))}>
            <Stack gap={2}>
              <TextField label="نام آزمایشگاه" {...methods.register('lab_name')} fullWidth size="small" />
              <Stack direction="row" gap={2}>
                <TextField label="تلفن" {...methods.register('lab_phone_number')} fullWidth size="small" />
                <TextField label="موبایل" {...methods.register('lab_mobile_number')} fullWidth size="small" />
              </Stack>
              <Stack direction="row" gap={2}>
                <TextField label="استان" {...methods.register('province')} fullWidth size="small" />
                <TextField label="شهر" {...methods.register('city')} fullWidth size="small" />
              </Stack>
              <TextField label="آدرس" {...methods.register('lab_address')} fullWidth size="small" multiline rows={2} />
              <TextField label="آیدی تلگرام" {...methods.register('telegram_id')} fullWidth size="small" />
              <FormActions onCancel={() => methods.reset()} loading={mutation.isPending} />
            </Stack>
          </form>
        </FormProvider>
      </CardContent>
    </Card>
  );
}

function SecurityTab({ roleLabel }: { roleLabel: string }) {
  const { user } = useAuth();
  const { enqueueSnackbar } = useSnackbar();
  const methods = useForm({ defaultValues: { old_password: '', new_password: '', confirm: '' } });
  const mutation = useMutation({
    mutationFn: (d: { old_password: string; new_password: string }) => meApi.changePassword(d),
    onSuccess: () => {
      enqueueSnackbar('رمز عبور تغییر کرد', { variant: 'success' });
      methods.reset();
    },
    onError: (e) => enqueueSnackbar(getErrorMessage(e), { variant: 'error' }),
  });
  const onSubmit = methods.handleSubmit((d) => {
    if (d.new_password !== d.confirm) {
      enqueueSnackbar('تکرار رمز عبور مطابقت ندارد', { variant: 'error' });
      return;
    }
    mutation.mutate({ old_password: d.old_password, new_password: d.new_password });
  });
  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, md: 5 }}>
        <Card variant="outlined">
          <CardContent>
            <Typography variant="subtitle1" fontWeight={700} mb={1}>حساب کاربری</Typography>
            <Stack gap={0.75}>
              <InfoRow label="نام کاربری" value={user?.username ?? '—'} />
              <InfoRow label="نقش" value={roleLabel} />
              <InfoRow label="ایمیل" value={user?.email || '—'} />
            </Stack>
          </CardContent>
        </Card>
      </Grid>
      <Grid size={{ xs: 12, md: 7 }}>
        <Card variant="outlined">
          <CardContent>
            <Typography variant="subtitle1" fontWeight={700} mb={2}>تغییر رمز عبور</Typography>
            <FormProvider {...methods}>
              <form onSubmit={onSubmit}>
                <Stack gap={2}>
                  <TextField type="password" label="رمز عبور فعلی" {...methods.register('old_password')} fullWidth size="small" />
                  <Stack direction="row" gap={2}>
                    <TextField type="password" label="رمز جدید" {...methods.register('new_password')} fullWidth size="small" />
                    <TextField type="password" label="تکرار رمز جدید" {...methods.register('confirm')} fullWidth size="small" />
                  </Stack>
                  <FormActions onCancel={() => methods.reset()} loading={mutation.isPending} />
                </Stack>
              </form>
            </FormProvider>
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <Stack direction="row" justifyContent="space-between" sx={{ borderBottom: '1px dashed', borderColor: 'divider', pb: 0.5 }}>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
      <Typography variant="body2" fontWeight={600}>{value}</Typography>
    </Stack>
  );
}