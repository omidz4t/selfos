import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/$sectionId/add')({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: '/$sectionId',
      params: { sectionId: params.sectionId },
      search: { add: '1' },
    })
  },
})