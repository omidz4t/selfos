/**
 * Minimal OpenAPI snapshot so form-builder create modals work in demo mode.
 * Not a full production OpenAPI — only Create schemas for common sections.
 */

function stringProp(description?: string) {
  return { type: ['string', 'null'] as const, description }
}

function requiredString() {
  return { type: 'string' as const }
}

function numberProp() {
  return { type: ['number', 'null'] as const }
}

function requiredNumber() {
  return { type: 'number' as const, format: 'double' as const }
}

function boolProp() {
  return { type: ['boolean', 'null'] as const }
}

function pathItem(createSchema: string, tag: string) {
  return {
    post: {
      tags: [tag],
      requestBody: {
        content: {
          'application/json': {
            schema: { $ref: `#/components/schemas/${createSchema}` },
          },
        },
      },
      responses: { '200': { description: 'ok' } },
    },
    get: {
      tags: [tag],
      responses: { '200': { description: 'list' } },
    },
  }
}

export function buildDemoOpenApi(): Record<string, unknown> {
  const schemas: Record<string, unknown> = {
    CreatePerson: {
      type: 'object',
      required: ['full_name'],
      properties: {
        full_name: requiredString(),
        email: stringProp(),
        phone: stringProp(),
        role: stringProp(),
        emoji: stringProp(),
        notes: stringProp(),
      },
    },
    CreateProject: {
      type: 'object',
      required: ['name'],
      properties: {
        name: requiredString(),
        description: stringProp(),
        status: stringProp(),
        color: stringProp(),
        notes: stringProp(),
      },
    },
    CreatePayout: {
      type: 'object',
      required: ['name', 'person_id', 'amount'],
      properties: {
        name: requiredString(),
        person_id: requiredString(),
        project_id: stringProp(),
        amount: requiredNumber(),
        currency: stringProp(),
        frequency: {
          type: 'string',
          enum: [
            'weekly',
            'biweekly',
            'monthly',
            'quarterly',
            'yearly',
            'one_time',
          ],
        },
        payment_day: { type: ['integer', 'null'], format: 'int64' },
        status: {
          type: 'string',
          enum: ['active', 'paused', 'ended'],
        },
        start_date: stringProp(),
        next_payment_date: stringProp(),
        end_date: stringProp(),
        description: stringProp(),
        notes: stringProp(),
      },
    },
    CreateSubscription: {
      type: 'object',
      required: ['name', 'amount'],
      properties: {
        name: requiredString(),
        description: stringProp(),
        person_id: stringProp(),
        amount: requiredNumber(),
        currency: stringProp(),
        billing_cycle: {
          type: 'string',
          enum: ['weekly', 'monthly', 'quarterly', 'yearly'],
        },
        status: {
          type: 'string',
          enum: ['active', 'paused', 'cancelled', 'trial'],
        },
        next_billing_date: stringProp(),
        auto_renew: boolProp(),
        category: stringProp(),
        url: stringProp(),
        notes: stringProp(),
      },
    },
    CreateTag: {
      type: 'object',
      required: ['name'],
      properties: {
        name: requiredString(),
        color: stringProp(),
        description: stringProp(),
      },
    },
    CreateWallet: {
      type: 'object',
      required: ['name', 'network', 'address'],
      properties: {
        name: requiredString(),
        network: requiredString(),
        address: requiredString(),
        person_id: stringProp(),
        is_active: boolProp(),
        notes: stringProp(),
      },
    },
    CreateDomain: {
      type: 'object',
      required: ['name'],
      properties: {
        name: requiredString(),
        status: stringProp(),
        owner_person_id: stringProp(),
        expiry_date: stringProp(),
        renewal_price: numberProp(),
        notes: stringProp(),
      },
    },
    CreateServer: {
      type: 'object',
      required: ['name'],
      properties: {
        name: requiredString(),
        hostname: stringProp(),
        status: stringProp(),
        ipv4: stringProp(),
        monthly_cost: numberProp(),
        notes: stringProp(),
      },
    },
    CreateProvider: {
      type: 'object',
      required: ['name'],
      properties: {
        name: requiredString(),
        website: stringProp(),
        notes: stringProp(),
      },
    },
    CreateExchangeRate: {
      type: 'object',
      required: ['from_currency', 'to_currency', 'rate', 'rate_date'],
      properties: {
        from_currency: requiredString(),
        to_currency: requiredString(),
        rate: requiredNumber(),
        rate_date: requiredString(),
        source: stringProp(),
        notes: stringProp(),
      },
    },
  }

  const paths: Record<string, unknown> = {
    '/api/v1/people': pathItem('CreatePerson', 'people'),
    '/api/v1/projects': pathItem('CreateProject', 'projects'),
    '/api/v1/payouts': pathItem('CreatePayout', 'payouts'),
    '/api/v1/subscriptions': pathItem('CreateSubscription', 'subscriptions'),
    '/api/v1/tags': pathItem('CreateTag', 'tags'),
    '/api/v1/wallets': pathItem('CreateWallet', 'wallets'),
    '/api/v1/domains': pathItem('CreateDomain', 'domains'),
    '/api/v1/servers': pathItem('CreateServer', 'servers'),
    '/api/v1/providers': pathItem('CreateProvider', 'providers'),
    '/api/v1/exchange-rates': pathItem('CreateExchangeRate', 'exchange-rates'),
  }

  return {
    openapi: '3.1.0',
    info: {
      title: 'SelfOS Demo API',
      version: '0.1.0-demo',
      description: 'Minimal OpenAPI for SelfOS demo mode (IndexedDB).',
    },
    paths,
    components: { schemas },
  }
}
