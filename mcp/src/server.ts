import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { SelfosMcpConfig } from './config.ts'
import { SelfosClient } from './client.ts'
import { SECTIONS } from './sections.ts'
import { CUSTOM_ENDPOINTS, catalogByGroup } from './catalog.ts'
import { registerTools } from './tools.ts'

export function createSelfosMcpServer(config: SelfosMcpConfig): {
  server: McpServer
  client: SelfosClient
} {
  const client = new SelfosClient(config)
  const server = new McpServer({
    name: 'selfos',
    version: '0.3.0',
  })

  server.registerResource(
    'sections',
    'selfos://sections',
    {
      description: 'All SelfOS admin sections (ids, titles, API paths, groups)',
      mimeType: 'application/json',
    },
    async () => ({
      contents: [
        {
          uri: 'selfos://sections',
          mimeType: 'application/json',
          text: JSON.stringify(SECTIONS, null, 2),
        },
      ],
    }),
  )

  server.registerResource(
    'config',
    'selfos://config',
    {
      description: 'MCP connection settings (no secrets)',
      mimeType: 'application/json',
    },
    async () => ({
      contents: [
        {
          uri: 'selfos://config',
          mimeType: 'application/json',
          text: JSON.stringify(
            {
              api_url: config.apiUrl,
              local_only: config.localOnly,
              allow_writes: config.allowWrites,
              allow_deletes: config.allowDeletes,
              allow_dangerous: config.allowDangerous,
              mcp_host: config.mcpHost,
              mcp_port: config.mcpPort,
              custom_endpoints: CUSTOM_ENDPOINTS.length,
              entity_sections: SECTIONS.length,
            },
            null,
            2,
          ),
        },
      ],
    }),
  )

  server.registerResource(
    'api-catalog',
    'selfos://api-catalog',
    {
      description: 'Full custom API endpoint catalog grouped by domain',
      mimeType: 'application/json',
    },
    async () => ({
      contents: [
        {
          uri: 'selfos://api-catalog',
          mimeType: 'application/json',
          text: JSON.stringify(
            {
              count: CUSTOM_ENDPOINTS.length,
              by_group: catalogByGroup(),
              endpoints: CUSTOM_ENDPOINTS,
            },
            null,
            2,
          ),
        },
      ],
    }),
  )

  registerTools(server, client)
  return { server, client }
}
