import type { Role } from '../types';

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'مدیر سیستم',
  lab_manager: 'مدیر آزمایشگاه',
  quality_manager: 'مدیر کنترل کیفیت',
  engineer: 'مهندس',
  technician: 'تکنسین',
  operator: 'اپراتور',
  requester: 'درخواست‌دهنده',
  reception: 'پذیرش',
  client: 'مشتری',
  readonly: 'فقط‌خواندنی',
  factory_manager: 'مدیر کارخانه',
  supervisor: 'مهندس ناظر',
};

export const WRITE_ROLES: Record<string, Role[]> = {
  projects: ['admin', 'lab_manager', 'supervisor'],
  samples: ['admin', 'lab_manager', 'technician', 'operator', 'reception'],
  clients: ['admin', 'lab_manager', 'reception'],
  factories: ['admin', 'factory_manager'],
  requests: ['admin', 'lab_manager', 'engineer', 'operator', 'requester', 'reception'],
  tests: ['admin', 'lab_manager', 'technician', 'operator', 'quality_manager'],
  equipment: ['admin', 'lab_manager'],
  curing: ['admin', 'lab_manager', 'technician', 'operator'],
  reports: ['admin', 'lab_manager', 'engineer', 'supervisor', 'quality_manager'],
  criteria: ['admin', 'lab_manager', 'quality_manager'],
  users: ['admin', 'lab_manager'],
  catalog: ['admin', 'lab_manager', 'quality_manager'],
  files: ['admin', 'lab_manager', 'technician', 'operator', 'reception', 'engineer'],
  activity: ['admin'],
};

export function canWrite(role: Role | undefined, resource: keyof typeof WRITE_ROLES): boolean {
  if (!role) return false;
  return WRITE_ROLES[resource]?.includes(role) ?? false;
}

export function canAccess(role: Role | undefined, resource: string): boolean {
  if (!role) return false;
  if (resource === 'users' || resource === 'activity') return role === 'admin' || role === 'lab_manager';
  if (resource === 'factories') return ['lab_manager', 'factory_manager'].includes(role);
  if (resource === 'clients') return ['lab_manager', 'reception', 'client'].includes(role);
  return true;
}