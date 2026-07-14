import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

type LinodeManagerInstancesSkeletonProps = {
  rows?: number
}

function LinodeManagerInstanceRowSkeleton() {
  return (
    <TableRow>
      <TableCell>
        <Skeleton className="h-5 w-16 rounded-full" />
      </TableCell>
      <TableCell>
        <Skeleton className="mb-1.5 h-4 w-28" />
        <Skeleton className="h-3 w-20" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-4 w-28" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-4 w-20" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-5 w-16 rounded-full" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-4 w-10" />
      </TableCell>
    </TableRow>
  )
}

export function LinodeManagerInstancesSkeleton({
  rows = 6,
}: LinodeManagerInstancesSkeletonProps) {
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
          <LinodeManagerInstanceRowSkeleton key={index} />
        ))}
      </TableBody>
    </Table>
  )
}

export function LinodeManagerWorkspaceHeaderSkeleton() {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-center gap-2">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-5 w-14 rounded-full" />
        </div>
        <Skeleton className="h-4 w-56" />
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-8 w-28" />
      </div>
    </div>
  )
}