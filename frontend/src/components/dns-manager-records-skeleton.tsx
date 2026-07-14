import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

type DnsManagerRecordsSkeletonProps = {
  rows?: number
}

function DnsManagerRecordRowSkeleton() {
  return (
    <TableRow>
      <TableCell>
        <Skeleton className="h-5 w-10 rounded-full" />
      </TableCell>
      <TableCell>
        <Skeleton className="mb-1.5 h-4 w-24" />
        <Skeleton className="h-3 w-36" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-4 w-full max-w-[16rem]" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-4 w-16" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-4 w-10" />
      </TableCell>
      <TableCell>
        <Skeleton className="ml-auto size-8 rounded-md" />
      </TableCell>
    </TableRow>
  )
}

export function DnsManagerRecordsSkeleton({
  rows = 6,
}: DnsManagerRecordsSkeletonProps) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-[5.5rem]">Type</TableHead>
          <TableHead className="min-w-[10rem]">Name</TableHead>
          <TableHead>Content</TableHead>
          <TableHead className="w-[7rem]">Proxy</TableHead>
          <TableHead className="w-[5.5rem]">TTL</TableHead>
          <TableHead className="w-[3rem]" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {Array.from({ length: rows }, (_, index) => (
          <DnsManagerRecordRowSkeleton key={index} />
        ))}
      </TableBody>
    </Table>
  )
}

export function DnsManagerWorkspaceHeaderSkeleton() {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-center gap-2">
          <Skeleton className="h-7 w-40" />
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