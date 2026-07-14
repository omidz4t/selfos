import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'

import { LinodeManagerWorkspace } from '@/components/linode-manager-workspace'
import { normalizeLinodeInstanceId } from '@/lib/linode-manager-instance-id'

const searchSchema = z.object({
  instance: z
    .union([z.string(), z.number()])
    .optional()
    .transform((value) => normalizeLinodeInstanceId(value)),
})

export const Route = createFileRoute('/servers/linode-manager/$accountId')({
  validateSearch: searchSchema,
  component: LinodeManagerAccountPage,
})

function LinodeManagerAccountPage() {
  const { accountId } = Route.useParams()
  const { instance } = Route.useSearch()
  return (
    <LinodeManagerWorkspace accountId={accountId} selectedInstanceId={instance} />
  )
}