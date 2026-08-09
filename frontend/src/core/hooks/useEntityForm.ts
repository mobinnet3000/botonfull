import { useForm, type DefaultValues, type FieldValues, type UseFormReturn } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { ZodType } from 'zod';

/** فرم react-hook-form با اعتبارسنجی zod و مقادیر اولیه از رکورد در حال ویرایش. */
export function useEntityForm<TValues extends FieldValues>(
  schema: ZodType<TValues>,
  record?: unknown,
  extraDefaults?: Partial<TValues>,
): UseFormReturn<TValues> {
  return useForm<TValues>({
    resolver: zodResolver(schema),
    defaultValues: { ...((record ?? {}) as object), ...(extraDefaults ?? {}) } as DefaultValues<TValues>,
  });
}
