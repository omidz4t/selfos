export type FieldKind =
  | 'text'
  | 'secret'
  | 'textarea'
  | 'number'
  | 'boolean'
  | 'date'
  | 'select'
  | 'relation'
  | 'taggable_type'
  | 'color'
  | 'emoji'
  | 'person_icon'
  | 'person_photo'

export type FormField = {
  name: string
  label: string
  kind: FieldKind
  required: boolean
  relationPath?: string
  labelFields?: string[]
  options?: { value: string; label: string }[]
}

export type FormSchema = {
  fields: FormField[]
}

export type FormValues = Record<string, string | boolean>

export type OpenApiSchema = {
  type?: string
  format?: string
  $ref?: string
  required?: string[]
  properties?: Record<string, OpenApiSchema>
  enum?: string[]
}

export type OpenApiSpec = {
  paths: Record<
    string,
    {
      post?: {
        requestBody?: {
          content?: {
            'application/json'?: {
              schema?: OpenApiSchema
            }
          }
        }
      }
    }
  >
  components?: {
    schemas?: Record<string, OpenApiSchema>
  }
}