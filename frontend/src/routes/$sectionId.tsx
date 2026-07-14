import * as React from 'react'
import {
  createFileRoute,
  Link,
  notFound,
  Outlet,
  redirect,
  useNavigate,
  useRouterState,
} from '@tanstack/react-router'
import { z } from 'zod'

import { SectionChangelist } from '@/components/section-changelist'
import { parseEntityRecordPath } from '@/lib/entity-record-route'
import { SSH_TEST_DOCKER_NAME } from '@/lib/ssh-ws'
import { findSection } from '@/sections'
import { Button } from '@/components/ui/button'

/** Normalize `?add=` so JSON-encoded `"1"` / boolean / number all open the create modal. */
function parseAddFlag(value: unknown): '1' | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined
  }
  // Router JSON search may leave surrounding quotes if double-encoded.
  const raw = String(value).trim().replace(/^"+|"+$/g, '')
  if (raw === '1' || raw.toLowerCase() === 'true') {
    return '1'
  }
  return undefined
}

const searchSchema = z.object({
  add: z
    .union([z.string(), z.number(), z.boolean()])
    .optional()
    .transform(parseAddFlag),
})

export const Route = createFileRoute('/$sectionId')({
  validateSearch: searchSchema,
  beforeLoad: ({ params, location }) => {
    const normalized = params.sectionId.trim().toLowerCase()

    if (normalized === SSH_TEST_DOCKER_NAME) {
      throw redirect({
        to: '/$sectionId',
        params: { sectionId: 'servers' },
        search: {},
        replace: true,
      })
    }

    if (normalized !== params.sectionId && findSection(normalized)) {
      const rawSearch =
        typeof location.search === 'object' && location.search !== null
          ? (location.search as { add?: unknown })
          : undefined
      const add = parseAddFlag(rawSearch?.add)
      throw redirect({
        to: '/$sectionId',
        params: { sectionId: normalized },
        search: add ? { add } : {},
        replace: true,
      })
    }

    if (!findSection(normalized)) {
      throw notFound()
    }
  },
  component: SectionPage,
  notFoundComponent: SectionNotFound,
})

function SectionNotFound() {
  const { sectionId } = Route.useParams()

  return (
    <div className="flex flex-col items-center justify-center gap-4 px-6 py-24 text-center">
      <h1 className="text-lg font-semibold">Section not found</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        No section named <span className="font-medium text-foreground">{sectionId}</span> exists.
        Check the sidebar or use Ctrl+K to jump to a valid section.
      </p>
      <Button asChild variant="outline">
        <Link to="/">Back to dashboard</Link>
      </Button>
    </div>
  )
}

function isRecordDetailPath(sectionId: string, pathname: string): boolean {
  const parsed = parseEntityRecordPath(pathname)
  return parsed?.sectionId === sectionId.trim().toLowerCase()
}

function SectionPage() {
  const { sectionId: rawSectionId } = Route.useParams()
  const sectionId = rawSectionId.trim().toLowerCase()
  const { add } = Route.useSearch()
  const navigate = useNavigate()
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const section = findSection(sectionId)!

  const handleAddOpenChange = React.useCallback(
    (open: boolean) => {
      // Always pass an explicit search object so `add` is cleared on close
      // (empty `{}` replaces prior search; omit can leave stale params).
      navigate({
        to: '/$sectionId',
        params: { sectionId },
        search: open ? { add: '1' } : {},
        replace: true,
      })
    },
    [navigate, sectionId],
  )

  if (isRecordDetailPath(sectionId, pathname)) {
    return <Outlet />
  }

  const addOpen = add === '1'

  return (
    <SectionChangelist
      key={section.id}
      section={section}
      addOpen={addOpen}
      onAddOpenChange={handleAddOpenChange}
    />
  )
}