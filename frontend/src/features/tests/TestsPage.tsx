import { useMemo, useState } from 'react';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Drawer,
  Grid,
  IconButton,
  MenuItem,
  Skeleton,
  Stack,
  TextField,
  Tooltip,
  Typography,
  InputAdornment,
  ToggleButton,
  ToggleButtonGroup,
  Divider,
} from '@mui/material';
import {
  Search as SearchIcon,
  FilterAltOff,
  Check,
  Close,
  Schedule,
  Warning,
  CheckCircle,
  PendingActions,
  Speed,
  Add,
} from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { testExecutionApi } from '../../core/services/domain';
import { projectApi } from '../../core/services/projects';
import { testTypeApi } from '../../core/services/catalog';
import { useListQuery } from '../../core/hooks/useListQuery';
import { usePageTitle } from '../../core/hooks/usePageTitle';
import { KpiCard } from '../../shared/components/KpiCard';
import { StatusChip } from '../../shared/components/StatusChip';
import { PageHeader } from '../../shared/components/PageHeader';
import { EmptyState, ErrorState } from '../../shared/components/States';
import { FormDrawer } from '../../shared/components/FormDrawer';
import { formatJalali } from '../../core/utils/jalali';
import { getErrorMessage } from '../../core/api/client';
import dayjs from 'dayjs';
import { TestExecutionForm } from './TestExecutionForm';
import type { TestExecution } from '../../core/types';

type View = 'queue' | 'table';

interface Filters {
  search: string;
  project: string;
  test_type: string;
  status: string;
  result_status: string;
  operator: string;
  is_overdue: string;
  date_from: string;
  date_to: string;
}

const EMPTY_FILTERS: Filters = {
  search: '', project: '', test_type: '', status: '', result_status: '', operator: '', is_overdue: '', date_from: '', date_to: '',
};

const STATUS_SECTIONS: { key: string; label: string; color: string; match: (t: TestExecution) => boolean }[] = [
  { key: 'overdue', label: 'دیرکرد', color: '#DC2626', match: (t) => isOverdue(t) },
  { key: 'due_today', label: 'امروز', color: '#EA580C', match: (t) => !isOverdue(t) && t.status !== 'completed' && dayKeyOf(t.start_time) === todayKey() },
  { key: 'planned', label: 'در انتظار اجرا', color: '#0284C7', match: (t) => !isOverdue(t) && t.status === 'planned' && !(dayKeyOf(t.start_time) === todayKey()) },
  { key: 'in_progress', label: 'در حال اجرا', color: '#7C3AED', match: (t) => t.status === 'in_progress' },
  { key: 'needs_review', label: 'نیاز به تأیید', color: '#D97706', match: (t) => t.status === 'completed' && t.result_status === 'pending' },
  { key: 'completed', label: 'تکمیل‌شده', color: '#16A34A', match: (t) => t.status === 'completed' && t.result_status !== 'pending' },
];

function todayKey() {
  return dayjs().format('YYYY-MM-DD');
}
function dayKeyOf(value?: string | null) {
  if (!value) return '';
  return dayjs(value).format('YYYY-MM-DD');
}
function isOverdue(t: TestExecution) {
  return t.status !== 'completed' && Boolean(t.start_time) && dayKeyOf(t.start_time) < todayKey();
}

const toFa = (n: number | string) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

export default function TestsPage() {
  usePageTitle('آزمون‌ها');
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const [view, setView] = useState<View>('queue');
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const applied: Record<string, string> = useMemo(() => {
    const p: Record<string, string> = {};
    if (filters.search.trim()) p.search = filters.search.trim();
    if (filters.project) p.project = filters.project;
    if (filters.test_type) p.test_type = filters.test_type;
    if (filters.status) p.status = filters.status;
    if (filters.result_status) p.result_status = filters.result_status;
    if (filters.operator) p.operator = filters.operator;
    if (filters.is_overdue) p.is_overdue = filters.is_overdue;
    if (filters.date_from) p.start_time_gte = filters.date_from;
    if (filters.date_to) p.start_time_lte = filters.date_to;
    return p;
  }, [filters]);

  const { data: list, isLoading, isError, refetch } = useListQuery<TestExecution>(
    ['test-executions'],
    testExecutionApi.list,
    { page, page_size: 100, ...applied },
  );

  const { data: summary } = useQuery({
    queryKey: ['test-executions', 'summary', applied],
    queryFn: () => testExecutionApi.summary(applied),
    staleTime: 15_000,
  });

  const { data: projectsData } = useQuery({ queryKey: ['projects-for-tests'], queryFn: () => projectApi.list({ page_size: 200 }), staleTime: 60_000 });
  const projects = projectsData?.results ?? [];

  const { data: testTypesData } = useQuery({ queryKey: ['test-types'], queryFn: () => testTypeApi.list({ page_size: 200 }), staleTime: 60_000 });
  const testTypes = testTypesData?.results ?? [];

  const operators = useMemo(() => {
    const seen = new Map<number, string>();
    for (const t of list?.results ?? []) {
      if (t.operator && t.operator_username) seen.set(t.operator, t.operator_username);
    }
    return [...seen.entries()].map(([value, label]) => ({ value: String(value), label }));
  }, [list]);

  const items = useMemo(() => list?.results ?? [], [list]);
  const totalPages = Math.max(1, Math.ceil((list?.count ?? 0) / 100));

  const sections = useMemo(() => {
    const m = new Map<string, TestExecution[]>();
    for (const t of items) {
      const sec = STATUS_SECTIONS.find((s) => s.match(t)) ?? STATUS_SECTIONS[2];
      m.set(sec.key, [...(m.get(sec.key) ?? []), t]);
    }
    return [...m.entries()].map(([key, tests]) => ({ key, tests }));
  }, [items]);

  const approveMutation = useMutation({
    mutationFn: (id: number) => testExecutionApi.approve(id),
    onSuccess: () => {
      enqueueSnackbar('نتیجه تأیید شد', { variant: 'success' });
      qc.invalidateQueries({ queryKey: ['test-executions'] });
    },
    onError: (err) => enqueueSnackbar(getErrorMessage(err), { variant: 'error' }),
  });

  const rejectMutation = useMutation({
    mutationFn: (id: number) => testExecutionApi.reject(id),
    onSuccess: () => {
      enqueueSnackbar('نتیجه رد شد', { variant: 'success' });
      qc.invalidateQueries({ queryKey: ['test-executions'] });
    },
    onError: (err) => enqueueSnackbar(getErrorMessage(err), { variant: 'error' }),
  });

  const resetFilters = () => { setFilters(EMPTY_FILTERS); setPage(1); };
  const changeFilter = (patch: Partial<Filters>) => { setFilters((f) => ({ ...f, ...patch })); setPage(1); };

  const activeFilterCount = Object.values(filters).filter((v) => v !== '' && v !== 'false').length;

  return (
    <Box className="fadeIn">
      <PageHeader
        title="کارگاه آزمون"
        subtitle="اجرا، ثبت نتیجه و تأیید آزمون‌های آزمایشگاه"
        actions={
          <>
            <Chip label={toFa(list?.count ?? 0)} color="primary" variant="outlined" />
            <Button variant="contained" startIcon={<Add />} onClick={() => setFormOpen(true)}>ثبت آزمون</Button>
          </>
        }
      />

      <Grid container spacing={2} mb={2}>
        <Grid size={{ xs: 6, sm: 4, md: 2 }}>
          <KpiCard title="امروز" value={toFa(summary?.due_today ?? 0)} icon={<Schedule />} color="#EA580C" />
        </Grid>
        <Grid size={{ xs: 6, sm: 4, md: 2 }}>
          <KpiCard title="دیرکرد" value={toFa(summary?.overdue ?? 0)} icon={<Warning />} color="#DC2626" />
        </Grid>
        <Grid size={{ xs: 6, sm: 4, md: 2 }}>
          <KpiCard title="در انتظار" value={toFa(summary?.planned ?? 0)} icon={<PendingActions />} color="#0284C7" />
        </Grid>
        <Grid size={{ xs: 6, sm: 4, md: 2 }}>
          <KpiCard title="در حال اجرا" value={toFa(summary?.in_progress ?? 0)} icon={<Speed />} color="#7C3AED" />
        </Grid>
        <Grid size={{ xs: 6, sm: 4, md: 2 }}>
          <KpiCard title="تأیید شده" value={toFa(summary?.approved ?? 0)} icon={<CheckCircle />} color="#16A34A" />
        </Grid>
        <Grid size={{ xs: 6, sm: 4, md: 2 }}>
          <KpiCard title="نیازمند تأیید" value={toFa(summary?.pending_result ?? 0)} icon={<Check />} color="#D97706" />
        </Grid>
      </Grid>

      <Card variant="outlined" sx={{ mb: 2 }}>
        <CardContent sx={{ p: 2 }}>
          <Grid container spacing={1.5} alignItems="center">
            <Grid size={{ xs: 12, md: 3 }}>
              <TextField size="small" fullWidth placeholder="جستجو: کد نمونه، نوع آزمون..."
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
            <Grid size={{ xs: 6, md: 2 }}>
              <TextField select size="small" fullWidth label="نوع آزمون" value={filters.test_type} onChange={(e) => changeFilter({ test_type: e.target.value })}>
                <MenuItem value="">همه</MenuItem>
                {testTypes.map((tt) => <MenuItem key={tt.id} value={String(tt.id)}>{tt.name}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 6, md: 1.4 }}>
              <TextField select size="small" fullWidth label="وضعیت" value={filters.status} onChange={(e) => changeFilter({ status: e.target.value })}>
                <MenuItem value="">همه</MenuItem>
                <MenuItem value="planned">برنامه‌ریزی</MenuItem>
                <MenuItem value="in_progress">در حال اجرا</MenuItem>
                <MenuItem value="completed">تکمیل</MenuItem>
              </TextField>
            </Grid>
            <Grid size={{ xs: 6, md: 1.4 }}>
              <TextField select size="small" fullWidth label="نتیجه" value={filters.result_status} onChange={(e) => changeFilter({ result_status: e.target.value })}>
                <MenuItem value="">همه</MenuItem>
                <MenuItem value="pending">در انتظار تأیید</MenuItem>
                <MenuItem value="approved">تأیید شده</MenuItem>
                <MenuItem value="rejected">رد شده</MenuItem>
              </TextField>
            </Grid>
            <Grid size={{ xs: 6, md: 1.6 }}>
              <TextField select size="small" fullWidth label="اپراتور" value={filters.operator} onChange={(e) => changeFilter({ operator: e.target.value })}>
                <MenuItem value="">همه</MenuItem>
                {operators.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 6, md: 1.2 }}>
              <TextField select size="small" fullWidth label="دیرکرد" value={filters.is_overdue} onChange={(e) => changeFilter({ is_overdue: e.target.value })}>
                <MenuItem value="">همه</MenuItem>
                <MenuItem value="true">دیرکرد دارد</MenuItem>
                <MenuItem value="false">بدون دیرکرد</MenuItem>
              </TextField>
            </Grid>
            <Grid size={{ xs: 6, md: 1.4 }}>
              <Stack direction="row" gap={0.5} justifyContent="flex-end">
                {activeFilterCount > 0 && <Chip size="small" color="secondary" label={`${toFa(activeFilterCount)} فیلتر`} onDelete={resetFilters} />}
                <Tooltip title="پاک‌کردن فیلترها">
                  <IconButton size="small" onClick={resetFilters} aria-label="پاک‌کردن فیلترها"><FilterAltOff fontSize="small" /></IconButton>
                </Tooltip>
                <ToggleButtonGroup size="small" value={view} exclusive onChange={(_, v) => v && setView(v)}>
                  <ToggleButton value="queue">صف</ToggleButton>
                  <ToggleButton value="table">جدول</ToggleButton>
                </ToggleButtonGroup>
              </Stack>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {isError && <ErrorState message="خطا در دریافت آزمون‌ها" onRetry={() => refetch()} />}
      {isLoading && (
        <Card variant="outlined"><CardContent><Stack gap={1}><Skeleton variant="rounded" height={70} /></Stack></CardContent></Card>
      )}
      {!isLoading && !isError && items.length === 0 && (
        <Card variant="outlined"><CardContent><EmptyState title="آزمونی مطابق فیلتر نیست" description="فیلترها را تغییر دهید یا آزمون جدید ثبت کنید" /></CardContent></Card>
      )}

      {!isLoading && !isError && view === 'queue' && (
        <Stack gap={1.5}>
          {STATUS_SECTIONS.filter((s) => sections.some((x) => x.key === s.key)).map((sec) => {
            const tests = sections.find((x) => x.key === sec.key)?.tests ?? [];
            if (tests.length === 0) return null;
            return (
              <Card key={sec.key} variant="outlined">
                <CardContent sx={{ p: 1.5 }}>
                  <Stack direction="row" alignItems="center" gap={1} mb={1}>
                    <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: sec.color }} />
                    <Typography variant="subtitle1" fontWeight={700} color={sec.color}>{sec.label}</Typography>
                    <Chip size="small" label={toFa(tests.length)} sx={{ bgcolor: sec.color, color: '#fff' }} />
                  </Stack>
                  <Stack gap={0.5}>
                    {tests.map((t) => (
                      <TestRow key={t.id} t={t} onOpen={() => setDetailId(t.id)}
                        onApprove={() => approveMutation.mutate(t.id)} onReject={() => rejectMutation.mutate(t.id)} />
                    ))}
                  </Stack>
                </CardContent>
              </Card>
            );
          })}
        </Stack>
      )}

      {!isLoading && !isError && view === 'table' && (
        <Card variant="outlined">
          <CardContent>
            <Stack gap={0.5}>
              {items.map((t) => (
                <TestRow key={t.id} t={t} onOpen={() => setDetailId(t.id)}
                  onApprove={() => approveMutation.mutate(t.id)} onReject={() => rejectMutation.mutate(t.id)} />
              ))}
            </Stack>
            {items.length > 0 && (list?.count ?? 0) > 100 && (
              <Stack direction="row" justifyContent="center" alignItems="center" gap={1} mt={2}>
                <Button size="small" variant="outlined" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>قبلی</Button>
                <Typography variant="caption">صفحه {toFa(page)} از {toFa(totalPages)}</Typography>
                <Button size="small" variant="outlined" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>بعدی</Button>
              </Stack>
            )}
          </CardContent>
        </Card>
      )}

      <FormDrawer open={formOpen} title="ثبت آزمون جدید" onClose={() => setFormOpen(false)}>
        <TestExecutionForm record={null} onClose={() => setFormOpen(false)} />
      </FormDrawer>

      {detailId !== null && (
        <TestDetailDrawer
          testId={detailId}
          onClose={() => setDetailId(null)}
          onApprove={() => approveMutation.mutate(detailId)}
          onReject={() => rejectMutation.mutate(detailId)}
        />
      )}
    </Box>
  );
}

function TestRow({ t, onOpen, onApprove, onReject }: { t: TestExecution; onOpen: () => void; onApprove: () => void; onReject: () => void }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 1, py: 0.75, borderBottom: '1px solid', borderColor: 'divider', borderRadius: 1, flexWrap: 'wrap', cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' } }} onClick={onOpen}>
      <Box sx={{ flex: 1, minWidth: 200 }}>
        <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
          <Typography variant="body2" fontWeight={700}>{t.sample_code}</Typography>
          <StatusChip value={t.status} label={t.status_display ?? t.status} />
          {t.status === 'completed' && <StatusChip value={t.result_status} label={t.result_status_display ?? t.result_status} />}
          {isOverdue(t) && <Chip size="small" label="دیرکرد" sx={{ bgcolor: '#DC2626', color: '#fff' }} />}
        </Stack>
        <Typography variant="caption" color="text.secondary">
          {t.test_type_name} · {t.project_name ?? '—'} · {(t.member_names ?? []).join(', ') || '—'} · {(t.pour_names ?? []).join(', ') || '—'}
        </Typography>
      </Box>
      <Box sx={{ minWidth: 120, textAlign: 'right' }}>
        <Typography variant="caption" display="block">{formatJalali(t.start_time, true)}</Typography>
        <Typography variant="caption" color="text.secondary">{t.machine_name ?? '—'}</Typography>
      </Box>
      <Typography variant="body2" fontWeight={700} color={t.result !== null ? 'success.main' : 'text.disabled'} sx={{ minWidth: 70 }}>{t.result ?? '—'}</Typography>
      <Chip size="small" label={t.operator_username ?? '—'} variant="outlined" />
      {t.status === 'completed' && t.result_status === 'pending' && (
        <Stack direction="row" gap={0.5} onClick={(e) => e.stopPropagation()}>
          <Tooltip title="تأیید نتیجه">
            <IconButton size="small" color="success" onClick={onApprove} aria-label="تأیید نتیجه"><Check fontSize="small" /></IconButton>
          </Tooltip>
          <Tooltip title="رد نتیجه">
            <IconButton size="small" color="error" onClick={onReject} aria-label="رد نتیجه"><Close fontSize="small" /></IconButton>
          </Tooltip>
        </Stack>
      )}
    </Box>
  );
}

function TestDetailDrawer({ testId, onClose, onApprove, onReject }: { testId: number; onClose: () => void; onApprove: () => void; onReject: () => void }) {
  const { data: test, isLoading } = useQuery({
    queryKey: ['test-executions', testId],
    queryFn: () => testExecutionApi.get(testId),
    enabled: Boolean(testId),
  });
  return (
    <Drawer anchor="left" open onClose={onClose} sx={{ '& .MuiDrawer-paper': { width: { xs: '100%', sm: 520 } } }} aria-label="جزئیات آزمون">
      <Stack spacing={0} sx={{ height: '100%' }}>
        <Stack direction="row" alignItems="center" gap={1} sx={{ px: 3, py: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
          <Typography variant="h6" fontWeight={700} sx={{ flexGrow: 1 }}>
            {isLoading ? 'در حال بارگذاری...' : `${test?.sample_code ?? ''} — ${test?.test_type_name ?? ''}`}
          </Typography>
          <IconButton onClick={onClose} aria-label="بستن"><Close /></IconButton>
        </Stack>
        <Box sx={{ flexGrow: 1, overflowY: 'auto', p: 3 }}>
          {isLoading && <Stack gap={1}><Skeleton variant="rounded" height={80} /></Stack>}
          {!isLoading && test && (
            <Stack gap={2}>
              <Stack direction="row" gap={1} flexWrap="wrap">
                <StatusChip value={test.status} label={test.status_display ?? test.status} />
                <StatusChip value={test.result_status} label={test.result_status_display ?? test.result_status} />
                {isOverdue(test) && <Chip size="small" label="دیرکرد" sx={{ bgcolor: '#DC2626', color: '#fff' }} />}
              </Stack>
              <Divider />
              <InfoRow label="پروژه" value={test.project_name ?? '—'} />
              {test.project_id && (
                <Typography variant="body2" component={Link} to={`/projects/${test.project_id}`} sx={{ color: 'primary.main', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}>
                  باز کردن پروژه
                </Typography>
              )}
              <InfoRow label="نمونه" value={test.sample_code ?? '—'} />
              {(test.member_names ?? []).length > 0 && <InfoRow label="عضو سازه‌ای" value={(test.member_names ?? []).join('، ')} />}
              {(test.pour_names ?? []).length > 0 && <InfoRow label="ریزش" value={(test.pour_names ?? []).join('، ')} />}
              <InfoRow label="زمان شروع" value={formatJalali(test.start_time, true)} />
              <InfoRow label="زمان پایان" value={formatJalali(test.finish_time, true)} />
              <InfoRow label="دستگاه" value={test.machine_name ?? '—'} />
              <InfoRow label="اپراتور" value={test.operator_username ?? '—'} />
              <Stack direction="row" gap={2}>
                {test.temperature !== null && <InfoRow label="دما" value={`${String(test.temperature)} °C`} />}
                {test.humidity !== null && <InfoRow label="رطوبت" value={`${String(test.humidity)} %`} />}
              </Stack>
              <InfoRow label="نتیجه نهایی" value={test.result !== null ? String(test.result) : '—'} strong={test.result !== null} />
              <Divider />
              <Typography variant="subtitle2" fontWeight={700}>یادداشت</Typography>
              <Typography variant="body2">{test.notes || '—'}</Typography>
              <Divider />
              {test.status === 'completed' && test.result_status === 'pending' && (
                <Stack direction="row" gap={1}>
                  <Button variant="contained" color="success" startIcon={<Check />} onClick={onApprove} fullWidth>تأیید نتیجه</Button>
                  <Button variant="outlined" color="error" startIcon={<Close />} onClick={onReject} fullWidth>رد نتیجه</Button>
                </Stack>
              )}
            </Stack>
          )}
        </Box>
      </Stack>
    </Drawer>
  );
}

function InfoRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <Stack direction="row" justifyContent="space-between" sx={{ borderBottom: '1px dashed', borderColor: 'divider', pb: 0.5 }}>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
      <Typography variant="body2" fontWeight={strong ? 700 : 600}>{value}</Typography>
    </Stack>
  );
}