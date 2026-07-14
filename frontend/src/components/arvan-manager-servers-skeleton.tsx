import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

type ArvanManagerServersSkeletonProps = {
  rows?: number
}

function ArvanManagerServerRowSkeleton() {
  return (
    <TableRow>
      <TableCell>
        <Skeleton className="h-5 w-16" />
      </TableCell>
      <TableCell>
        <Skeleton className="mb-1 h-4 w-32" />
        <Skeleton className="h-3 w-24" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-4 w-28" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-4 w-20" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-5 w-14" />
      </TableCell>
      <TableCell>
        <Skeleton className="size-8 rounded-md" />
      </TableCell>
    </TableRow>
  )
}

export function ArvanManagerServersSkeleton({
  rows = 6,
}: ArvanManagerServersSkeletonProps) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-[6.5rem]">Plan</TableHead>
          <TableHead className="min-w-[10rem]">Name</TableHead>
          <TableHead>IPv4</TableHead>
          <TableHead className="w-[6.5rem]">Region</TableHead>
          <TableHead className="w-[6.5rem]">Status</TableHead>
          <TableHead className="w-[3rem]" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {Array.from({ length: rows }, (_, index) => (
          <ArvanManagerServerRowSkeleton key={index} />
        ))}
      </TableBody>
    </Table>
  )
}

export function ArvanManagerWorkspaceHeaderSkeleton() {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 space-y-2">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-4 w-64" />
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-8 w-32" />
      </div>
    </div>
  )
}