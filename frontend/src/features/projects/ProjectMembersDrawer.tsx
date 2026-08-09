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
} from '@mui/material';
import { Close, PersonAdd, Delete } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { projectApi } from '../../core/services/projects';
import { userApi } from '../../core/services/platform';
import { useAuth } from '../../core/auth/AuthContext';
import { getErrorMessage } from '../../core/api/client';
import type { ProjectMember, ProjectMemberRole } from '../../core/types';

const ROLE_OPTIONS: { value: ProjectMemberRole; label: string }[] = [
  { value: 'supervisor', label: 'مهندس ناظر' },
  { value: 'operator', label: 'اپراتور' },
  { value: 'requester', label: 'درخواست‌دهنده' },
  { value: 'client', label: 'کارفرما' },
];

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
  const [userId, setUserId] = useState('');
  const [memberRole, setMemberRole] = useState<ProjectMemberRole>('operator');

  const { data: members, isLoading } = useQuery({
    queryKey: ['projects', projectId, 'members'],
    queryFn: () => projectApi.members(projectId),
    enabled: Boolean(projectId),
    staleTime: 15_000,
  });

  const { data: users } = useQuery({
    queryKey: ['users-for-members'],
    queryFn: () => userApi.list({ page_size: 200 }),
    enabled: canManage,
    staleTime: 60_000,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['projects', projectId] });
    qc.invalidateQueries({ queryKey: ['projects'] });
    qc.invalidateQueries({ queryKey: ['projects', projectId, 'members'] });
  };

  const addMutation = useMutation({
    mutationFn: () => projectApi.addMember(projectId, { user: Number(userId), role: memberRole }),
    onSuccess: () => {
      enqueueSnackbar('عضو اضافه شد', { variant: 'success' });
      setUserId('');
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

  const grouped = useMemo(() => {
    const g = new Map<ProjectMemberRole, ProjectMember[]>();
    for (const m of members ?? []) {
      g.set(m.role, [...(g.get(m.role) ?? []), m]);
    }
    return [...g.entries()];
  }, [members]);

  const userOptions = useMemo(() => {
    const memberIds = new Set((members ?? []).map((m) => m.user));
    return (users?.results ?? []).filter((u) => !memberIds.has(u.id));
  }, [users, members]);

  return (
    <Drawer anchor="left" open onClose={onClose} sx={{ '& .MuiDrawer-paper': { width: { xs: '100%', sm: 520 } } }} aria-label="اعضای پروژه">
      <Stack spacing={0} sx={{ height: '100%' }}>
        <Stack direction="row" alignItems="center" gap={1} sx={{ px: 3, py: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
          <Typography variant="h6" fontWeight={700} sx={{ flexGrow: 1 }}>
            اعضای پروژه — {projectName}
          </Typography>
          <IconButton onClick={onClose} aria-label="بستن"><Close /></IconButton>
        </Stack>

        <Box sx={{ flexGrow: 1, overflowY: 'auto', p: 3 }}>
          {canManage && (
            <>
              <Typography variant="subtitle2" fontWeight={700} mb={1}>افزودن عضو</Typography>
              <Stack direction="row" gap={1} mb={2} flexWrap="wrap">
                <TextField
                  select
                  size="small"
                  fullWidth
                  label="کاربر"
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  sx={{ flex: 1, minWidth: 180 }}
                >
                  <MenuItem value="">انتخاب کاربر...</MenuItem>
                  {userOptions.map((u) => (
                    <MenuItem key={u.id} value={String(u.id)}>
                      {u.first_name || u.last_name ? `${u.first_name} ${u.last_name}`.trim() : u.username} ({u.role_display})
                    </MenuItem>
                  ))}
                </TextField>
                <TextField select size="small" label="نقش" value={memberRole} onChange={(e) => setMemberRole(e.target.value as ProjectMemberRole)} sx={{ minWidth: 140 }}>
                  {ROLE_OPTIONS.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                </TextField>
                <Button
                  variant="contained"
                  startIcon={<PersonAdd />}
                  disabled={!userId || addMutation.isPending}
                  onClick={() => addMutation.mutate()}
                >
                  افزودن
                </Button>
              </Stack>
              <Divider sx={{ mb: 2 }} />
            </>
          )}

          {isLoading && <Typography color="text.secondary">در حال بارگذاری...</Typography>}
          {!isLoading && (members ?? []).length === 0 && (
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