import { useQuery } from '@tanstack/react-query';
import {
  Box,
  Card,
  CardContent,
  Chip,
  Grid,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Link } from 'react-router-dom';
import {
  Apartment as ProjectIcon,
  Science as SampleIcon,
  Layers as MoldIcon,
  FactCheck as TestIcon,
  EventBusy,
  Warning,
  CheckCircle,
  Cancel,
} from '@mui/icons-material';
import { analyticsApi } from '../../core/services/platform';
import { usePageTitle } from '../../core/hooks/usePageTitle';
import { KpiCard } from '../../shared/components/KpiCard';
import { StatusChip } from '../../shared/components/StatusChip';
import { EmptyState, ErrorState } from '../../shared/components/States';
import { formatJalali } from '../../core/utils/jalali';
import type { AnalyticsData } from '../../core/types';

const COLORS = ['#1E40AF', '#3B82F6', '#16A34A', '#D97706', '#DC2626', '#7C3AED', '#0284C7', '#059669'];

const toFa = (n: number | string) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

const STATUS_LABELS: Record<string, string> = {
  approved: 'تأیید شده',
  rejected: 'رد شده',
  pending: 'در انتظار',
  completed: 'تکمیل شده',
  in_progress: 'در حال اجرا',
  planned: 'برنامه‌ریزی',
  active: 'فعال',
  maintenance: 'در تعمیر',
  out_of_service: 'از کار افتاده',
  retired: 'بازنشسته',
  draft: 'پیش‌نویس',
  submitted: 'ارسال شده',
  overdue: 'دیرکرد',
};

export default function AnalyticsPage() {
  usePageTitle('تحلیل داده‌ها');
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['analytics', 'summary'],
    queryFn: () => analyticsApi.summary(),
    staleTime: 30_000,
  });

  if (isError) return <ErrorState message="خطا در دریافت تحلیل" onRetry={() => refetch()} />;
  if (isLoading || !data) {
    return (
      <Stack gap={2}>
        <Typography variant="h5" fontWeight={700}>تحلیل داده‌ها</Typography>
        <Grid container spacing={2}>
          {Array.from({ length: 8 }).map((_, i) => (
            <Grid key={i} size={{ xs: 6, md: 3 }}>
              <Paper variant="outlined" sx={{ p: 3, height: 100 }} />
            </Grid>
          ))}
        </Grid>
      </Stack>
    );
  }

  return <AnalyticsBoard data={data} />;
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Typography variant="subtitle1" fontWeight={700} mb={2}>{title}</Typography>
      {children}
    </Paper>
  );
}

function AnalyticsBoard({ data }: { data: AnalyticsData }) {
  const k = data.kpis;
  const workload = [
    { name: 'دیرکرد', value: data.workload.overdue ?? 0 },
    { name: 'امروز', value: data.workload.due_today ?? 0 },
    { name: 'فردا', value: data.workload.due_tomorrow ?? 0 },
    { name: 'آینده', value: data.workload.upcoming ?? 0 },
    { name: 'تکمیل‌شده', value: data.workload.completed ?? 0 },
    { name: 'رد شده', value: data.workload.rejected ?? 0 },
  ];

  return (
    <Box className="fadeIn">
      <Typography variant="h5" fontWeight={700} mb={1}>
        تحلیل داده‌ها
      </Typography>
      <Typography variant="body2" color="text.secondary" mb={2}>
        نمای جامع عملکرد آزمایشگاه، بار کاری و روندها
      </Typography>

      <Grid container spacing={2} mb={2}>
        <Grid size={{ xs: 6, sm: 4, md: 3 }}><KpiCard title="پروژه‌ها" value={toFa(k.projects)} icon={<ProjectIcon />} color="#1E40AF" /></Grid>
        <Grid size={{ xs: 6, sm: 4, md: 3 }}><KpiCard title="نمونه‌ها" value={toFa(k.samples)} icon={<SampleIcon />} color="#0284C7" /></Grid>
        <Grid size={{ xs: 6, sm: 4, md: 3 }}><KpiCard title="قالب‌ها" value={toFa(k.molds_total)} icon={<MoldIcon />} color="#7C3AED" /></Grid>
        <Grid size={{ xs: 6, sm: 4, md: 3 }}><KpiCard title="آزمون‌ها" value={toFa(k.tests_total)} icon={<TestIcon />} color="#16A34A" /></Grid>
        <Grid size={{ xs: 6, sm: 4, md: 3 }}><KpiCard title="دیرکرد قالب‌ها" value={toFa(k.molds_overdue)} icon={<EventBusy />} color="#DC2626" /></Grid>
        <Grid size={{ xs: 6, sm: 4, md: 3 }}><KpiCard title="فوری" value={toFa(k.urgent)} icon={<Warning />} color="#B91C1C" /></Grid>
        <Grid size={{ xs: 6, sm: 4, md: 3 }}><KpiCard title="نتیجه تأییدشده" value={toFa(k.tests_approved)} icon={<CheckCircle />} color="#16A34A" /></Grid>
        <Grid size={{ xs: 6, sm: 4, md: 3 }}><KpiCard title="نتیجه ردشده" value={toFa(k.tests_rejected)} icon={<Cancel />} color="#DC2626" /></Grid>
      </Grid>

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 6 }}>
          <ChartCard title="بار کاری قالب‌ها">
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={workload}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="value" name="تعداد" radius={[4, 4, 0, 0]}>
                  {workload.map((_, i) => <Cell key={i} fill={['#DC2626', '#EA580C', '#F59E0B', '#0284C7', '#16A34A', '#7C3AED'][i]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <ChartCard title="روند آزمون‌ها (۱۲ ماه اخیر)">
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={data.tests_by_month}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Line type="monotone" dataKey="value" name="آزمون" stroke="#16A34A" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </ChartCard>
        </Grid>

        <Grid size={{ xs: 12, md: 6 }}>
          <ChartCard title="توزیع وضعیت نمونه‌ها">
            {data.samples_by_status.length === 0 ? <EmptyState title="داده‌ای نیست" /> : (
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie data={data.samples_by_status} dataKey="value" nameKey="name" outerRadius={100} label>
                    {data.samples_by_status.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v: number) => toFa(v)} />
                  <Legend formatter={(v: string) => STATUS_LABELS[v] ?? v} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </ChartCard>
        </Grid>

        <Grid size={{ xs: 12, md: 6 }}>
          <ChartCard title="توزیع آزمون‌ها بر اساس نوع">
            {data.tests_by_type.length === 0 ? <EmptyState title="داده‌ای نیست" /> : (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={data.tests_by_type} layout="vertical" margin={{ left: 40 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" allowDecimals={false} />
                  <YAxis type="category" dataKey="name" width={110} />
                  <Tooltip />
                  <Bar dataKey="value" name="تعداد" fill="#0284C7" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </ChartCard>
        </Grid>

        <Grid size={{ xs: 12, md: 6 }}>
          <ChartCard title="درخواست‌های آزمایشگاهی">
            {data.requests_by_status.length === 0 ? <EmptyState title="داده‌ای نیست" /> : (
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie data={data.requests_by_status} dataKey="value" nameKey="name" outerRadius={90} label>
                    {data.requests_by_status.map((_, i) => <Cell key={i} fill={COLORS[(i + 2) % COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v: number) => toFa(v)} />
                  <Legend formatter={(v: string) => STATUS_LABELS[v] ?? v} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </ChartCard>
        </Grid>

        <Grid size={{ xs: 12, md: 6 }}>
          <ChartCard title="وضعیت دستگاه‌ها">
            {data.equipment_by_status.length === 0 ? <EmptyState title="دستگاهی ثبت نشده" /> : (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={data.equipment_by_status}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" />
                  <YAxis allowDecimals={false} />
                  <Tooltip formatter={(v: number) => toFa(v)} />
                  <Bar dataKey="value" name="تعداد" radius={[4, 4, 0, 0]}>
                    {data.equipment_by_status.map((_, i) => <Cell key={i} fill={COLORS[(i + 4) % COLORS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </ChartCard>
        </Grid>

        <Grid size={{ xs: 12, md: 6 }}>
          <Card variant="outlined">
            <CardContent>
              <Typography variant="subtitle1" fontWeight={700} mb={1}>برترین پروژه‌ها (بر اساس قالب)</Typography>
              {data.projects_top.length === 0 ? <EmptyState title="پروژه‌ای نیست" /> : (
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>پروژه</TableCell>
                        <TableCell align="center">کد</TableCell>
                        <TableCell align="center">قالب</TableCell>
                        <TableCell align="center">نمونه</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {data.projects_top.map((p) => (
                        <TableRow key={p.id} hover>
                          <TableCell>
                            <Link to={`/projects/${p.id}`} style={{ color: 'inherit', textDecoration: 'none' }}>{p.name}</Link>
                          </TableCell>
                          <TableCell align="center"><Chip size="small" label={p.code} variant="outlined" /></TableCell>
                          <TableCell align="center">{toFa(p.molds)}</TableCell>
                          <TableCell align="center">{toFa(p.samples)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, md: 6 }}>
          <Card variant="outlined">
            <CardContent>
              <Typography variant="subtitle1" fontWeight={700} mb={1}>آخرین آزمون‌ها</Typography>
              {data.recent_tests.length === 0 ? <EmptyState title="آزمونی نیست" /> : (
                <Stack gap={0.5}>
                  {data.recent_tests.map((t) => (
                    <Stack key={t.id} direction="row" alignItems="center" gap={1} flexWrap="wrap" sx={{ py: 0.5, borderBottom: '1px solid', borderColor: 'divider' }}>
                      <Chip size="small" label={t.sample_code} color="primary" variant="outlined" />
                      <Typography variant="body2" sx={{ flex: 1, minWidth: 120 }}>{t.test_type}</Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ minWidth: 100 }}>{t.project}</Typography>
                      <Typography variant="body2" fontWeight={700} color={t.result != null ? 'success.main' : 'text.disabled'}>{t.result ?? '—'}</Typography>
                      <StatusChip value={t.result_status} />
                      <Typography variant="caption" color="text.disabled">{formatJalali(t.start_time, true)}</Typography>
                    </Stack>
                  ))}
                </Stack>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
}