import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'

import { ArvanManagerWorkspace } from '@/components/arvan-manager-workspace'
import { normalizeArvanServerId } from '@/lib/arvan-manager-server-id'

const searchSchema = z.object({
  server: z
    .union([z.string(), z.number()])
    .optional()
    .transform((value) => normalizeArvanServerId(value)),
})

export const Route = createFileRoute('/servers/arvan-manager/$accountId')({
  validateSearch: searchSchema,
  component: ArvanManagerAccountPage,
})

function ArvanManagerAccountPage() {
  const { accountId } = Route.useParams()
  const { server } = Route.useSearch()
  return (
    <ArvanManagerWorkspace accountId={accountId} selectedServerId={server} />
  )
}