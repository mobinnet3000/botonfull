import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Grid,
  IconButton,
  MenuItem,
  Skeleton,
  Stack,
  TextField,
  Tooltip,
  Typography,
  InputAdornment,
} from '@mui/material';
import { Search as SearchIcon, FilterAltOff, Science, Warning, CheckCircle, Schedule, Layers } from '@mui/icons-material';
import { sampleApi } from '../../core/services/samples';
import { projectApi } from '../../core/services/projects';
import { useApp } from '../../core/contexts/AppContext';
import { useAuth } from '../../core/auth/AuthContext';
import { canWrite } from '../../core/auth/roles';
import { useListQuery } from '../../core/hooks/useListQuery';
import { usePageTitle } from '../../core/hooks/usePageTitle';
import { KpiCard } from '../../shared/components/KpiCard';
import { StatusChip } from '../../shared/components/StatusChip';
import { PageHeader } from '../../shared/components/PageHeader';
import { EmptyState, ErrorState } from '../../shared/components/States';
import { FormDrawer } from '../../shared/components/FormDrawer';
import { formatJalali } from '../../core/utils/jalali';
import { SampleForm } from './SampleForm';
import type { Sample } from '../../core/types';

const SAMPLE_STATUS_OPTIONS = [
  { value: 'created', label: 'ایجاد شده' },
  { value: 'received', label: 'دریافت شده' },
  { value: 'waiting', label: 'در انتظار' },
  { value: 'stored', label: 'نگهداری' },
  { value: 'curing', label: 'عمل‌آوری' },
  { value: 'ready_for_test', label: 'آماده آزمون' },
  { value: 'testing', label: 'در حال آزمون' },
  { value: 'completed', label: 'تکمیل شده' },
  { value: 'reported', label: 'گزارش شده' },
  { value: 'archived', label: 'بایگانی' },
];

type GroupKey = 'none' | 'project' | 'status' | 'date';

interface Filters {
  search: string;
  project: string;
  status: string;
  concrete_factory: string;
  test_status: string;
  date_gte: string;
  date_lte: string;
}

const EMPTY_FILTERS: Filters = {
  search: '', project: '', status: '', concrete_factory: '', test_status: '', date_gte: '', date_lte: '',
};

export default function SamplesPage() {
  const { t } = useApp();
  const { role } = useAuth();
  const writable = canWrite(role, 'samples');
  const navigate = useNavigate();
  usePageTitle(t('nav.samples'));

  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [groupBy, setGroupBy] = useState<GroupKey>('none');
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);

  const params = useMemo(() => {
    const p: Record<string, string | number> = { page, page_size: 100 };
    if (filters.search.trim()) p.search = filters.search.trim();
    if (filters.project) p.project = filters.project;
    if (filters.status) p.status = filters.status;
    if (filters.concrete_factory) p.concrete_factory = filters.concrete_factory;
    if (filters.test_status) p.test_status = filters.test_status;
    if (filters.date_gte) p.date_gte = filters.date_gte;
    if (filters.date_lte) p.date_lte = filters.date_lte;
    return p;
  }, [filters, page]);

  const { data, isLoading, isError, refetch } = useListQuery<Sample>(['samples', 'lab'], sampleApi.list, params);

  const { data: projectsData } = useQuery({ queryKey: ['projects-for-samples'], queryFn: () => projectApi.list({ page_size: 200 }), staleTime: 60_000 });
  const projects = projectsData?.results ?? [];

  const factories = useMemo(() => {
    const set = new Set<string>();
    for (const s of data?.results ?? []) if (s.concrete_factory) set.add(s.concrete_factory);
    return [...set];
  }, [data]);

  const counts = useMemo(() => {
    const all = data?.results ?? [];
    return {
      total: data?.count ?? all.length,
      has_molds: all.filter((s) => (s.mold_count ?? 0) > 0).length,
      pending: all.filter((s) => (s.molds_pending ?? 0) > 0).length,
      overdue: all.filter((s) => s.has_overdue).length,
      completed: all.filter((s) => (s.molds_completed ?? 0) > 0 && (s.mold_count ?? 0) > 0 && (s.molds_overdue ?? 0) === 0 && (s.molds_pending ?? 0) === 0).length,
    };
  }, [data]);

  const changeFilter = (patch: Partial<Filters>) => {
    setFilters((f) => ({ ...f, ...patch }));
    setPage(1);
  };

  const resetFilters = () => {
    setFilters(EMPTY_FILTERS);
    setPage(1);
  };

  const activeFilterCount =
    Object.entries(filters).filter(([k, v]) => v !== '' && !(k === 'search' && v === '')).length;

  const groups = useMemo(() => {
    const list = data?.results ?? [];
    if (groupBy === 'none') return [{ key: '', items: list }];
    const g = new Map<string, Sample[]>();
    for (const s of list) {
      const key =
        groupBy === 'project' ? s.project_name ?? 'بدون پروژه'
          : groupBy === 'status' ? s.status_display || s.status
            : formatJalali(s.date).slice(0, 8);
      g.set(key, [...(g.get(key) ?? []), s]);
    }
    return [...g.entries()].map(([key, items]) => ({ key, items }));
  }, [data, groupBy]);

  const totalPages = Math.max(1, Math.ceil((data?.count ?? 0) / 100));

  return (
    <Box className="fadeIn">
      <PageHeader
        title={t('nav.samples')}
        subtitle="مرکز نمونه‌های بتن، قالب‌ها و برنامه آزمون"
        actions={
          <>
            <Chip label={toFa(data?.count ?? 0)} color="primary" variant="outlined" />
            {writable && (
              <Button variant="contained" onClick={() => setFormOpen(true)}>
                {t('common.add')}
              </Button>
            )}
          </>
        }
      />

      <Grid container spacing={2} mb={2}>
        <Grid size={{ xs: 6, sm: 4, md: 2.4 }}><KpiCard title="کل نمونه‌ها" value={toFa(counts.total)} icon={<Layers />} color="#1E40AF" /></Grid>
        <Grid size={{ xs: 6, sm: 4, md: 2.4 }}><KpiCard title="با قالب" value={toFa(counts.has_molds)} icon={<Science />} color="#0284C7" /></Grid>
        <Grid size={{ xs: 6, sm: 4, md: 2.4 }}><KpiCard title="در انتظار آزمون" value={toFa(counts.pending)} icon={<Schedule />} color="#D97706" /></Grid>
        <Grid size={{ xs: 6, sm: 4, md: 2.4 }}><KpiCard title="دارای دیرکرد" value={toFa(counts.overdue)} icon={<Warning />} color="#DC2626" /></Grid>
        <Grid size={{ xs: 6, sm: 4, md: 2.4 }}><KpiCard title="تکمیل شده" value={toFa(counts.completed)} icon={<CheckCircle />} color="#16A34A" /></Grid>
      </Grid>

      <Card variant="outlined" sx={{ mb: 2 }}>
        <CardContent sx={{ p: 2 }}>
          <Grid container spacing={1.5}>
            <Grid size={{ xs: 12, md: 3 }}>
              <TextField size="small" fullWidth placeholder="جستجو: کد نمونه، بارکد، پروژه، عضو، ریز"
                value={filters.search}
                onChange={(e) => changeFilter({ search: e.target.value })}
                slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }} />
            </Grid>
            <Grid size={{ xs: 6, md: 2 }}>
              <TextField select size="small" fullWidth label="پروژه" value={filters.project} onChange={(e) => changeFilter({ project: e.target.value })}>
                <MenuItem value="">همه</MenuItem>
                {projects.map((p) => <MenuItem key={p.id} value={String(p.id)}>{p.project_name}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 6, md: 1.8 }}>
              <TextField select size="small" fullWidth label="وضعیت" value={filters.status} onChange={(e) => changeFilter({ status: e.target.value })}>
                <MenuItem value="">همه</MenuItem>
                {SAMPLE_STATUS_OPTIONS.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 6, md: 1.8 }}>
              <TextField select size="small" fullWidth label="آزمایش قالب" value={filters.test_status} onChange={(e) => changeFilter({ test_status: e.target.value })}>
                <MenuItem value="">همه</MenuItem>
                <MenuItem value="overdue">دارای دیرکرد</MenuItem>
                <MenuItem value="pending">در انتظار آزمون</MenuItem>
                <MenuItem value="completed">آزمون تکمیل‌شده</MenuItem>
                <MenuItem value="none">بدون قالب</MenuItem>
              </TextField>
            </Grid>
            <Grid size={{ xs: 6, md: 2 }}>
              <TextField select size="small" fullWidth label="کارخانه بتن" value={filters.concrete_factory} onChange={(e) => changeFilter({ concrete_factory: e.target.value })}>
                <MenuItem value="">همه</MenuItem>
                {factories.map((f) => <MenuItem key={f} value={f}>{f}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 6, md: 1.6 }}>
              <TextField size="small" fullWidth type="date" label="از تاریخ" value={filters.date_gte} onChange={(e) => changeFilter({ date_gte: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 6, md: 1.6 }}>
              <TextField size="small" fullWidth type="date" label="تا تاریخ" value={filters.date_lte} onChange={(e) => changeFilter({ date_lte: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 6, md: 1 }}>
              <Tooltip title="پاک‌کردن فیلترها">
                <IconButton onClick={resetFilters} disabled={activeFilterCount === 0} aria-label="پاک‌کردن فیلترها">
                  <FilterAltOff />
                </IconButton>
              </Tooltip>
            </Grid>
            <Grid size={{ xs: 12, md: 2 }}>
              <TextField select size="small" fullWidth label="گروه‌بندی" value={groupBy} onChange={(e) => setGroupBy(e.target.value as GroupKey)}>
                <MenuItem value="none">بدون گروه</MenuItem>
                <MenuItem value="project">پروژه</MenuItem>
                <MenuItem value="status">وضعیت</MenuItem>
                <MenuItem value="date">تاریخ</MenuItem>
              </TextField>
            </Grid>
          </Grid>
          {activeFilterCount > 0 && (
            <Stack direction="row" alignItems="center" gap={0.5} mt={1.5}>
              <Chip size="small" color="secondary" label={`${toFa(activeFilterCount)} فیلتر فعال`} onDelete={resetFilters} />
              <Typography variant="caption" color="text.secondary">برای نمایش نتایج از «پاک‌کردن فیلترها» استفاده کنید</Typography>
            </Stack>
          )}
        </CardContent>
      </Card>

      {isError && <ErrorState message="خطا در دریافت نمونه‌ها" onRetry={() => refetch()} />}
      {isLoading && (
        <Card variant="outlined"><CardContent><Stack gap={1}><Skeleton variant="rounded" height={70} /><Skeleton variant="rounded" height={70} /><Skeleton variant="rounded" height={70} /></Stack></CardContent></Card>
      )}
      {!isLoading && !isError && groups.every((g) => g.items.length === 0) && (
        <Card variant="outlined"><CardContent><EmptyState title="نمونه‌ای یافت نشد" description="فیلترها را تغییر دهید یا نمونه جدید ثبت کنید" /></CardContent></Card>
      )}

      {!isLoading && !isError && groups.map((group) => (
        <Box key={group.key} mb={2}>
          {groupBy !== 'none' && (
            <Typography variant="subtitle2" fontWeight={700} mb={1} color="text.secondary">
              {group.key} ({toFa(group.items.length)})
            </Typography>
          )}
          <Stack spacing={1}>
            {group.items.map((s) => (
              <SampleCard
                key={s.id}
                sample={s}
                onOpen={() => navigate(`/samples/${s.id}`)}
              />
            ))}
          </Stack>
        </Box>
      ))}

      {!isLoading && !isError && (data?.count ?? 0) > 100 && (
        <Stack direction="row" justifyContent="center" alignItems="center" gap={1}>
          <Button size="small" variant="outlined" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>قبلی</Button>
          <Typography variant="caption">صفحه {toFa(page)} از {toFa(totalPages)}</Typography>
          <Button size="small" variant="outlined" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>بعدی</Button>
        </Stack>
      )}

      <FormDrawer open={formOpen} title={t('common.add') + ' نمونه'} onClose={() => setFormOpen(false)}>
        <SampleForm record={null} onClose={() => setFormOpen(false)} />
      </FormDrawer>
    </Box>
  );
}

function SampleCard({ sample: s, onOpen }: { sample: Sample; onOpen: () => void }) {
  const molds = s.mold_count ?? 0;
  const pending = s.molds_pending ?? 0;
  const overdue = s.molds_overdue ?? 0;
  const completed = s.molds_completed ?? 0;
  return (
    <Card variant="outlined" sx={{ cursor: 'pointer', '&:hover': { borderColor: 'primary.main' } }} onClick={onOpen}>
      <CardContent sx={{ p: 1.5 }}>
        <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
          <Typography variant="body1" fontWeight={700} color="primary">{s.code}</Typography>
          <Chip size="small" label={s.category || '—'} variant="outlined" />
          <StatusChip value={s.status} label={s.status_display ?? s.status} />
          <Box sx={{ flexGrow: 1 }} />
          <Typography variant="caption" color="text.secondary">{formatJalali(s.date, true)}</Typography>
        </Stack>
        <Stack direction="row" alignItems="center" gap={0.5} mt={0.75} flexWrap="wrap">
          <Chip size="small" label={s.project_name ?? `پروژه ${s.project}`} color="secondary" variant="outlined" />
          {(s.member_names ?? []).map((m) => <Chip key={m} size="small" label={m} variant="outlined" />)}
        </Stack>
        <Stack direction="row" gap={1} mt={1} flexWrap="wrap">
          <MiniCount color="#64748B" n={molds} label="قالب" />
          {pending > 0 && <MiniCount color="#D97706" n={pending} label="در انتظار" />}
          {overdue > 0 && <MiniCount color="#DC2626" n={overdue} label="دیرکرد" />}
          {completed > 0 && <MiniCount color="#16A34A" n={completed} label="تکمیل" />}
          {molds === 0 && <Typography variant="caption" color="text.disabled">بدون قالب</Typography>}
        </Stack>
      </CardContent>
    </Card>
  );
}

function MiniCount({ color, n, label }: { color: string; n: number; label: string }) {
  return (
    <Stack direction="row" alignItems="center" gap={0.5}>
      <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: color }} />
      <Typography variant="caption" fontWeight={600}>{label}: {toFa(n)}</Typography>
    </Stack>
  );
}

const toFa = (n: number | string) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);