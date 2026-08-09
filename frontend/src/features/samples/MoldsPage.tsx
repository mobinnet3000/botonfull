import { useMemo, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  Grid,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Typography,
  InputAdornment,
  Select,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Collapse,
} from '@mui/material';
import {
  Search as SearchIcon,
  FilterAltOff,
  CheckCircle,
  Cancel,
  ArrowDropDown,
  Warning,
} from '@mui/icons-material';
import { moldApi, structuralMemberApi, pourSeriesApi } from '../../core/services/domain';
import { projectApi } from '../../core/services/projects';
import { usePageTitle } from '../../core/hooks/usePageTitle';
import { useSnackbar } from 'notistack';
import { getErrorMessage } from '../../core/api/client';
import { MoldDetailDrawer } from '../molds/MoldDetailDrawer';
import { formatJalali } from '../../core/utils/jalali';
import { StatusChip } from '../../shared/components/StatusChip';
import { EmptyState, ErrorState } from '../../shared/components/States';
import { KpiCard } from '../../shared/components/KpiCard';
import type { Mold, MoldGroups } from '../../core/types';

const STATUS_OPTIONS = [
  { value: 'pending', label: 'در انتظار' },
  { value: 'in_progress', label: 'در حال آزمون' },
  { value: 'completed', label: 'انجام شده' },
  { value: 'rejected', label: 'رد شده' },
];
const PRIORITY_OPTIONS = [
  { value: 'low', label: 'کم' },
  { value: 'medium', label: 'متوسط' },
  { value: 'high', label: 'زیاد' },
  { value: 'urgent', label: 'فوری' },
];

interface Filters {
  status: string;
  priority: string;
  project: string;
  member: string;
  pour: string;
  is_overdue: string;
  is_done: string;
  search: string;
  due_from: string;
  due_to: string;
}

const EMPTY_FILTERS: Filters = {
  status: '', priority: '', project: '', member: '', pour: '',
  is_overdue: '', is_done: '', search: '', due_from: '', due_to: '',
};

const QUEUE_SECTIONS: Record<keyof MoldGroups, { label: string; color: string; hint: string }> = {
  overdue: { label: 'دیرکرد', color: '#DC2626', hint: 'موعد گذشته و انجام نشده' },
  due_today: { label: 'موعد امروز', color: '#EA580C', hint: 'باید امروز انجام شود' },
  due_tomorrow: { label: 'موعد فردا', color: '#F59E0B', hint: '' },
  upcoming: { label: 'آینده', color: '#0284C7', hint: '' },
  completed: { label: 'تکمیل‌شده', color: '#16A34A', hint: 'نتیجه ثبت شده' },
  failed: { label: 'رد شده', color: '#7C3AED', hint: 'نتیجه رد شده' },
};

const toFa = (n: number | string) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

const QUEUE_KEYS = Object.keys(QUEUE_SECTIONS) as (keyof MoldGroups)[];

export default function MoldsPage() {
  usePageTitle('صف کار قالب‌ها');
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [view, setView] = useState<'queue' | 'table'>('queue');
  const [groupBy, setGroupBy] = useState<'none' | 'project' | 'member' | 'status'>('none');
  const [sortBy, setSortBy] = useState<'deadline' | 'age' | 'priority'>('deadline');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [moldId, setMoldId] = useState<number | null>(null);
  const [openSections, setOpenSections] = useState<Record<keyof MoldGroups, boolean>>({
    overdue: true, due_today: true, due_tomorrow: true, upcoming: false, completed: true, failed: true,
  });
  const parentRef = useRef<HTMLDivElement>(null);

  const applied = useMemo(() => {
    const p: Record<string, string> = {
      page_size: '100',
      ordering: sortBy === 'deadline' ? 'deadline' : sortBy === 'age' ? 'age_in_days' : '-priority',
    };
    if (filters.status) p.status = filters.status;
    if (filters.priority) p.priority = filters.priority;
    if (filters.project) p.project = filters.project;
    if (filters.member) p.member = filters.member;
    if (filters.pour) p.pour = filters.pour;
    if (filters.is_overdue) p.is_overdue = filters.is_overdue;
    if (filters.is_done) p.is_done = filters.is_done;
    if (filters.search) p.search = filters.search;
    if (filters.due_from) p.deadline_gte = filters.due_from;
    if (filters.due_to) p.deadline_lte = filters.due_to;
    return p;
  }, [filters, sortBy]);

  const { data: moldsData, isError, refetch } = useQuery({
    queryKey: ['molds', 'list', applied],
    queryFn: () => moldApi.list(applied),
    staleTime: 15_000,
  });
  const molds = useMemo(() => moldsData?.results ?? [], [moldsData]);

  const { data: queue } = useQuery({
    queryKey: ['molds', 'groups', applied],
    queryFn: () => moldApi.groups(applied),
    enabled: view === 'queue',
    staleTime: 15_000,
  });

  const { data: projectsData } = useQuery({ queryKey: ['projects-for-filter'], queryFn: () => projectApi.list({ page_size: 200 }), staleTime: 60_000 });
  const projects = projectsData?.results ?? [];

  const { data: membersData } = useQuery({
    queryKey: ['members-for-filter', filters.project],
    queryFn: () => structuralMemberApi.list({ page_size: 300, ...(filters.project ? { project: filters.project } : {}) }),
    enabled: Boolean(filters.project),
    staleTime: 30_000,
  });
  const members = membersData?.results ?? [];

  const { data: poursData } = useQuery({
    queryKey: ['pours-for-filter', filters.member],
    queryFn: () => pourSeriesApi.list({ page_size: 300, ...(filters.member ? { structural_member: filters.member } : {}) }),
    enabled: Boolean(filters.member),
    staleTime: 30_000,
  });
  const pours = poursData?.results ?? [];

  const technicians = useMemo(() => {
    const m = new Map<string, number>();
    for (const x of molds) {
      if (x.technician && x.technician_username) m.set(x.technician_username, x.technician);
    }
    return [...m.entries()].map(([label, value]) => ({ value: String(value), label }));
  }, [molds]);

  const rowVirtualizer = useVirtualizer({
    count: molds.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 66,
    overscan: 10,
  });

  const set = (k: keyof Filters, v: string) => setFilters((f) => ({ ...f, [k]: v }));

  const resetFilters = () => setFilters(EMPTY_FILTERS);

  const groups = useMemo(() => {
    if (groupBy === 'none' || view === 'queue') return [{ key: 'همه قالب‌ها', items: molds }];
    const g = new Map<string, Mold[]>();
    for (const m of molds) {
      const key = groupBy === 'project' ? m.project_name ?? 'بدون پروژه' : groupBy === 'member' ? m.member_name ?? 'بدون عضو' : m.status_display ?? m.status;
      g.set(key, [...(g.get(key) ?? []), m]);
    }
    return [...g.entries()].map(([key, items]) => ({ key, items }));
  }, [molds, groupBy, view]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['molds'] });
    qc.invalidateQueries({ queryKey: ['calendar'] });
  };

  const bulkMutation = useMutation({
    mutationFn: ({ ids, status }: { ids: number[]; status?: string }) => moldApi.bulkUpdate({ ids, ...(status ? { status } : {}) }),
    onSuccess: () => {
      enqueueSnackbar('قالب‌ها به‌روزرسانی شدند', { variant: 'success' });
      setSelected(new Set());
      invalidate();
    },
    onError: (e) => enqueueSnackbar(getErrorMessage(e), { variant: 'error' }),
  });

  const assignMutation = useMutation({
    mutationFn: ({ ids, technician }: { ids: number[]; technician: number }) => moldApi.assign({ ids, technician }),
    onSuccess: () => {
      enqueueSnackbar('تکنسین تعیین شد', { variant: 'success' });
      setSelected(new Set());
      invalidate();
    },
    onError: (e) => enqueueSnackbar(getErrorMessage(e), { variant: 'error' }),
  });

  const toggle = (id: number) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const toggleAll = () => {
    if (selected.size === molds.length) setSelected(new Set());
    else setSelected(new Set(molds.map((m) => m.id)));
  };

  const activeFilterCount = Object.entries(filters).filter(([, v]) => v !== '').length;

  const queueKeys = QUEUE_KEYS;

  return (
    <Box className="fadeIn">
      <Stack direction="row" alignItems="center" gap={1} mb={2} flexWrap="wrap">
        <Typography variant="h5" fontWeight={700} sx={{ flexGrow: 1 }}>
          صف کار قالب‌ها
        </Typography>
        <ToggleButtonGroup size="small" value={view} exclusive onChange={(_, v) => v && setView(v)}>
          <ToggleButton value="queue" aria-label="صف کار">صف کار</ToggleButton>
          <ToggleButton value="table" aria-label="جدول قالب‌ها">جدول</ToggleButton>
        </ToggleButtonGroup>
        <Chip label={`${toFa(moldsData?.count ?? molds.length)} قالب`} color="primary" />
        {selected.size > 0 && <Chip label={`${toFa(selected.size)} انتخاب`} color="secondary" onDelete={() => setSelected(new Set())} />}
      </Stack>

      {view === 'queue' && queue && (
        <Grid container spacing={2} mb={2}>
          {queueKeys.slice(0, 2).map((k) => (
            <Grid key={k} size={{ xs: 6, md: 2.4 }}>
              <KpiCard title={QUEUE_SECTIONS[k].label} value={toFa(queue[k].count)} color={QUEUE_SECTIONS[k].color} icon={k === 'overdue' ? <Warning /> : k === 'due_today' ? <CheckCircle /> : undefined} />
            </Grid>
          ))}
          <Grid size={{ xs: 6, md: 2.4 }}>
            <KpiCard title="آینده" value={toFa(queue.upcoming.count)} color="#0284C7" />
          </Grid>
          <Grid size={{ xs: 6, md: 2.4 }}>
            <KpiCard title="تکمیل‌شده" value={toFa(queue.completed.count)} color="#16A34A" />
          </Grid>
          <Grid size={{ xs: 6, md: 2.4 }}>
            <KpiCard title="رد شده" value={toFa(queue.failed.count)} color="#7C3AED" />
          </Grid>
        </Grid>
      )}

      <Card variant="outlined" sx={{ mb: 2 }}>
        <CardContent>
          <Grid container spacing={1.5} alignItems="center">
            <Grid size={{ xs: 12, md: 3 }}>
              <TextField size="small" fullWidth placeholder="جستجو: مشخصه، پروژه، عضو، ریز..."
                value={filters.search}
                onChange={(e) => set('search', e.target.value)}
                slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }} />
            </Grid>
            <Grid size={{ xs: 6, md: 1.4 }}>
              <TextField select size="small" fullWidth label="وضعیت" value={filters.status} onChange={(e) => set('status', e.target.value)}>
                <MenuItem value="">همه</MenuItem>
                {STATUS_OPTIONS.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 6, md: 1.4 }}>
              <TextField select size="small" fullWidth label="اولویت" value={filters.priority} onChange={(e) => set('priority', e.target.value)}>
                <MenuItem value="">همه</MenuItem>
                {PRIORITY_OPTIONS.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 6, md: 1.8 }}>
              <TextField select size="small" fullWidth label="پروژه" value={filters.project} onChange={(e) => { set('project', e.target.value); set('member', ''); set('pour', ''); }}>
                <MenuItem value="">همه</MenuItem>
                {projects.map((p) => <MenuItem key={p.id} value={String(p.id)}>{p.project_name}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 6, md: 1.8 }}>
              <TextField select size="small" fullWidth label="عضو" value={filters.member} onChange={(e) => { set('member', e.target.value); set('pour', ''); }}>
                <MenuItem value="">همه</MenuItem>
                {members.map((m) => <MenuItem key={m.id} value={String(m.id)}>{m.name}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 6, md: 1.8 }}>
              <TextField select size="small" fullWidth label="ریز" value={filters.pour} onChange={(e) => set('pour', e.target.value)}>
                <MenuItem value="">همه</MenuItem>
                {pours.map((p) => <MenuItem key={p.id} value={String(p.id)}>{p.name}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 6, md: 1.2 }}>
              <TextField select size="small" fullWidth label="دیرکرد" value={filters.is_overdue} onChange={(e) => set('is_overdue', e.target.value)}>
                <MenuItem value="">همه</MenuItem>
                <MenuItem value="true">دارد</MenuItem>
                <MenuItem value="false">ندارد</MenuItem>
              </TextField>
            </Grid>
            <Grid size={{ xs: 6, md: 1.2 }}>
              <TextField select size="small" fullWidth label="آزمایش" value={filters.is_done} onChange={(e) => set('is_done', e.target.value)}>
                <MenuItem value="">همه</MenuItem>
                <MenuItem value="true">انجام شده</MenuItem>
                <MenuItem value="false">انجام نشده</MenuItem>
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, md: 3.4 }}>
              <Stack direction="row" gap={1} alignItems="center" justifyContent="flex-end">
                {activeFilterCount > 0 && <Chip size="small" color="secondary" label={`${toFa(activeFilterCount)} فیلتر`} onDelete={resetFilters} />}
                <Tooltip title="پاک‌کردن فیلترها">
                  <IconButton size="small" onClick={resetFilters} aria-label="پاک‌کردن فیلترها">
                    <FilterAltOff fontSize="small" />
                  </IconButton>
                </Tooltip>
                {view === 'table' && (
                  <>
                    <TextField select size="small" label="گروه‌بندی" value={groupBy} onChange={(e) => setGroupBy(e.target.value as typeof groupBy)} sx={{ minWidth: 110 }}>
                      <MenuItem value="none">بدون گروه</MenuItem>
                      <MenuItem value="project">پروژه</MenuItem>
                      <MenuItem value="member">عضو</MenuItem>
                      <MenuItem value="status">وضعیت</MenuItem>
                    </TextField>
                    <TextField select size="small" label="مرتب‌سازی" value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} sx={{ minWidth: 100 }}>
                      <MenuItem value="deadline">موعد</MenuItem>
                      <MenuItem value="age">سن</MenuItem>
                      <MenuItem value="priority">اولویت</MenuItem>
                    </TextField>
                  </>
                )}
              </Stack>
            </Grid>
          </Grid>
          {view === 'table' && (
            <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap" mt={1.5}>
              <Checkbox size="small" checked={selected.size > 0 && selected.size === molds.length} indeterminate={selected.size > 0 && selected.size < molds.length} onChange={toggleAll} />
              <Typography variant="caption">انتخاب همه</Typography>
              <Select size="small" value="" displayEmpty disabled={selected.size === 0} onChange={(e) => e.target.value && bulkMutation.mutate({ ids: [...selected], status: e.target.value })} sx={{ minWidth: 150 }}>
                <MenuItem disabled value=""><em>وضعیت گروهی...</em></MenuItem>
                {STATUS_OPTIONS.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
              </Select>
              <Select size="small" value="" displayEmpty disabled={selected.size === 0} onChange={(e) => { const v = e.target.value; if (v) assignMutation.mutate({ ids: [...selected], technician: Number(v) }); }} sx={{ minWidth: 160 }}>
                <MenuItem disabled value=""><em>تعیین تکنسین...</em></MenuItem>
                {technicians.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
              </Select>
            </Stack>
          )}
        </CardContent>
      </Card>

      {isError && <ErrorState message="خطا در دریافت قالب‌ها" onRetry={() => refetch()} />}

      {view === 'queue' && !isError && (
        queue && queueKeys.map((key) => {
          const section = queue[key];
          return (
            <Card key={key} variant="outlined" sx={{ mb: 1.5 }}>
              <CardContent sx={{ p: 2 }}>
                <Stack direction="row" alignItems="center" gap={1}
                  onClick={() => setOpenSections((s) => ({ ...s, [key]: !s[key] }))}
                  sx={{ cursor: 'pointer' }}>
                  <ArrowDropDown sx={{ transform: openSections[key] ? 'none' : 'rotate(-90deg)', color: QUEUE_SECTIONS[key].color }} />
                  <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: QUEUE_SECTIONS[key].color }} />
                  <Typography variant="subtitle1" fontWeight={700} color={QUEUE_SECTIONS[key].color}>
                    {QUEUE_SECTIONS[key].label}
                  </Typography>
                  <Chip size="small" label={toFa(section.count)} sx={{ bgcolor: QUEUE_SECTIONS[key].color, color: '#fff' }} />
                  {section.count > 50 && <Typography variant="caption" color="text.secondary">نمایش ۵۰ مورد از {toFa(section.count)}</Typography>}
                  {QUEUE_SECTIONS[key].hint && <Typography variant="caption" color="text.disabled" sx={{ display: { xs: 'none', sm: 'inline' } }}>{QUEUE_SECTIONS[key].hint}</Typography>}
                </Stack>
                <Collapse in={openSections[key]}>
                  {section.count === 0 ? (
                    <Typography variant="caption" color="text.disabled" sx={{ py: 1, display: 'block' }}>
                      قالبِ {QUEUE_SECTIONS[key].label} ندارید
                    </Typography>
                  ) : (
                    <Stack gap={0.5} mt={1}>
                      {section.items.map((m) => (
                        <QueueRow key={m.id} m={m} onOpen={() => setMoldId(m.id)} onComplete={() => bulkMutation.mutate({ ids: [m.id], status: 'completed' })}
                          onReject={() => bulkMutation.mutate({ ids: [m.id], status: 'rejected' })} />
                      ))}
                    </Stack>
                  )}
                </Collapse>
              </CardContent>
            </Card>
          );
        }) ||
        null
      )}

      {view === 'table' && !isError && molds.length === 0 && (
        <Card variant="outlined"><CardContent><EmptyState title="قالبی یافت نشد" description="فیلترها را تغییر دهید" /></CardContent></Card>
      )}

      {view === 'table' && !isError && groups.map((group) => (
        <Card key={group.key} variant="outlined" sx={{ mb: 2 }}>
          <CardContent>
            <Typography variant="subtitle2" fontWeight={700} mb={1}>
              {group.key} ({toFa(group.items.length)})
            </Typography>
            {groupBy === 'none' ? (
              <Box ref={parentRef} sx={{ height: Math.min(group.items.length * 66, 520), overflowY: 'auto' }}>
                <Box sx={{ height: rowVirtualizer.getTotalSize(), position: 'relative' }}>
                  {rowVirtualizer.getVirtualItems().map((vi) => {
                    const m = group.items[vi.index];
                    if (!m) return null;
                    return <MoldRow key={m.id} m={m} selected={selected.has(m.id)} onToggle={() => toggle(m.id)} onOpen={() => setMoldId(m.id)} onComplete={() => bulkMutation.mutate({ ids: [m.id], status: 'completed' })} />;
                  })}
                </Box>
              </Box>
            ) : (
              <Stack gap={0.5}>
                {group.items.map((m) => (
                  <MoldRow key={m.id} m={m} selected={selected.has(m.id)} onToggle={() => toggle(m.id)} onOpen={() => setMoldId(m.id)} onComplete={() => bulkMutation.mutate({ ids: [m.id], status: 'completed' })} />
                ))}
              </Stack>
            )}
          </CardContent>
        </Card>
      ))}

      {moldId !== null && (
        <MoldDetailDrawer moldId={moldId} onClose={() => setMoldId(null)} onSaved={() => invalidate()} />
      )}
    </Box>
  );
}

function QueueRow({ m, onOpen, onComplete, onReject }: { m: Mold; onOpen: () => void; onComplete: () => void; onReject: () => void }) {
  return (
    <Box sx={{
      display: 'flex', alignItems: 'center', gap: 1, px: 1, py: 0.75,
      borderBottom: '1px solid', borderColor: 'divider', borderRadius: 1,
      '&:hover': { bgcolor: 'action.hover' }, flexWrap: 'wrap',
    }}>
      <Chip size="small" label={m.sample_identifier} color="primary" variant="outlined" onClick={onOpen} sx={{ cursor: 'pointer', minWidth: 110 }} />
      <Stack sx={{ flex: 1, minWidth: 180 }}>
        <Typography variant="caption" fontWeight={600} noWrap>
          {m.project_name ?? '—'} / {m.member_name ?? '—'} / {m.pour_name ?? '—'}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          سن {toFa(m.age_in_days)} روزه · موعد {formatJalali(m.deadline)} · {m.technician_username ?? 'بدون تکنسین'}
        </Typography>
      </Stack>
      <StatusChip value={m.status} label={m.status_display ?? m.status} />
      <Chip size="small" label={`${m.remaining_days === 0 ? 'امروز' : m.is_overdue ? `دیرکرد ${toFa(Math.abs(m.remaining_days ?? 0))}` : `${toFa(m.remaining_days ?? 0)} روز مانده`}`}
        sx={m.is_overdue ? { bgcolor: '#DC2626', color: '#fff' } : m.remaining_days === 0 ? { bgcolor: '#EA580C', color: '#fff' } : { bgcolor: '#0284C7', color: '#fff' }} />
      {!m.is_done && (m.breaking_load ? (
        <Chip size="small" label={`بار ${m.breaking_load}`} color="success" variant="outlined" />
      ) : (
        <Stack direction="row" gap={0.5}>
          <Tooltip title="علامت‌گذاری کامل بدون ثبت بار">
            <IconButton size="small" color="success" onClick={() => { if (window.confirm('این قالب کامل علامت‌گذاری شود؟')) onComplete(); }} aria-label="علامت‌گذاری کامل">
              <CheckCircle fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="رد قالب">
            <IconButton size="small" color="error" onClick={() => { if (window.confirm('این قالب رد شود؟')) onReject(); }} aria-label="رد قالب">
              <Cancel fontSize="small" />
            </IconButton>
          </Tooltip>
        </Stack>
      ))}
    </Box>
  );
}

function MoldRow({ m, selected, onToggle, onOpen, onComplete }: { m: Mold; selected: boolean; onToggle: () => void; onOpen: () => void; onComplete: () => void }) {
  return (
    <Box
      sx={{
        display: 'flex', alignItems: 'center', gap: 1, px: 1, py: 0.75,
        borderBottom: '1px solid', borderColor: 'divider', borderRadius: 1,
        '&:hover': { bgcolor: 'action.hover' }, flexWrap: 'wrap',
      }}
    >
      <Checkbox size="small" checked={selected} onChange={onToggle} />
      <Chip size="small" label={m.sample_identifier} color="primary" variant="outlined" onClick={onOpen} sx={{ cursor: 'pointer', minWidth: 110 }} />
      <Typography variant="caption" color="text.secondary" sx={{ flex: 1, minWidth: 160 }}>
        {m.project_name ?? '—'} / {m.member_name ?? '—'} / {m.pour_name ?? '—'}
      </Typography>
      <Chip size="small" label={`${m.age_in_days} روزه`} variant="outlined" />
      <Box sx={{ minWidth: 110 }}><StatusChip value={m.status} label={m.status_display ?? m.status} /></Box>
      <Typography variant="caption" sx={{ minWidth: 85 }}>{m.is_done ? 'انجام شد' : formatJalali(m.deadline)}</Typography>
      <Typography variant="caption" fontWeight={700} sx={{ minWidth: 80 }} color={m.is_overdue ? 'error.main' : 'text.secondary'}>
        {m.is_done ? '—' : m.is_overdue ? `دیر ${Math.abs(m.remaining_days ?? 0)}` : m.remaining_days === 0 ? 'امروز' : `${m.remaining_days} روز`}
      </Typography>
      <Typography variant="caption" sx={{ minWidth: 80 }}>{m.technician_username ?? '—'}</Typography>
      <Typography variant="caption" fontWeight={700} color={m.breaking_load ? 'success.main' : 'text.disabled'} sx={{ minWidth: 60 }}>
        {m.breaking_load ?? '—'}
      </Typography>
      <Button size="small" variant="outlined" onClick={onOpen}>نتیجه</Button>
      {!m.is_done && (
        <IconButton size="small" color="success" aria-label="علامت‌گذاری کامل"
          onClick={() => { if (window.confirm('این قالب کامل علامت‌گذاری شود؟')) onComplete(); }}>
          <CheckCircle fontSize="small" />
        </IconButton>
      )}
    </Box>
  );
}