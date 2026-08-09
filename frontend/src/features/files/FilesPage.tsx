import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Box,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogContent,
  IconButton,
  ImageList,
  ImageListItem,
  ImageListItemBar,
  InputAdornment,
  MenuItem,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import { Delete, Download, Preview, Search as SearchIcon, TableRows, ViewModule } from '@mui/icons-material';
import { fileApi } from '../../core/services/platform';
import { useApp } from '../../core/contexts/AppContext';
import { usePageTitle } from '../../core/hooks/usePageTitle';
import { FileUpload } from '../../shared/components/FileUpload';
import { formatJalali } from '../../core/utils/jalali';
import { useSnackbar } from 'notistack';
import { getErrorMessage, downloadFile } from '../../core/api/client';
import { ConfirmDialog } from '../../shared/components/ConfirmDialog';
import { EmptyState, ErrorState } from '../../shared/components/States';
import type { AppFile, FileContentType } from '../../core/types';

const IMAGE_TYPES = ['jpg', 'jpeg', 'png', 'gif', 'webp'];
const PDF_TYPES = ['pdf'];
const VIDEO_TYPES = ['mp4', 'mov'];

const CONTENT_LABELS: Record<FileContentType, string> = {
  project: 'پروژه',
  sample: 'نمونه',
  report: 'گزارش',
  testexecution: 'اجرای آزمون',
  labrequest: 'درخواست آزمایشگاهی',
  equipment: 'دستگاه',
};

const toFa = (n: number | string) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

function fileKind(type: string): 'image' | 'pdf' | 'video' | 'other' {
  if (IMAGE_TYPES.includes(type)) return 'image';
  if (PDF_TYPES.includes(type)) return 'pdf';
  if (VIDEO_TYPES.includes(type)) return 'video';
  return 'other';
}

function FilePreview({ file }: { file: AppFile }) {
  const kind = fileKind(file.file_type);
  if (kind === 'image') {
    return <DialogContent sx={{ p: 0 }}><Box component="img" src={file.url} alt={file.original_name} sx={{ maxWidth: '100%', maxHeight: '80vh', display: 'block' }} /></DialogContent>;
  }
  if (kind === 'pdf') {
    return <DialogContent sx={{ p: 0, height: '80vh' }}><iframe src={file.url} title={file.original_name} style={{ width: '100%', height: '100%', border: 'none' }} /></DialogContent>;
  }
  if (kind === 'video') {
    return <DialogContent sx={{ p: 0 }}><Box component="video" src={file.url} controls sx={{ width: '100%', maxHeight: '80vh' }} /></DialogContent>;
  }
  return <DialogContent><Typography>پیش‌نمایش برای این نوع فایل پشتیبانی نمی‌شود.</Typography></DialogContent>;
}

export default function FilesPage() {
  const { t } = useApp();
  const { enqueueSnackbar } = useSnackbar();
  const qc = useQueryClient();
  usePageTitle(t('nav.files'));

  const [preview, setPreview] = useState<AppFile | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AppFile | null>(null);
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [contentFilter, setContentFilter] = useState<string>('');
  const [kindFilter, setKindFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [uploadType, setUploadType] = useState<FileContentType>('sample');
  const [uploadObjectId, setUploadObjectId] = useState<string>('1');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['files'],
    queryFn: () => fileApi.list({ page_size: 200 }),
    staleTime: 15_000,
  });

  const filtered = useMemo(() => {
    const list = data?.results ?? [];
    return list.filter((f) => {
      if (contentFilter && f.content_type !== contentFilter) return false;
      if (kindFilter && fileKind(f.file_type) !== kindFilter) return false;
      if (search.trim() && !f.original_name.toLowerCase().includes(search.trim().toLowerCase())) return false;
      return true;
    });
  }, [data, contentFilter, kindFilter, search]);

  const contentCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const f of data?.results ?? []) m.set(f.content_type, (m.get(f.content_type) ?? 0) + 1);
    return m;
  }, [data]);

  const deleteMutation = useMutation({
    mutationFn: (id: number) => fileApi.remove(id),
    onSuccess: () => {
      enqueueSnackbar(t('messages.deleted'), { variant: 'success' });
      setDeleteTarget(null);
      qc.invalidateQueries({ queryKey: ['files'] });
    },
    onError: (err) => enqueueSnackbar(getErrorMessage(err), { variant: 'error' }),
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ['files'] });

  return (
    <Box className="fadeIn">
      <Stack direction="row" alignItems="center" gap={1} mb={2} flexWrap="wrap">
        <Typography variant="h5" fontWeight={700} sx={{ flexGrow: 1 }}>
          {t('nav.files')}
        </Typography>
        <Chip label={`${toFa(data?.count ?? 0)} فایل`} color="primary" />
        <ToggleButtonGroup size="small" value={view} exclusive onChange={(_, v) => v && setView(v)}>
          <ToggleButton value="grid" aria-label="نمای شبکه"><ViewModule fontSize="small" /></ToggleButton>
          <ToggleButton value="list" aria-label="نمای فهرست"><TableRows fontSize="small" /></ToggleButton>
        </ToggleButtonGroup>
      </Stack>

      {isError && <ErrorState message="خطا در دریافت فایل‌ها" onRetry={() => refetch()} />}

      <Card variant="outlined" sx={{ mb: 2 }}>
        <CardContent sx={{ p: 2 }}>
          <Stack direction={{ xs: 'column', md: 'row' }} gap={1.5} alignItems={{ md: 'center' }}>
            <TextField select size="small" label="نوع پیوند" value={uploadType} onChange={(e) => setUploadType(e.target.value as FileContentType)} sx={{ minWidth: 180 }}>
              {(Object.keys(CONTENT_LABELS) as FileContentType[]).map((ct) => (
                <MenuItem key={ct} value={ct}>{CONTENT_LABELS[ct]}</MenuItem>
              ))}
            </TextField>
            <TextField size="small" label="شناسه شیء" type="number" value={uploadObjectId} onChange={(e) => setUploadObjectId(e.target.value)} sx={{ minWidth: 120 }} />
            <Box sx={{ flexGrow: 1, minWidth: 260 }}>
              <FileUpload contentType={uploadType} objectId={Number(uploadObjectId) || 0} onUploaded={refresh} />
            </Box>
          </Stack>
        </CardContent>
      </Card>

      <Card variant="outlined" sx={{ mb: 2 }}>
        <CardContent sx={{ p: 2 }}>
          <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center">
            <TextField size="small" placeholder="جستجو در نام فایل..." value={search} onChange={(e) => setSearch(e.target.value)}
              slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> } }} sx={{ minWidth: 220 }} />
            <Chip size="small" label="همه انواع" variant={contentFilter === '' ? 'filled' : 'outlined'} color={contentFilter === '' ? 'primary' : 'default'} onClick={() => setContentFilter('')} sx={{ cursor: 'pointer' }} />
            {(Object.keys(CONTENT_LABELS) as FileContentType[]).map((ct) => (
              <Chip key={ct} size="small" label={`${CONTENT_LABELS[ct]} (${toFa(contentCounts.get(ct) ?? 0)})`}
                variant={contentFilter === ct ? 'filled' : 'outlined'} color={contentFilter === ct ? 'primary' : 'default'}
                onClick={() => setContentFilter(contentFilter === ct ? '' : ct)} sx={{ cursor: 'pointer' }} />
            ))}
            <Box sx={{ flexGrow: 1 }} />
            {['all', 'image', 'pdf', 'other'].map((k) => (
              <Chip key={k} size="small" label={k === 'all' ? 'همه فرمت' : k === 'image' ? 'تصویر' : k === 'pdf' ? 'PDF' : 'سایر'}
                variant={kindFilter === (k === 'all' ? '' : k) ? 'filled' : 'outlined'} color={kindFilter === (k === 'all' ? '' : k) ? 'secondary' : 'default'}
                onClick={() => setKindFilter(k === 'all' ? '' : k)} sx={{ cursor: 'pointer' }} />
            ))}
          </Stack>
        </CardContent>
      </Card>

      {isLoading && <Typography color="text.secondary" textAlign="center" py={6}>در حال بارگذاری...</Typography>}
      {!isLoading && !isError && filtered.length === 0 && (
        <Card variant="outlined"><CardContent><EmptyState title="فایلی یافت نشد" description="فیلترها را تغییر دهید یا فایل جدید بارگذاری کنید" /></CardContent></Card>
      )}

      {!isLoading && !isError && view === 'grid' && (
        <ImageList cols={4} gap={12} sx={{ gridTemplateColumns: { xs: 'repeat(2, 1fr) !important', sm: 'repeat(3, 1fr) !important', md: 'repeat(4, 1fr) !important' } }}>
          {filtered.map((file) => (
            <ImageListItem key={file.id}>
              {fileKind(file.file_type) === 'image' ? (
                <Box component="img" src={file.url} alt={file.original_name} loading="lazy"
                  sx={{ height: 150, width: '100%', objectFit: 'cover', borderRadius: 1 }} />
              ) : (
                <Box sx={{ height: 150, display: 'grid', placeItems: 'center', bgcolor: 'action.hover', borderRadius: 1 }}>
                  <Chip label={file.file_type.toUpperCase()} />
                </Box>
              )}
              <ImageListItemBar
                title={file.original_name}
                subtitle={`${CONTENT_LABELS[file.content_type] ?? file.content_type} • ${formatJalali(file.created_at)}`}
                actionIcon={
                  <Stack direction="row">
                    <IconButton onClick={() => setPreview(file)} color="inherit" size="small" aria-label="پیش‌نمایش"><Preview /></IconButton>
                    <IconButton onClick={() => downloadFile(file.url, file.original_name)} color="inherit" size="small" aria-label="دانلود"><Download /></IconButton>
                    <IconButton onClick={() => setDeleteTarget(file)} color="error" size="small" aria-label="حذف"><Delete /></IconButton>
                  </Stack>
                }
              />
            </ImageListItem>
          ))}
        </ImageList>
      )}

      {!isLoading && !isError && view === 'list' && (
        <Card variant="outlined">
          <CardContent>
            <Stack gap={0.5}>
              {filtered.map((file) => (
                <Stack key={file.id} direction="row" alignItems="center" gap={1.5} flexWrap="wrap" sx={{ py: 0.75, borderBottom: '1px solid', borderColor: 'divider' }}>
                  <Chip size="small" label={file.file_type.toUpperCase()} variant="outlined" />
                  <Box sx={{ flex: 1, minWidth: 160 }}>
                    <Typography variant="body2" fontWeight={600} noWrap>{file.original_name}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {CONTENT_LABELS[file.content_type] ?? file.content_type} • {formatJalali(file.created_at, true)}
                    </Typography>
                  </Box>
                  <Stack direction="row" gap={0.5}>
                    <Tooltip title="پیش‌نمایش"><IconButton size="small" onClick={() => setPreview(file)}><Preview fontSize="small" /></IconButton></Tooltip>
                    <Tooltip title="دانلود"><IconButton size="small" onClick={() => downloadFile(file.url, file.original_name)}><Download fontSize="small" /></IconButton></Tooltip>
                    <Tooltip title="حذف"><IconButton size="small" color="error" onClick={() => setDeleteTarget(file)}><Delete fontSize="small" /></IconButton></Tooltip>
                  </Stack>
                </Stack>
              ))}
            </Stack>
          </CardContent>
        </Card>
      )}

      <Dialog open={Boolean(preview)} onClose={() => setPreview(null)} maxWidth="lg">
        {preview && <FilePreview file={preview} />}
      </Dialog>

      <ConfirmDialog open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)} loading={deleteMutation.isPending} />
    </Box>
  );
}