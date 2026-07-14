import { useQuery } from '@tanstack/react-query'

import { fetchOpenApiSpec } from './openapi'
import { buildFormSchema } from './schema'
import type { FormSchema } from './types'

export function useFormSchema(
  sectionPath: string | undefined,
  enabled = true,
) {
  return useQuery({
    queryKey: ['form-schema', sectionPath],
    enabled: Boolean(sectionPath) && enabled,
    queryFn: async (): Promise<FormSchema> => {
      if (!sectionPath) {
        throw new Error('Missing section path')
      }
      const spec = await fetchOpenApiSpec()
      return buildFormSchema(spec, sectionPath)
    },
    staleTime: 60_000,
  })
}