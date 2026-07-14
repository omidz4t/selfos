#!/usr/bin/env bun
/**
 * SelfOS MCP server — local machine only (default).
 *
 * Transports:
 *   stdio (default)     — agent spawns this process
 *   http  (--http)      — Streamable HTTP on 127.0.0.1:8072 for make dev
 *
 * Env:
 *   SELFOS_API_URL / BACKEND_URL / BACKEND_PORT
 *   SELFOS_MCP_ALLOW_WRITES / ALLOW_DELETES / ALLOW_DANGEROUS
 *   SELFOS_MCP_ALLOW_REMOTE   default false — block non-loopback API URLs
 *   MCP_HOST                  default 127.0.0.1 (forced when local-only)
 *   MCP_PORT                  default 8072
 *   MCP_TRANSPORT             stdio | http
 */

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { loadConfig } from './config.ts'
import { createSelfosMcpServer } from './server.ts'
import { CUSTOM_ENDPOINTS } from './catalog.ts'

function resolveTransport(): 'stdio' | 'http' {
  const arg = process.argv.includes('--http')
    ? 'http'
    : process.argv.includes('--stdio')
      ? 'stdio'
      : null
  if (arg) return arg
  const env = (process.env.MCP_TRANSPORT ?? 'stdio').trim().toLowerCase()
  return env === 'http' ? 'http' : 'stdio'
}

async function runStdio() {
  const config = loadConfig()
  const { server } = createSelfosMcpServer(config)
  const transport = new StdioServerTransport()
  await server.connect(transport)
  console.error(
    `SelfOS MCP v0.3 stdio → ${config.apiUrl} (local_only=${config.localOnly}, writes=${config.allowWrites}, deletes=${config.allowDeletes}; ${CUSTOM_ENDPOINTS.length} endpoints)`,
  )
}

async function runHttp() {
  const config = loadConfig()
  const host = config.mcpHost
  const port = config.mcpPort

  const bunServer = Bun.serve({
    hostname: host,
    port,
    async fetch(req) {
      const url = new URL(req.url)

      if (url.pathname === '/health' && req.method === 'GET') {
        return Response.json({
          status: 'ok',
          service: 'selfos-mcp',
          api_url: config.apiUrl,
          local_only: config.localOnly,
          transport: 'http',
        })
      }

      if (url.pathname === '/mcp' || url.pathname === '/mcp/') {
        // Stateless: fresh server + transport per request (works with make dev reloads)
        const transport = new WebStandardStreamableHTTPServerTransport({
          sessionIdGenerator: undefined,
          enableJsonResponse: true,
        })
        const { server } = createSelfosMcpServer(config)
        await server.connect(transport)
        try {
          return await transport.handleRequest(req)
        } finally {
          // leave close to transport lifecycle
        }
      }

      return new Response(
        JSON.stringify({
          error: 'not_found',
          message: 'SelfOS MCP — use POST /mcp or GET /health',
          mcp: `http://${host}:${port}/mcp`,
          api: config.apiUrl,
        }),
        { status: 404, headers: { 'Content-Type': 'application/json' } },
      )
    },
  })

  console.error(
    `SelfOS MCP v0.3 http://${host}:${bunServer.port}/mcp → API ${config.apiUrl} (local_only=${config.localOnly})`,
  )
  console.error(`Health: http://${host}:${bunServer.port}/health`)
}

async function main() {
  const transport = resolveTransport()
  if (transport === 'http') {
    await runHttp()
  } else {
    await runStdio()
  }
}

main().catch((error) => {
  console.error('SelfOS MCP failed to start:', error)
  process.exit(1)
})
