import { apiGet } from '@/lib/api'
import type { OpenApiSchema, OpenApiSpec } from './types'

let cachedSpec: OpenApiSpec | null = null

export async function fetchOpenApiSpec(): Promise<OpenApiSpec> {
  if (cachedSpec) {
    return cachedSpec
  }
  cachedSpec = await apiGet<OpenApiSpec>('/api-docs/openapi.json')
  return cachedSpec
}

export function resolveSchema(
  spec: OpenApiSpec,
  schema: OpenApiSchema,
): OpenApiSchema {
  if (schema.$ref) {
    const name = schema.$ref.split('/').pop()
    if (!name || !spec.components?.schemas?.[name]) {
      throw new Error(`Unknown schema ref: ${schema.$ref}`)
    }
    return resolveSchema(spec, spec.components.schemas[name])
  }
  return schema
}

export function getCreateSchema(
  spec: OpenApiSpec,
  sectionPath: string,
): OpenApiSchema {
  const post = spec.paths[sectionPath]?.post
  const schema = post?.requestBody?.content?.['application/json']?.schema
  if (!schema) {
    throw new Error(`No POST schema for ${sectionPath}`)
  }
  return resolveSchema(spec, schema)
}