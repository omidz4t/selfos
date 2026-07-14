import { createFileRoute, Link, notFound } from '@tanstack/react-router'

import { EntityDetailView } from '@/components/entity-detail-view'
import { isEntityId } from '@/lib/entity-id'
import { supportsEntityRecordPage } from '@/lib/entity-record-route'
import { sectionRoute } from '@/lib/section-route'
import { findSection } from '@/sections'
import { Button } from '@/components/ui/button'

export const Route = createFileRoute('/$sectionId/$recordId')({
  beforeLoad: ({ params }) => {
    const sectionId = params.sectionId.trim().toLowerCase()
    const recordId = params.recordId.trim()

    if (!supportsEntityRecordPage(sectionId) || !isEntityId(recordId)) {
      throw notFound()
    }
  },
  component: EntityRecordPage,
  notFoundComponent: EntityRecordNotFound,
})

function EntityRecordNotFound() {
  const { sectionId, recordId } = Route.useParams()

  return (
    <div className="flex flex-col items-center justify-center gap-4 px-6 py-24 text-center">
      <h1 className="text-lg font-semibold">Record not found</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        No record at{' '}
        <span className="font-medium text-foreground">
          /{sectionId}/{recordId}
        </span>
        . It may have been deleted or the URL is invalid.
      </p>
      <Button asChild variant="outline">
        <Link {...sectionRoute(sectionId)}>
          Back to {findSection(sectionId)?.title ?? 'section'}
        </Link>
      </Button>
    </div>
  )
}

function EntityRecordPage() {
  const { sectionId: rawSectionId, recordId: rawRecordId } = Route.useParams()
  const sectionId = rawSectionId.trim().toLowerCase()
  const recordId = rawRecordId.trim()
  const section = findSection(sectionId)!

  return <EntityDetailView section={section} recordId={recordId} />
}