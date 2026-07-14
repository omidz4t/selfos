import { createFileRoute } from '@tanstack/react-router'

import { ProjectManagerWorkspace } from '@/components/project-manager-workspace'
import {
  parseProjectManagerView,
  type ProjectManagerViewId,
} from '@/lib/project-manager-views'

export const Route = createFileRoute('/projects/manager/$projectId')({
  validateSearch: (search): { view: ProjectManagerViewId } => ({
    view: parseProjectManagerView(
      search && typeof search === 'object'
        ? (search as { view?: unknown }).view
        : undefined,
    ),
  }),
  component: ProjectManagerProjectPage,
})

function ProjectManagerProjectPage() {
  const { projectId } = Route.useParams()
  const search = Route.useSearch()
  const view = parseProjectManagerView(search?.view)
  return <ProjectManagerWorkspace projectId={projectId} view={view} />
}
