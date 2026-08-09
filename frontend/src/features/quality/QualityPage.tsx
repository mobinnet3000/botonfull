import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Card,
  CardContent,
  Chip,
  Grid,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { qcApi } from '../../core/services/platform';
import { sampleApi } from '../../core/services/samples';
import { usePageTitle } from '../../core/hooks/usePageTitle';
import { KpiCard } from '../../shared/components/KpiCard';
import { StatusChip } from '../../shared/components/StatusChip';
import { EmptyState, ErrorState } from '../../shared/components/States';
import { formatNumber } from '../../core/utils/format';
import { formatJalali } from '../../core/utils/jalali';
import { testTypeApi } from '../../core/services/catalog';
import type { QcAnalysis } from '../../core/types';

const toFa = (n: number | string) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

const STATUS_COLORS: Record<string, string> = {
  approved: '#16A34A',
  rejected: '#DC2626',
  pending: '#D97706',
};

export default function QualityPage() {
  usePageTitle('کنترل کیفیت');
  const [sampleId, setSampleId] = useState('');
  const [testTypeId, setTestTypeId] = useState('');

  const { data: summary, isLoading, isError, refetch } = useQuery({
    queryKey: ['qc', 'summary'],
    queryFn: () => qcApi.summary(),
    staleTime: 20_000,
  });

  const { data: samples } = useQuery({ queryKey: ['samples-opt'], queryFn: () => sampleApi.list({ page_size: 100 }) });
  const { data: testTypes } = useQuery({ queryKey: ['test-types'], queryFn: () => testTypeApi.list({ page_size: 100 }) });

  const { data: analysis } = useQuery<QcAnalysis>({
    queryKey: ['qc', 'sample', sampleId, testTypeId],
    queryFn: () => qcApi.analysis(Number(sampleId), testTypeId ? Number(testTypeId) : undefined),
    enabled: Boolean(sampleId),
  });

  const ov = summary?.overview;
  const statusPie = useMemo(() => {
    if (!ov) return [];
    return [
      { name: 'تأیید شده', value: ov.approved },
      { name: 'رد شده', value: ov.rejected },
      { name: 'در انتظار تأیید', value: ov.pending_result },
    ].filter((x) => x.value > 0);
  }, [ov]);

  return (
    <Stack gap={2} className="fadeIn">
      <Typography variant="h5" fontWeight={700}>
        کنترل کیفیت
      </Typography>

      {isError && <ErrorState message="خطا در دریافت آمار کیفیت" onRetry={() => refetch()} />}

      {!isError && (
        <Grid container spacing={2}>
          <Grid size={{ xs: 6, sm: 4, md: 2.4 }}>
            <KpiCard title="کل نتایج" value={toFa(ov?.total ?? 0)} color="#1E40AF" />
          </Grid>
          <Grid size={{ xs: 6, sm: 4, md: 2.4 }}>
            <KpiCard title="تأیید شده" value={toFa(ov?.approved ?? 0)} color="#16A34A" />
          </Grid>
          <Grid size={{ xs: 6, sm: 4, md: 2.4 }}>
            <KpiCard title="رد شده" value={toFa(ov?.rejected ?? 0)} color="#DC2626" />
          </Grid>
          <Grid size={{ xs: 6, sm: 4, md: 2.4 }}>
            <KpiCard title="در انتظار تأیید" value={toFa(ov?.pending_result ?? 0)} color="#D97706" />
          </Grid>
          <Grid size={{ xs: 6, sm: 4, md: 2.4 }}>
            <KpiCard title="نرخ تطابق" value={ov?.compliance != null ? `${toFa(ov.compliance)}٪` : '—'} color={ov?.compliance != null && ov.compliance >= 70 ? '#16A34A' : '#DC2626'} />
          </Grid>
        </Grid>
      )}

      {!isError && (
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 6 }}>
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Typography variant="subtitle1" fontWeight={700} mb={2}>روند ماهانه نتایج</Typography>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={summary?.trend ?? []}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="approved" name="تأیید" fill="#16A34A" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="rejected" name="رد" fill="#DC2626" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </Paper>
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Typography variant="subtitle1" fontWeight={700} mb={2}>توزیع وضعیت نتایج</Typography>
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie data={statusPie} dataKey="value" nameKey="name" outerRadius={100} label>
                    {statusPie.map((entry) => (
                      <Cell key={entry.name} fill={STATUS_COLORS[entry.name === 'تأیید شده' ? 'approved' : entry.name === 'رد شده' ? 'rejected' : 'pending']} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </Paper>
          </Grid>
        </Grid>
      )}

      {!isError && (
        <Card variant="outlined">
          <CardContent>
            <Typography variant="subtitle1" fontWeight={700} mb={1}>تحلیل آماری به تفکیک نوع آزمون</Typography>
            {isLoading && <Typography color="text.secondary">در حال بارگذاری...</Typography>}
            {(summary?.by_type ?? []).length === 0 && !isLoading && <EmptyState title="داده‌ای موجود نیست" />}
            {(summary?.by_type ?? []).length > 0 && (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>نوع آزمون</TableCell>
                      <TableCell align="center">تعداد</TableCell>
                      <TableCell align="center">میانگین</TableCell>
                      <TableCell align="center">انحراف معیار</TableCell>
                      <TableCell align="center">ضریب تغییرات ٪</TableCell>
                      <TableCell align="center">حداقل</TableCell>
                      <TableCell align="center">حداکثر</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {(summary?.by_type ?? []).map((r) => (
                      <TableRow key={r.test_type} hover>
                        <TableCell sx={{ fontWeight: 600 }}>{r.test_type}</TableCell>
                        <TableCell align="center">{toFa(r.count)}</TableCell>
                        <TableCell align="center">{r.mean != null ? formatNumber(r.mean, 2) : '—'}</TableCell>
                        <TableCell align="center">{r.stdev != null ? formatNumber(r.stdev, 2) : '—'}</TableCell>
                        <TableCell align="center">{r.cv != null ? toFa(r.cv) : '—'}</TableCell>
                        <TableCell align="center">{r.min ?? '—'}</TableCell>
                        <TableCell align="center">{r.max ?? '—'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </CardContent>
        </Card>
      )}

      {!isError && (summary?.recent ?? []).length > 0 && (
        <Card variant="outlined">
          <CardContent>
            <Typography variant="subtitle1" fontWeight={700} mb={1}>آخرین نتایج ثبت‌شده</Typography>
            <Stack gap={0.5}>
              {(summary?.recent ?? []).map((r) => (
                <Stack key={r.id} direction="row" alignItems="center" gap={1.5} flexWrap="wrap" sx={{ py: 0.5, borderBottom: '1px solid', borderColor: 'divider' }}>
                  <Chip size="small" label={r.sample_code} color="primary" variant="outlined" />
                  <Typography variant="body2" sx={{ flex: 1, minWidth: 120 }}>{r.test_type}</Typography>
                  <Typography variant="caption" color="text.secondary">{r.project_name}</Typography>
                  <Typography variant="body2" fontWeight={700} color={r.result != null ? 'success.main' : 'text.disabled'}>{r.result ?? '—'}</Typography>
                  <StatusChip value={r.result_status} />
                  <Typography variant="caption" color="text.disabled">{formatJalali(r.start_time, true)}</Typography>
                </Stack>
              ))}
            </Stack>
          </CardContent>
        </Card>
      )}

      <Card variant="outlined">
        <CardContent>
          <Typography variant="subtitle1" fontWeight={700} mb={2}>تحلیل نمونه (جزئی)</Typography>
          <Stack direction={{ xs: 'column', md: 'row' }} gap={2}>
            <TextField select size="small" label="نمونه" value={sampleId} onChange={(e) => setSampleId(e.target.value)} sx={{ minWidth: 220 }}>
              {(samples?.results ?? []).map((s) => (
                <MenuItem key={s.id} value={s.id}>{s.code} — {s.category}</MenuItem>
              ))}
            </TextField>
            <TextField select size="small" label="نوع آزمون" value={testTypeId} onChange={(e) => setTestTypeId(e.target.value)} sx={{ minWidth: 220 }}>
              <MenuItem value=""><em>همه</em></MenuItem>
              {(testTypes?.results ?? []).map((tt) => <MenuItem key={tt.id} value={tt.id}>{tt.name}</MenuItem>)}
            </TextField>
          </Stack>
        </CardContent>
      </Card>

      {!analysis && sampleId && (
        <Typography color="text.secondary" textAlign="center" py={3}>در حال تحلیل...</Typography>
      )}
      {!analysis && !sampleId && (
        <Typography color="text.secondary" textAlign="center" py={2}>برای تحلیل جزئی، نمونه‌ای انتخاب کنید</Typography>
      )}
      {analysis && <SampleAnalysis analysis={analysis} />}
    </Stack>
  );
}

function SampleAnalysis({ analysis }: { analysis: QcAnalysis }) {
  const stats = analysis.statistics;
  const passData = [
    { name: 'مطابق', value: analysis.compliance.passed ? 100 : 0 },
    { name: 'نامطابق', value: analysis.compliance.passed ? 0 : 100 },
  ];
  return (
    <Stack gap={2}>
      <Grid container spacing={2}>
        <Grid size={{ xs: 6, md: 3 }}><KpiCard title="تعداد نتایج" value={toFa(stats?.count ?? 0)} /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><KpiCard title="میانگین" value={formatNumber(stats?.mean, 2)} color="#1E40AF" /></Grid>
        <Grid size={{ xs: 6, md: 3 }}><KpiCard title="انحراف معیار" value={formatNumber(stats?.stdev, 2)} color="#D97706" /></Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <KpiCard title="نتیجه" value={analysis.compliance.passed ? 'مطابق' : 'نامطابق'} color={analysis.compliance.passed ? '#16A34A' : '#DC2626'} />
        </Grid>
      </Grid>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 6 }}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="subtitle1" fontWeight={700} mb={2}>توزیع نتایج</Typography>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={analysis.values.map((v, i) => ({ index: i + 1, value: v }))}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="index" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="value" fill="#1E40AF" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Paper>
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="subtitle1" fontWeight={700} mb={2}>پذیرش</Typography>
            <ResponsiveContainer width="100%" height={240}>
              <PieChart>
                <Pie data={passData} dataKey="value" nameKey="name" outerRadius={90} label>
                  {passData.map((entry, i) => <Cell key={i} fill={i === 0 ? '#16A34A' : '#DC2626'} />)}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </Paper>
        </Grid>
        <Grid size={{ xs: 12 }}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="subtitle1" fontWeight={700} mb={1}>چک‌های پذیرش</Typography>
            <Stack gap={1}>
              {analysis.compliance.checks.map((c, i) => (
                <Stack key={i} direction="row" justifyContent="space-between" alignItems="center">
                  <Typography variant="body2">{c.rule}</Typography>
                  <Chip label={c.passed ? 'مطابق' : 'نامطابق'} color={c.passed ? 'success' : 'error'} size="small" />
                </Stack>
              ))}
            </Stack>
          </Paper>
        </Grid>
      </Grid>
    </Stack>
  );
}