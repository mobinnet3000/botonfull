import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  Drawer,
  Grid,
  IconButton,
  MenuItem,
  Skeleton,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
  TextField,
} from '@mui/material';
import {
  EventBusy,
  Today,
  EventAvailable,
  Schedule,
  Science,
  Warning,
  NavigateBefore,
  NavigateNext,
  Close,
  FilterAltOff,
  Sync,
} from '@mui/icons-material';
import dayjs, { type Dayjs } from 'dayjs';
import { calendarApi } from '../../core/services/calendar';
import { projectApi } from '../../core/services/projects';
import { structuralMemberApi, pourSeriesApi } from '../../core/services/domain';
import { usePageTitle } from '../../core/hooks/usePageTitle';
import { KpiCard } from '../../shared/components/KpiCard';
import { StatusChip } from '../../shared/components/StatusChip';
import { MoldDetailDrawer } from '../molds/MoldDetailDrawer';
import {
  toJalali,
  toGregorian,
  formatJalali,
  jalaliMonthLabel,
  jalaliDayLabel,
  JALALI_WEEKDAYS,
  toJalaliDate,
} from '../../core/utils/jalali';
import type { Mold } from '../../core/types';

type View = 'month' | 'week' | 'agenda';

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
  project: string;
  member: string;
  pour: string;
  status: string;
  priority: string;
  technician: string;
}

const EMPTY_FILTERS: Filters = { project: '', member: '', pour: '', status: '', priority: '', technician: '' };

const LEGEND = [
  { color: '#DC2626', label: 'دیرکرد' },
  { color: '#EA580C', label: 'موعد امروز' },
  { color: '#0284C7', label: 'در انتظار' },
  { color: '#16A34A', label: 'انجام شده' },
  { color: '#7C3AED', label: 'رد شده' },
];

const toFa = (n: number | string) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

export default function CalendarPage() {
  usePageTitle('تقویم کاری آزمایشگاه');
  const [view, setView] = useState<View>('month');
  const [cursor, setCursor] = useState<Dayjs>(dayjs());
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [moldId, setMoldId] = useState<number | null>(null);

  const activeFilterCount =
    (filters.project ? 1 : 0) + (filters.member ? 1 : 0) + (filters.pour ? 1 : 0) +
    (filters.status ? 1 : 0) + (filters.priority ? 1 : 0) + (filters.technician ? 1 : 0);

  const serverParams = useMemo(() => {
    const p: Record<string, string> = {};
    if (filters.project) p.project = filters.project;
    if (filters.member) p.member = filters.member;
    if (filters.pour) p.pour = filters.pour;
    if (filters.status) p.status = filters.status;
    if (filters.priority) p.priority = filters.priority;
    if (filters.technician) p.technician = filters.technician;
    return p;
  }, [filters]);

  const { data: schedule, isLoading, isError, refetch } = useQuery({
    queryKey: ['calendar', 'schedule', cursor.format('YYYY-MM'), serverParams],
    queryFn: () => {
      const from = cursor.subtract(10, 'day').format('YYYY-MM-DD');
      const to = cursor.add(40, 'day').format('YYYY-MM-DD');
      return calendarApi.schedule({ from, to, ...serverParams });
    },
    staleTime: 20_000,
  });

  const molds = useMemo(() => schedule?.molds ?? [], [schedule]);
  const stats = schedule?.stats;

  const { data: projectsData } = useQuery({ queryKey: ['projects-for-calendar'], queryFn: () => projectApi.list({ page_size: 200 }), staleTime: 60_000 });
  const projects = projectsData?.results ?? [];

  const { data: membersData } = useQuery({
    queryKey: ['members-for-calendar', filters.project],
    queryFn: () => structuralMemberApi.list({ page_size: 300, ...(filters.project ? { project: filters.project } : {}) }),
    enabled: Boolean(filters.project),
    staleTime: 30_000,
  });
  const members = membersData?.results ?? [];

  const { data: poursData } = useQuery({
    queryKey: ['pours-for-calendar', filters.member],
    queryFn: () => pourSeriesApi.list({ page_size: 300, ...(filters.member ? { structural_member: filters.member } : {}) }),
    enabled: Boolean(filters.member),
    staleTime: 30_000,
  });
  const pours = poursData?.results ?? [];

  const technicians = useMemo(() => {
    const seen = new Map<number, string>();
    for (const m of molds) {
      if (m.technician && m.technician_username) seen.set(m.technician, m.technician_username);
    }
    return [...seen.entries()].map(([value, label]) => ({ value: String(value), label }));
  }, [molds]);

  const gridDays = useMemo(() => {
    if (view === 'month') {
      const [jy, jm] = toJalali(cursor.year(), cursor.month() + 1, cursor.date());
      const [gy, gm, gd] = toGregorian(jy, jm, 1);
      const monthStart = dayjs(new Date(gy, gm - 1, gd));
      const offset = (monthStart.day() + 1) % 7;
      const start = monthStart.subtract(offset, 'day');
      return Array.from({ length: 42 }, (_, i) => start.add(i, 'day'));
    }
    if (view === 'week') {
      const offset = (cursor.day() + 1) % 7;
      const start = cursor.subtract(offset, 'day');
      return Array.from({ length: 7 }, (_, i) => start.add(i, 'day'));
    }
    return [] as Dayjs[];
  }, [view, cursor]);

  const cursorJalaliMonth = useMemo(() => {
    const [jy, jm] = toJalali(cursor.year(), cursor.month() + 1, cursor.date());
    return `${jy}/${jm}`;
  }, [cursor]);

  const navigate = (dir: 1 | -1) => {
    const [jy, jm] = toJalali(cursor.year(), cursor.month() + 1, cursor.date());
    let nextM = jm + dir;
    let nextY = jy;
    if (nextM < 1) { nextM = 12; nextY -= 1; }
    if (nextM > 12) { nextM = 1; nextY += 1; }
    const [gy, gm, gd] = toGregorian(nextY, nextM, 1);
    setCursor(dayjs(new Date(gy, gm - 1, Math.min(gd, 28))));
  };

  const jumpToMonth = (jm: number, jy: number) => {
    const [gy, gm, gd] = toGregorian(jy, jm, 1);
    setCursor(dayjs(new Date(gy, gm - 1, Math.min(gd, 28))));
  };

  const dayKey = (d: Dayjs) => d.format('YYYY-MM-DD');
  const isToday = (d: Dayjs) => dayKey(d) === dayjs().format('YYYY-MM-DD');

  const moldsOfDay = (key: string) => molds.filter((m) => dayjs(m.deadline).format('YYYY-MM-DD') === key);

  const dayCounts = (key: string) => {
    const c = { overdue: 0, today: 0, urgent: 0, pending: 0, completed: 0, rejected: 0 };
    for (const m of moldsOfDay(key)) {
      if (m.is_done) c[m.status === 'rejected' ? 'rejected' : 'completed'] += 1;
      else if (m.is_overdue) c.overdue += 1;
      else if (dayKey(dayjs(m.deadline)) === dayjs().format('YYYY-MM-DD')) c.today += 1;
      else c.pending += 1;
      if (m.priority === 'urgent' && !m.is_done) c.urgent += 1;
    }
    return c;
  };

  const upcoming = useMemo(
    () =>
      molds
        .filter((m) => !m.is_done && !m.is_overdue)
        .sort((a, b) => Number(new Date(a.deadline)) - Number(new Date(b.deadline)))
        .slice(0, 8),
    [molds],
  );

  const overdueMolds = useMemo(() => molds.filter((m) => m.is_overdue).slice(0, 6), [molds]);

  const selectedCounts = selectedDay ? dayCounts(selectedDay) : null;
  const selectedMolds = selectedDay ? moldsOfDay(selectedDay) : [];

  const monthDay = toJalaliDate(cursor);

  return (
    <Box className="fadeIn">
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2} flexWrap="wrap" gap={1}>
        <Typography variant="h5" fontWeight={700}>
          تقویم کاری آزمایشگاه
        </Typography>
        <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
          <ToggleButtonGroup size="small" value={view} exclusive onChange={(_, v) => v && setView(v)}>
            <ToggleButton value="month">ماه</ToggleButton>
            <ToggleButton value="week">هفته</ToggleButton>
            <ToggleButton value="agenda">لیست</ToggleButton>
          </ToggleButtonGroup>
        </Stack>
      </Stack>

      <Card variant="outlined" sx={{ mb: 2 }}>
        <CardContent sx={{ p: 2 }}>
          <Grid container spacing={1} alignItems="center">
            <Grid size={{ xs: 6, md: 2 }}>
              <TextField select size="small" fullWidth label="پروژه" value={filters.project}
                onChange={(e) => setFilters((f) => ({ ...f, project: e.target.value, member: '', pour: '' }))}>
                <MenuItem value="">همه</MenuItem>
                {projects.map((p) => <MenuItem key={p.id} value={String(p.id)}>{p.project_name}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 6, md: 2 }}>
              <TextField select size="small" fullWidth label="عضو سازه‌ای" value={filters.member} disabled={!filters.project}
                onChange={(e) => setFilters((f) => ({ ...f, member: e.target.value, pour: '' }))}>
                <MenuItem value="">همه</MenuItem>
                {members.map((m) => <MenuItem key={m.id} value={String(m.id)}>{m.name}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 6, md: 2 }}>
              <TextField select size="small" fullWidth label="ریز بتن" value={filters.pour} disabled={!filters.member}
                onChange={(e) => setFilters((f) => ({ ...f, pour: e.target.value }))}>
                <MenuItem value="">همه</MenuItem>
                {pours.map((p) => <MenuItem key={p.id} value={String(p.id)}>{p.name}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 6, md: 1.5 }}>
              <TextField select size="small" fullWidth label="وضعیت" value={filters.status}
                onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}>
                <MenuItem value="">همه</MenuItem>
                {STATUS_OPTIONS.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 6, md: 1.5 }}>
              <TextField select size="small" fullWidth label="اولویت" value={filters.priority}
                onChange={(e) => setFilters((f) => ({ ...f, priority: e.target.value }))}>
                <MenuItem value="">همه</MenuItem>
                {PRIORITY_OPTIONS.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 6, md: 1.5 }}>
              <TextField select size="small" fullWidth label="تکنسین" value={filters.technician}
                onChange={(e) => setFilters((f) => ({ ...f, technician: e.target.value }))}>
                <MenuItem value="">همه</MenuItem>
                {technicians.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 6, md: 1.5 }}>
              <Stack direction="row" gap={0.5} justifyContent="flex-end">
                {activeFilterCount > 0 && (
                  <Chip size="small" color="secondary" label={`${toFa(activeFilterCount)} فیلتر`} onDelete={() => setFilters(EMPTY_FILTERS)} />
                )}
                <Tooltip title="بازنشانی فیلترها">
                  <IconButton size="small" onClick={() => setFilters(EMPTY_FILTERS)} aria-label="بازنشانی فیلترها">
                    <FilterAltOff fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title="به‌روزرسانی">
                  <IconButton size="small" onClick={() => refetch()} aria-label="به‌روزرسانی">
                    <Sync fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Stack>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      <Grid container spacing={2} mb={2}>
        <Grid size={{ xs: 6, sm: 4, md: 2 }}>
          <KpiCard title="دیرکرد" value={stats?.overdue ?? 0} icon={<EventBusy />} color="#DC2626"
            onClick={() => setSelectedDay(dayjs().format('YYYY-MM-DD'))} />
        </Grid>
        <Grid size={{ xs: 6, sm: 4, md: 2 }}>
          <KpiCard title="امروز" value={stats?.today ?? 0} icon={<Today />} color="#EA580C" onClick={() => setSelectedDay(dayjs().format('YYYY-MM-DD'))} />
        </Grid>
        <Grid size={{ xs: 6, sm: 4, md: 2 }}>
          <KpiCard title="در انتظار" value={stats?.pending ?? 0} icon={<Schedule />} color="#0284C7" />
        </Grid>
        <Grid size={{ xs: 6, sm: 4, md: 2 }}>
          <KpiCard title="انجام شده" value={stats?.completed ?? 0} icon={<EventAvailable />} color="#16A34A" />
        </Grid>
        <Grid size={{ xs: 6, sm: 4, md: 2 }}>
          <KpiCard title="رد شده" value={stats?.rejected ?? 0} icon={<Science />} color="#7C3AED" />
        </Grid>
        <Grid size={{ xs: 6, sm: 4, md: 2 }}>
          <KpiCard title="فوری" value={stats?.urgent ?? 0} icon={<Warning />} color="#B91C1C" />
        </Grid>
      </Grid>

      <Card variant="outlined" sx={{ mb: 2 }}>
        <CardContent>
          <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap" mb={1.5}>
            <IconButton size="small" onClick={() => navigate(-1)} aria-label="ماه قبل">
              <NavigateNext />
            </IconButton>
            <Stack direction="row" alignItems="center" gap={0.5}>
              <TextField
                select
                size="small"
                variant="standard"
                value={monthDay ? monthDay.jm : 1}
                onChange={(e) => monthDay && jumpToMonth(Number(e.target.value), monthDay.jy)}
                sx={{ minWidth: 108 }}
                inputProps={{ 'aria-label': 'انتخاب ماه' }}
              >
                {Array.from({ length: 12 }, (_, i) => (
                  <MenuItem key={i + 1} value={i + 1}>
                    {['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'][i]}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                select
                size="small"
                variant="standard"
                value={monthDay ? monthDay.jy : 1405}
                onChange={(e) => monthDay && jumpToMonth(monthDay.jm, Number(e.target.value))}
                sx={{ minWidth: 84 }}
                inputProps={{ 'aria-label': 'انتخاب سال' }}
              >
                {Array.from({ length: 31 }, (_, i) => 1390 + i).map((y) => (
                  <MenuItem key={y} value={y}>{toFa(y)}</MenuItem>
                ))}
              </TextField>
            </Stack>
            <Button size="small" variant="outlined" onClick={() => setCursor(dayjs())}>
              امروز
            </Button>
            <IconButton size="small" onClick={() => navigate(1)} aria-label="ماه بعد">
              <NavigateBefore />
            </IconButton>
            <Box sx={{ flexGrow: 1 }} />
            {view !== 'agenda' && (
              <Typography variant="subtitle1" fontWeight={800} sx={{ fontSize: 18 }}>
                {jalaliMonthLabel(cursor)}
              </Typography>
            )}
          </Stack>

          <Stack direction="row" flexWrap="wrap" gap={1} mb={1.5}>
            {LEGEND.map((l) => (
              <Stack key={l.label} direction="row" alignItems="center" gap={0.5}>
                <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: l.color }} />
                <Typography variant="caption" color="text.secondary">{l.label}</Typography>
              </Stack>
            ))}
          </Stack>
          <Divider sx={{ mb: 1.5 }} />

          {isLoading && (
            <Stack gap={1}>
              <Skeleton variant="rounded" height={420} />
            </Stack>
          )}
          {isError && (
            <Stack alignItems="center" gap={1} py={6}>
              <Typography color="error">خطا در بارگذاری تقویم</Typography>
              <Button variant="outlined" size="small" onClick={() => refetch()}>تلاش دوباره</Button>
            </Stack>
          )}
          {!isLoading && !isError && view === 'agenda' && (
            <AgendaList molds={molds} onOpen={(id) => setMoldId(id)} onDay={(key) => setSelectedDay(key)} />
          )}
          {!isLoading && !isError && view !== 'agenda' && (
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 0.5 }} role="grid" aria-label="تقویم ماهانه">
              {JALALI_WEEKDAYS.map((d, i) => (
                <Box key={d} sx={{ p: 1, textAlign: 'center', fontWeight: 700, color: i === 6 ? 'error.main' : 'text.secondary', fontSize: 13 }}>
                  {d}
                </Box>
              ))}
              {gridDays.map((d) => {
                const key = dayKey(d);
                const counts = dayCounts(key);
                const [jy, jm, jd] = toJalali(d.year(), d.month() + 1, d.date());
                const inMonth = `${jy}/${jm}` === cursorJalaliMonth;
                const urgent = counts.urgent > 0;
                return (
                  <Box
                    key={key}
                    role="gridcell"
                    tabIndex={0}
                    aria-label={jalaliDayLabel(d, true)}
                    onClick={() => setSelectedDay(key)}
                    onKeyDown={(e) => e.key === 'Enter' && setSelectedDay(key)}
                    sx={{
                      minHeight: 96,
                      border: isToday(d) ? '2px solid' : '1px solid',
                      borderColor: isToday(d) ? 'primary.main' : 'divider',
                      borderRadius: 1.5,
                      p: 0.75,
                      opacity: inMonth ? 1 : 0.35,
                      cursor: 'pointer',
                      outline: 'none',
                      bgcolor: urgent ? 'rgba(185, 28, 28, 0.06)' : 'transparent',
                      '&:hover': { bgcolor: 'action.hover' },
                      '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' },
                    }}
                  >
                    <Stack direction="row" justifyContent="space-between" alignItems="center">
                      <Typography variant="body2" fontWeight={isToday(d) ? 800 : 600} color={isToday(d) ? 'primary' : 'text.primary'}>
                        {toFa(jd)}
                      </Typography>
                      {counts.overdue > 0 && (
                        <Box sx={{ width: 18, height: 18, borderRadius: '50%', bgcolor: '#DC2626', color: '#fff', display: 'grid', placeItems: 'center', fontSize: 10, fontWeight: 700 }}>
                          {toFa(counts.overdue)}
                        </Box>
                      )}
                    </Stack>
                    <Stack gap={0.25} mt={0.5}>
                      {counts.today > 0 && <CountDot color="#EA580C" n={counts.today} label="امروز" />}
                      {counts.pending > 0 && <CountDot color="#0284C7" n={counts.pending} label="در انتظار" />}
                      {counts.completed + counts.rejected > 0 && (
                        <CountDot color={counts.rejected > 0 ? '#7C3AED' : '#16A34A'} n={counts.completed + counts.rejected} label="انجام" />
                      )}
                      {counts.overdue + counts.today + counts.pending + counts.completed + counts.rejected === 0 && (
                        <Typography variant="caption" color="text.disabled">—</Typography>
                      )}
                    </Stack>
                  </Box>
                );
              })}
            </Box>
          )}
        </CardContent>
      </Card>

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 6 }}>
          <Card variant="outlined">
            <CardContent>
              <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1}>
                <Typography variant="subtitle1" fontWeight={700}>آزمون‌های پیش‌رو</Typography>
                <Chip size="small" label={toFa(upcoming.length)} color="info" variant="outlined" />
              </Stack>
              <Stack gap={0.5}>
                {upcoming.length === 0 && <Typography color="text.secondary" variant="body2">آزمون پیش‌رویی نیست</Typography>}
                {upcoming.map((m) => (
                  <Stack
                    key={m.id}
                    direction="row"
                    alignItems="center"
                    gap={1}
                    sx={{ p: 0.75, borderRadius: 1, borderBottom: '1px solid', borderColor: 'divider', cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' } }}
                    onClick={() => setMoldId(m.id)}
                  >
                    <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: m.priority === 'urgent' ? '#B91C1C' : '#0284C7' }} />
                    <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                      <Typography variant="body2" fontWeight={600} noWrap>
                        {m.sample_identifier} — {m.project_name ?? ''} / {m.member_name ?? ''}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {jalaliDayLabel(m.deadline, true)} · {m.pour_name ?? ''} · سن {m.age_in_days} روزه
                      </Typography>
                    </Box>
                    <Chip size="small" label={m.technician_username ?? 'بدون تکنسین'} variant="outlined" />
                  </Stack>
                ))}
              </Stack>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <Card variant="outlined">
            <CardContent>
              <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1}>
                <Typography variant="subtitle1" fontWeight={700}>دیرکردها</Typography>
                <Chip size="small" label={toFa(overdueMolds.length)} color="error" variant="outlined" />
              </Stack>
              <Stack gap={0.5}>
                {overdueMolds.length === 0 && <Typography color="text.secondary" variant="body2">دیرکردی ندارید</Typography>}
                {overdueMolds.map((m) => (
                  <Stack
                    key={m.id}
                    direction="row"
                    alignItems="center"
                    gap={1}
                    sx={{ p: 0.75, borderRadius: 1, borderBottom: '1px solid', borderColor: 'divider', cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' } }}
                    onClick={() => setMoldId(m.id)}
                  >
                    <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#DC2626' }} />
                    <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                      <Typography variant="body2" fontWeight={600} noWrap>
                        {m.sample_identifier} — {m.project_name ?? ''} / {m.member_name ?? ''}
                      </Typography>
                      <Typography variant="caption" color="error.main">
                        دیرکرد {Math.abs(m.remaining_days ?? 0)} روز · موعد {formatJalali(m.deadline)}
                      </Typography>
                    </Box>
                    <StatusChip value={m.status} label={m.status_display ?? m.status} />
                  </Stack>
                ))}
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <DayPanel
        open={selectedDay !== null}
        date={selectedDay}
        counts={selectedCounts}
        molds={selectedMolds}
        onClose={() => setSelectedDay(null)}
        onOpen={(id) => setMoldId(id)}
      />

      {moldId !== null && (
        <MoldDetailDrawer
          moldId={moldId}
          onClose={() => setMoldId(null)}
          onSaved={() => { setMoldId(null); refetch(); }}
        />
      )}
    </Box>
  );
}

function CountDot({ color, n, label }: { color: string; n: number; label: string }) {
  return (
    <Stack direction="row" alignItems="center" gap={0.5}>
      <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: color, flexShrink: 0 }} />
      <Typography variant="caption" sx={{ fontSize: 10, lineHeight: 1 }}>
        {label} {n}
      </Typography>
    </Stack>
  );
}

function AgendaList({ molds, onOpen, onDay }: { molds: Mold[]; onOpen: (id: number) => void; onDay: (key: string) => void }) {
  const sorted = useMemo(() => [...molds].sort((a, b) => Number(new Date(a.deadline)) - Number(new Date(b.deadline))), [molds]);
  if (sorted.length === 0) {
    return <Typography color="text.secondary" textAlign="center" py={4}>قالبی در این بازه نیست</Typography>;
  }
  return (
    <Stack gap={0.75}>
      {sorted.map((m) => (
        <Stack
          key={m.id}
          direction="row"
          alignItems="center"
          gap={1.5}
          sx={{ p: 1, borderRadius: 1, borderBottom: '1px solid', borderColor: 'divider', cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' } }}
          onClick={() => onOpen(m.id)}
        >
          <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: m.is_done ? '#16A34A' : m.is_overdue ? '#DC2626' : m.priority === 'urgent' ? '#B91C1C' : '#0284C7' }} />
          <Typography variant="body2" sx={{ minWidth: 130 }}>{formatJalali(m.deadline)}</Typography>
          <Typography variant="body2" fontWeight={600} sx={{ flexGrow: 1 }}>{m.sample_identifier}</Typography>
          <Typography variant="caption" color="text.secondary">{m.project_name} / {m.member_name} / {m.pour_name}</Typography>
          <StatusChip value={m.status} label={m.status_display ?? m.status} />
          <Button size="small" onClick={(e) => { e.stopPropagation(); onDay(dayjs(m.deadline).format('YYYY-MM-DD')); }}>
            روز
          </Button>
        </Stack>
      ))}
    </Stack>
  );
}

type GroupKey = 'overdue' | 'today' | 'pending' | 'completed';

const GROUP_META: Record<GroupKey, { label: string; color: string }> = {
  overdue: { label: 'دیرکرد', color: '#DC2626' },
  today: { label: 'امروز', color: '#EA580C' },
  pending: { label: 'در انتظار آزمون', color: '#0284C7' },
  completed: { label: 'تکمیل‌شده', color: '#16A34A' },
};

function groupOf(m: Mold): GroupKey {
  if (m.is_done) return 'completed';
  if (m.is_overdue) return 'overdue';
  if (dayjs(m.deadline).format('YYYY-MM-DD') === dayjs().format('YYYY-MM-DD')) return 'today';
  return 'pending';
}

function DayPanel({
  open,
  date,
  counts,
  molds,
  onClose,
  onOpen,
}: {
  open: boolean;
  date: string | null;
  counts: { overdue: number; today: number; urgent: number; pending: number; completed: number; rejected: number } | null;
  molds: Mold[];
  onClose: () => void;
  onOpen: (id: number) => void;
}) {
  const groups = useMemo(() => {
    const g = new Map<GroupKey, Mold[]>();
    for (const m of molds) {
      const key = groupOf(m);
      g.set(key, [...(g.get(key) ?? []), m]);
    }
    return [...g.entries()].sort((a, b) => (Object.keys(GROUP_META).indexOf(a[0]) - Object.keys(GROUP_META).indexOf(b[0])));
  }, [molds]);

  return (
    <Drawer anchor="left" open={open} onClose={onClose} sx={{ '& .MuiDrawer-paper': { width: { xs: '100%', sm: 520 } } }} aria-label="جزئیات روز">
      <Stack spacing={2} sx={{ p: 3 }}>
        <Stack direction="row" alignItems="center" gap={1}>
          <Typography variant="h6" fontWeight={700} sx={{ flexGrow: 1 }}>
            {date ? jalaliDayLabel(date, true) : ''}
          </Typography>
          <IconButton onClick={onClose} aria-label="بستن">
            <Close />
          </IconButton>
        </Stack>
        {counts && (
          <Stack direction="row" flexWrap="wrap" gap={0.5}>
            {counts.overdue > 0 && <Chip size="small" label={`دیرکرد: ${toFa(counts.overdue)}`} sx={{ bgcolor: '#DC2626', color: '#fff' }} />}
            {counts.today > 0 && <Chip size="small" label={`امروز: ${toFa(counts.today)}`} sx={{ bgcolor: '#EA580C', color: '#fff' }} />}
            {counts.pending > 0 && <Chip size="small" label={`در انتظار: ${toFa(counts.pending)}`} sx={{ bgcolor: '#0284C7', color: '#fff' }} />}
            {counts.completed > 0 && <Chip size="small" label={`انجام: ${toFa(counts.completed)}`} sx={{ bgcolor: '#16A34A', color: '#fff' }} />}
            {counts.rejected > 0 && <Chip size="small" label={`رد شده: ${toFa(counts.rejected)}`} sx={{ bgcolor: '#7C3AED', color: '#fff' }} />}
            {counts.urgent > 0 && <Chip size="small" label={`فوری: ${toFa(counts.urgent)}`} sx={{ bgcolor: '#B91C1C', color: '#fff' }} />}
          </Stack>
        )}
        {molds.length === 0 && (
          <Stack alignItems="center" py={4} gap={0.5}>
            <Typography color="text.secondary">قالبی برای این روز نیست</Typography>
            <Typography variant="caption" color="text.disabled">برای دیدن برنامه آزمون‌ها، پروژه یا فیلتر دیگری انتخاب کنید</Typography>
          </Stack>
        )}
        {groups.map(([key, items]) => (
          <Box key={key}>
            <Stack direction="row" alignItems="center" gap={0.75} mb={0.75}>
              <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: GROUP_META[key].color }} />
              <Typography variant="subtitle2" fontWeight={700} color={GROUP_META[key].color}>
                {GROUP_META[key].label}
              </Typography>
              <Chip size="small" label={toFa(items.length)} variant="outlined" />
            </Stack>
            <Stack gap={0.75}>
              {items.map((m) => (
                <Box key={m.id} onClick={() => onOpen(m.id)} sx={{ p: 1.25, borderRadius: 2, border: '1px solid', borderColor: 'divider', cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' } }}>
                  <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
                    <Typography variant="body2" fontWeight={700} sx={{ flexGrow: 1 }}>
                      {m.sample_identifier}
                    </Typography>
                    <StatusChip value={m.status} label={m.status_display ?? m.status} />
                    <Chip
                      size="small"
                      label={m.priority_display ?? m.priority}
                      color={m.priority === 'urgent' ? 'error' : m.priority === 'high' ? 'warning' : 'default'}
                    />
                  </Stack>
                  <Typography variant="caption" color="text.secondary" display="block" mt={0.5}>
                    پروژه: {m.project_name ?? '—'} · عضو: {m.member_name ?? '—'} · ریز: {m.pour_name ?? '—'} · سن {m.age_in_days} روزه
                  </Typography>
                  <Stack direction="row" justifyContent="space-between" mt={0.5}>
                    <Typography variant="caption">
                      موعد: {formatJalali(m.deadline, true)}
                    </Typography>
                    <Typography variant="caption" fontWeight={700} color={m.is_overdue ? 'error.main' : 'text.secondary'}>
                      {m.is_done
                        ? 'انجام شده'
                        : m.is_overdue
                          ? `دیرکرد ${Math.abs(m.remaining_days ?? 0)} روز`
                          : m.remaining_days === 0
                            ? 'امروز'
                            : `${m.remaining_days} روز مانده`}
                    </Typography>
                  </Stack>
                  <Stack direction="row" justifyContent="space-between" mt={0.5}>
                    <Typography variant="caption">تکنسین: {m.technician_username ?? '—'}</Typography>
                    {m.project_id && (
                      <Typography variant="caption" component={Link} to={`/projects/${m.project_id}`}
                        onClick={(e) => e.stopPropagation()} sx={{ color: 'primary.main', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}>
                        پروژه {m.project_name}
                      </Typography>
                    )}
                    {m.breaking_load !== null && m.breaking_load !== undefined && (
                      <Typography variant="caption" fontWeight={700} color="success.main">
                        نتیجه: {m.breaking_load}
                      </Typography>
                    )}
                  </Stack>
                </Box>
              ))}
            </Stack>
          </Box>
        ))}
      </Stack>
    </Drawer>
  );
}
