import type { GridColDef, GridValidRowModel } from '@mui/x-data-grid';
import { StatusChip } from './StatusChip';
import { formatDate } from '../../core/utils/format';

type ColumnOptions<T extends GridValidRowModel> = Partial<GridColDef<T>>;

/** ستون تاریخ (با یا بدون ساعت) با قالب‌بندی مشترک. */
export function dateColumn<T extends GridValidRowModel>(
  field: string,
  headerName: string,
  { withTime = false, ...options }: ColumnOptions<T> & { withTime?: boolean } = {},
): GridColDef<T> {
  return {
    field,
    headerName,
    width: 150,
    renderCell: (p) => formatDate(p.value as string, withTime),
    ...options,
  };
}

/** ستون بولین با نمایش بله/خیر. */
export function boolColumn<T extends GridValidRowModel>(
  field: string,
  headerName: string,
  options: ColumnOptions<T> = {},
): GridColDef<T> {
  return {
    field,
    headerName,
    width: 90,
    renderCell: (p) => (p.value ? 'بله' : 'خیر'),
    ...options,
  };
}

/** ستون وضعیت/اولویت با تراشه رنگی. */
export function statusColumn<T extends GridValidRowModel>(
  field: string,
  headerName: string,
  options: ColumnOptions<T> = {},
): GridColDef<T> {
  return {
    field,
    headerName,
    width: 130,
    renderCell: (p) => <StatusChip value={p.value as string} />,
    ...options,
  };
}
