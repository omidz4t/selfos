import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/ssh/$sessionId')({
  component: () => null,
})