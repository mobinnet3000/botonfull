import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Box,
  Button,
  Chip,
  Divider,
  Drawer,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Typography,
  InputAdornment,
} from '@mui/material';
import { Close, PersonAdd, Delete, Search as SearchIcon, HourglassEmpty } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { projectApi } from '../../core/services/projects';
import { useAuth } from '../../core/auth/AuthContext';
import { getErrorMessage } from '../../core/api/client';
import type { ProjectMember, ProjectMemberRole, CandidateUser } from '../../core/types';

const ROLE_OPTIONS: { value: ProjectMemberRole; label: string }[] = [
  { value: 'supervisor', label: 'مهندس ناظر' },
  { value: 'operator', label: 'اپراتور' },
  { value: 'requester', label: 'درخواست‌دهنده' },
  { value: 'client', label: 'کارفرما' },
];

const toFa = (n: number | string) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

export function ProjectMembersDrawer({
  projectId,
  projectName,
  onClose,
}: {
  projectId: number;
  projectName: string;
  onClose: () => void;
}) {
  const { role } = useAuth();
  const qc = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const canManage = role === 'admin' || role === 'lab_manager';
  const [query, setQuery] = useState('');
  const [candidates, setCandidates] = useState<CandidateUser[]>([]);
  const [selected, setSelected] = useState<CandidateUser | null>(null);
  const [memberRole, setMemberRole] = useState<ProjectMemberRole>('operator');

  const { data: members, isLoading } = useQuery({
    queryKey: ['projects', projectId, 'members'],
    queryFn: () => projectApi.members(projectId),
    enabled: Boolean(projectId),
    staleTime: 15_000,
  });

  const { data: requests } = useQuery({
    queryKey: ['projects', projectId, 'requests'],
    queryFn: () => projectApi.requests(projectId),
    enabled: Boolean(projectId) && canManage,
    staleTime: 15_000,
  });

  const searchMutation = useMutation({
    mutationFn: (q: string) => projectApi.candidates(projectId, q),
    onSuccess: (res) => setCandidates(res),
    onError: (e) => enqueueSnackbar(getErrorMessage(e), { variant: 'error' }),
  });

  const onSearch = () => {
    if (!query.trim()) return;
    searchMutation.mutate(query.trim());
  };

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['projects', projectId] });
    qc.invalidateQueries({ queryKey: ['projects'] });
    qc.invalidateQueries({ queryKey: ['projects', projectId, 'members'] });
    qc.invalidateQueries({ queryKey: ['projects', projectId, 'requests'] });
  };

  const inviteMutation = useMutation({
    mutationFn: () => {
      if (!selected) return Promise.reject(new Error('کاربری انتخاب نشده است.'));
      return projectApi.sendRequest(projectId, { user: selected.id, role: memberRole });
    },
    onSuccess: () => {
      enqueueSnackbar('درخواست عضویت ارسال شد؛ پس از پذیرش کاربر عضو پروژه می‌شود', { variant: 'success' });
      setSelected(null);
      setQuery('');
      setCandidates([]);
      invalidate();
    },
    onError: (e) => enqueueSnackbar(getErrorMessage(e), { variant: 'error' }),
  });

  const removeMutation = useMutation({
    mutationFn: (memberId: number) => projectApi.removeMember(projectId, memberId),
    onSuccess: () => {
      enqueueSnackbar('عضو حذف شد', { variant: 'success' });
      invalidate();
    },
    onError: (e) => enqueueSnackbar(getErrorMessage(e), { variant: 'error' }),
  });

  const pendingRequests = useMemo(() => (requests ?? []).filter((r) => r.status === 'pending'), [requests]);

  const grouped = useMemo(() => {
    const g = new Map<ProjectMemberRole, ProjectMember[]>();
    for (const m of members ?? []) g.set(m.role, [...(g.get(m.role) ?? []), m]);
    return [...g.entries()];
  }, [members]);

  return (
    <Drawer anchor="left" open onClose={onClose} sx={{ '& .MuiDrawer-paper': { width: { xs: '100%', sm: 540 } } }} aria-label="اعضای پروژه">
      <Stack spacing={0} sx={{ height: '100%' }}>
        <Stack direction="row" alignItems="center" gap={1} sx={{ px: 3, py: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
          <Typography variant="h6" fontWeight={700} sx={{ flexGrow: 1 }}>
            اعضای پروژه — {projectName}
          </Typography>
          <Chip size="small" label={toFa(members?.length ?? 0)} color="primary" />
          <IconButton onClick={onClose} aria-label="بستن"><Close /></IconButton>
        </Stack>

        <Box sx={{ flexGrow: 1, overflowY: 'auto', p: 3 }}>
          {canManage && (
            <>
              <Typography variant="subtitle2" fontWeight={700} mb={1}>افزودن عضو (با جستجوی کاربر)</Typography>
              <Typography variant="caption" color="text.secondary" display="block" mb={1}>
                فقط نام کاربری و نام نمایش داده می‌شود؛ برای حفظ حریم خصوصی، اطلاعات تماس مخفی است. کاربر باید درخواست را بپذیرد.
              </Typography>
              <Stack direction="row" gap={1} mb={1}>
                <TextField
                  size="small"
                  fullWidth
                  placeholder="جستجوی نام کاربری یا نام..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && onSearch()}
                  slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }}
                />
                <Button variant="outlined" onClick={onSearch} disabled={searchMutation.isPending || !query.trim()}>
                  جستجو
                </Button>
              </Stack>
              {candidates.length > 0 && (
                <Stack gap={0.5} mb={1}>
                  {candidates.map((c) => (
                    <Stack
                      key={c.id}
                      direction="row"
                      alignItems="center"
                      gap={1}
                      sx={{ p: 0.75, borderRadius: 1, border: '1px solid', borderColor: 'divider', cursor: 'pointer', bgcolor: selected?.id === c.id ? 'action.selected' : 'transparent', '&:hover': { bgcolor: 'action.hover' } }}
                      onClick={() => setSelected(c)}
                    >
                      <Chip size="small" label={c.username} color="primary" variant="outlined" />
                      <Typography variant="body2" noWrap sx={{ flex: 1 }}>{c.full_name}</Typography>
                      {selected?.id === c.id && <Chip size="small" label="انتخاب" color="success" />}
                    </Stack>
                  ))}
                </Stack>
              )}
              {searchMutation.isSuccess && candidates.length === 0 && query && (
                <Typography variant="caption" color="text.disabled" display="block" mb={1}>کاربری مطابق جستجو یافت نشد</Typography>
              )}
              <Stack direction="row" gap={1} alignItems="center">
                <TextField select size="small" label="نقش" value={memberRole} onChange={(e) => setMemberRole(e.target.value as ProjectMemberRole)} sx={{ minWidth: 150 }}>
                  {ROLE_OPTIONS.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                </TextField>
                <Button variant="contained" startIcon={<PersonAdd />} disabled={!selected || inviteMutation.isPending} onClick={() => inviteMutation.mutate()}>
                  ارسال درخواست
                </Button>
              </Stack>
              <Divider sx={{ my: 2 }} />
            </>
          )}

          {pendingRequests.length > 0 && (
            <Box mb={2}>
              <Typography variant="subtitle2" fontWeight={700} color="text.secondary" mb={0.5}>
                درخواست‌های در انتظار پاسخ ({toFa(pendingRequests.length)})
              </Typography>
              <Stack gap={0.5}>
                {pendingRequests.map((r) => (
                  <Stack key={r.id} direction="row" alignItems="center" gap={1} sx={{ p: 1, borderRadius: 1, border: '1px solid', borderColor: 'divider', bgcolor: '#FFF8F0' }}>
                    <HourglassEmpty fontSize="small" color="warning" />
                    <Chip size="small" label={r.username} color="primary" variant="outlined" />
                    <Typography variant="body2" sx={{ flex: 1 }}>{r.full_name}</Typography>
                    <Chip size="small" label={r.role_display} />
                  </Stack>
                ))}
              </Stack>
            </Box>
          )}

          {isLoading && <Typography color="text.secondary">در حال بارگذاری...</Typography>}
          {!isLoading && (members ?? []).length === 0 && pendingRequests.length === 0 && (
            <Typography color="text.secondary" textAlign="center" py={4}>
              هنوز عضوی به این پروژه اضافه نشده است
            </Typography>
          )}
          {grouped.map(([roleKey, list]) => (
            <Box key={roleKey} mb={2}>
              <Typography variant="subtitle2" fontWeight={700} color="text.secondary" mb={0.5}>
                {ROLE_OPTIONS.find((r) => r.value === roleKey)?.label ?? roleKey} ({list.length})
              </Typography>
              <Stack gap={0.5}>
                {list.map((m) => (
                  <Stack key={m.id} direction="row" alignItems="center" gap={1} sx={{ p: 1, borderRadius: 1, border: '1px solid', borderColor: 'divider' }}>
                    <Chip size="small" label={m.username} color="primary" variant="outlined" />
                    <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                      <Typography variant="body2" fontWeight={600} noWrap>{m.full_name}</Typography>
                    </Box>
                    {canManage && (
                      <IconButton size="small" color="error" aria-label="حذف عضو" onClick={() => { if (window.confirm('این عضو از پروژه حذف شود؟')) removeMutation.mutate(m.id); }}>
                        <Delete fontSize="small" />
                      </IconButton>
                    )}
                  </Stack>
                ))}
              </Stack>
            </Box>
          ))}
        </Box>
      </Stack>
    </Drawer>
  );
}