import * as React from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { IconFolder } from '@tabler/icons-react'

import { useProjectsList } from '@/hooks/use-projects-list'
import { Button } from '@/components/ui/button'

export const Route = createFileRoute('/projects/manager/')({
  component: ProjectManagerIndexPage,
})

function ProjectManagerIndexPage() {
  const navigate = useNavigate()
  const { data: projects = [], isLoading, error } = useProjectsList()

  React.useEffect(() => {
    if (isLoading || projects.length === 0) {
      return
    }
    const first = projects[0]
    navigate({
      to: '/projects/manager/$projectId',
      params: { projectId: first.id },
      search: { view: 'overview' },
      replace: true,
    })
  }, [projects, isLoading, navigate])

  if (isLoading) {
    return null
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 px-6 py-24 text-center">
        <h2 className="text-lg font-semibold">Projects unavailable</h2>
        <p className="max-w-md text-sm text-muted-foreground">
          Could not load projects. Check the API and try again.
        </p>
      </div>
    )
  }

  if (projects.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 px-6 py-24 text-center">
        <IconFolder className="size-12 text-muted-foreground/50" stroke={1.25} />
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">No projects</h2>
          <p className="max-w-md text-sm text-muted-foreground">
            Create a project to group servers, people, domains, and DNS.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link to="/$sectionId" params={{ sectionId: 'projects' }} search={{ add: 1 }}>
            Create project
          </Link>
        </Button>
      </div>
    )
  }

  return null
}
