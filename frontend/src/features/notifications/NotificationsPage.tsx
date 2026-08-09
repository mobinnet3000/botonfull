import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  IconButton,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  Check,
  Close,
  Science,
  Warning,
  Build,
  Description,
  Edit,
  Apartment,
  PersonAdd,
  Notifications as BellIcon,
  MarkEmailRead,
} from '@mui/icons-material';
import { notificationApi, membershipApi } from '../../core/services/platform';
import { useApp } from '../../core/contexts/AppContext';
import { usePageTitle } from '../../core/hooks/usePageTitle';
import { formatJalali } from '../../core/utils/jalali';
import { useSnackbar } from 'notistack';
import { getErrorMessage } from '../../core/api/client';
import { EmptyState } from '../../shared/components/States';
import type { AppNotification, NotificationType } from '../../core/types';

const TYPE_META: Record<NotificationType, { label: string; color: string; icon: React.ReactElement }> = {
  sample_ready: { label: 'آمادگی نمونه', color: '#0284C7', icon: <Science fontSize="small" /> },
  late_test: { label: 'تأخیر آزمون', color: '#DC2626', icon: <Warning fontSize="small" /> },
  equipment_calibration: { label: 'کالیبراسیون', color: '#D97706', icon: <Build fontSize="small" /> },
  report_approved: { label: 'تأیید گزارش', color: '#16A34A', icon: <Description fontSize="small" /> },
  report_reviewed: { label: 'بازبینی گزارش', color: '#7C3AED', icon: <Edit fontSize="small" /> },
  project_update: { label: 'بروزرسانی پروژه', color: '#1E40AF', icon: <Apartment fontSize="small" /> },
  membership_invite: { label: 'درخواست عضویت', color: '#059669', icon: <PersonAdd fontSize="small" /> },
  general: { label: 'عمومی', color: '#64748B', icon: <BellIcon fontSize="small" /> },
};

const DAY_MS = 86_400_000;

export default function NotificationsPage() {
  const { t } = useApp();
  const { enqueueSnackbar } = useSnackbar();
  const qc = useQueryClient();
  const navigate = useNavigate();
  usePageTitle(t('nav.notifications'));
  const [filter, setFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [typeFilter, setTypeFilter] = useState<string>('');

  const { data } = useQuery({
    queryKey: ['notifications', filter, typeFilter],
    queryFn: () =>
      notificationApi.list({
        page_size: 100,
        is_read: filter === 'all' ? undefined : filter === 'read',
        ...(typeFilter ? { ntype: typeFilter } : {}),
      }),
    staleTime: 15_000,
  });

  const items = useMemo(() => data?.results ?? [], [data]);
  const unreadCount = useMemo(() => items.filter((n) => !n.is_read).length, [items]);

  const readMutation = useMutation({
    mutationFn: (id: number) => notificationApi.read(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
    onError: (err) => enqueueSnackbar(getErrorMessage(err), { variant: 'error' }),
  });

  const readAll = useMutation({
    mutationFn: () => notificationApi.readAll(),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const respondMutation = useMutation({
    mutationFn: ({ id, action }: { id: number; action: 'accept' | 'reject' }) => membershipApi.respond(id, action),
    onSuccess: (_, { action }) => {
      enqueueSnackbar(action === 'accept' ? 'عضویت پذیرفته شد' : 'درخواست رد شد', { variant: 'success' });
      qc.invalidateQueries({ queryKey: ['notifications'] });
      qc.invalidateQueries({ queryKey: ['projects'] });
    },
    onError: (err) => enqueueSnackbar(getErrorMessage(err), { variant: 'error' }),
  });

  const openItem = (n: AppNotification) => {
    if (n.link) navigate(n.link);
    if (!n.is_read) readMutation.mutate(n.id);
  };

  const grouped = useMemo(() => {
    const buckets: { key: string; label: string; items: AppNotification[] }[] = [
      { key: 'today', label: 'امروز', items: [] },
      { key: 'yesterday', label: 'دیروز', items: [] },
      { key: 'older', label: 'قدیمی‌تر', items: [] },
    ];
    const now = Date.now();
    for (const n of items) {
      const diff = now - new Date(n.created_at).getTime();
      const bucket = diff < DAY_MS ? buckets[0] : diff < 2 * DAY_MS ? buckets[1] : buckets[2];
      bucket.items.push(n);
    }
    return buckets.filter((b) => b.items.length > 0);
  }, [items]);

  const typeChips = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of items) counts.set(n.ntype, (counts.get(n.ntype) ?? 0) + 1);
    return [...counts.entries()];
  }, [items]);

  return (
    <Box className="fadeIn">
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2} flexWrap="wrap" gap={1}>
        <Stack direction="row" alignItems="center" gap={1}>
          <Typography variant="h5" fontWeight={700}>
            {t('nav.notifications')}
          </Typography>
          {unreadCount > 0 && <Chip size="small" label={`${toFa(unreadCount)} خوانده نشده`} color="error" />}
        </Stack>
        <Stack direction="row" gap={1} alignItems="center">
          <ToggleButtonGroup size="small" value={filter} exclusive onChange={(_, v) => v && setFilter(v)}>
            <ToggleButton value="all">همه</ToggleButton>
            <ToggleButton value="unread">خوانده نشده</ToggleButton>
            <ToggleButton value="read">خوانده شده</ToggleButton>
          </ToggleButtonGroup>
          <Tooltip title="خواندن همه">
            <IconButton size="small" onClick={() => readAll.mutate()} disabled={readAll.isPending} aria-label="خواندن همه">
              <MarkEmailRead fontSize="small" />
            </IconButton>
          </Tooltip>
        </Stack>
      </Stack>

      {typeChips.length > 0 && (
        <Stack direction="row" gap={0.5} flexWrap="wrap" mb={2}>
          <Chip size="small" label="همه" variant={typeFilter === '' ? 'filled' : 'outlined'} color={typeFilter === '' ? 'primary' : 'default'} onClick={() => setTypeFilter('')} sx={{ cursor: 'pointer' }} />
          {typeChips.map(([type, count]) => (
            <Chip
              key={type}
              size="small"
              icon={TYPE_META[type as NotificationType]!.icon}
              label={`${TYPE_META[type as NotificationType]!.label} (${toFa(count)})`}
              variant={typeFilter === type ? 'filled' : 'outlined'}
              color={typeFilter === type ? 'primary' : 'default'}
              onClick={() => setTypeFilter(typeFilter === type ? '' : type)}
              sx={{ cursor: 'pointer' }}
            />
          ))}
        </Stack>
      )}

      <Card variant="outlined">
        <CardContent>
          {items.length === 0 && <EmptyState title="اعلانی وجود ندارد" description="اعلان‌های جدید در اینجا نمایش داده می‌شوند" />}
          {grouped.map((bucket) => (
            <Box key={bucket.key} mb={2}>
              <Typography variant="subtitle2" fontWeight={700} color="text.secondary" mb={0.5}>
                {bucket.label} ({toFa(bucket.items.length)})
              </Typography>
              <Stack gap={0.5}>
                {bucket.items.map((n) => {
                  const meta = TYPE_META[n.ntype] ?? TYPE_META.general;
                  const inviteId = n.ntype === 'membership_invite' ? Number(n.metadata?.request_id) : null;
                  return (
                    <Box
                      key={n.id}
                      onClick={() => openItem(n)}
                      sx={{
                        display: 'flex',
                        gap: 1.5,
                        p: 1.25,
                        borderRadius: 1.5,
                        cursor: 'pointer',
                        bgcolor: n.is_read ? 'transparent' : 'action.hover',
                        border: '1px solid',
                        borderColor: n.is_read ? 'divider' : `${meta.color}40`,
                        '&:hover': { bgcolor: 'action.hover' },
                        flexWrap: 'wrap',
                      }}
                    >
                      <Box sx={{ color: meta.color, mt: 0.25, flexShrink: 0 }}>{meta.icon}</Box>
                      <Box sx={{ flex: 1, minWidth: 220 }}>
                        <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
                          <Chip size="small" label={meta.label} sx={{ bgcolor: `${meta.color}1A`, color: meta.color }} />
                          <Typography variant="body2" fontWeight={n.is_read ? 500 : 700}>{n.title}</Typography>
                          {!n.is_read && <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: 'primary.main' }} />}
                        </Stack>
                        {n.message && <Typography variant="body2" color="text.secondary" mt={0.25}>{n.message}</Typography>}
                        <Typography variant="caption" color="text.disabled">{formatJalali(n.created_at, true)}</Typography>
                      </Box>
                      {n.ntype === 'membership_invite' && inviteId ? (
                        <Stack direction="row" gap={0.5} alignItems="center" onClick={(e) => e.stopPropagation()}>
                          <Button size="small" variant="contained" color="success" startIcon={<Check />}
                            disabled={respondMutation.isPending}
                            onClick={() => respondMutation.mutate({ id: inviteId, action: 'accept' })}>
                            پذیرش
                          </Button>
                          <Button size="small" variant="outlined" color="error" startIcon={<Close />}
                            disabled={respondMutation.isPending}
                            onClick={() => respondMutation.mutate({ id: inviteId, action: 'reject' })}>
                            رد
                          </Button>
                        </Stack>
                      ) : (
                        !n.is_read && (
                          <Button size="small" onClick={(e) => { e.stopPropagation(); readMutation.mutate(n.id); }}>
                            خوانده شد
                          </Button>
                        )
                      )}
                    </Box>
                  );
                })}
              </Stack>
            </Box>
          ))}
        </CardContent>
      </Card>
    </Box>
  );
}

const toFa = (n: number | string) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);