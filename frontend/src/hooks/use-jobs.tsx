import * as React from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'

import { JobsSheet } from '@/components/jobs-sheet'
import { ApiError } from '@/lib/api'
import {
  fetchBackgroundJobs,
  isActiveJobStatus,
  isTerminalJobStatus,
  type BackgroundJob,
  type BackgroundJobStatus,
} from '@/lib/background-jobs-api'
import { notify } from '@/lib/notifications'

export const JOBS_QUERY_KEY = ['background-jobs'] as const

const EMPTY_JOBS: BackgroundJob[] = []

type JobsContextValue = {
  jobs: BackgroundJob[]
  activeCount: number
  sheetOpen: boolean
  setSheetOpen: React.Dispatch<React.SetStateAction<boolean>>
  refreshJobs: () => void
}

/**
 * Singleton context so Vite HMR / dual module graphs cannot create a second
 * JobsContext instance (which surfaces as "useJobs must be used within JobsProvider").
 */
const GLOBAL_JOBS_CONTEXT_KEY = '__selfos_jobs_context__' as const

function getJobsContext(): React.Context<JobsContextValue | null> {
  const globalStore = globalThis as typeof globalThis & {
    [GLOBAL_JOBS_CONTEXT_KEY]?: React.Context<JobsContextValue | null>
  }
  if (!globalStore[GLOBAL_JOBS_CONTEXT_KEY]) {
    globalStore[GLOBAL_JOBS_CONTEXT_KEY] =
      React.createContext<JobsContextValue | null>(null)
  }
  return globalStore[GLOBAL_JOBS_CONTEXT_KEY]
}

const JobsContext = getJobsContext()

export function JobsProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient()
  const [sheetOpen, setSheetOpen] = React.useState(false)
  const seenTerminalJobsRef = React.useRef(new Set<string>())
  const previousStatusRef = React.useRef(new Map<string, BackgroundJobStatus>())
  const initializedRef = React.useRef(false)

  const jobsQuery = useQuery({
    queryKey: JOBS_QUERY_KEY,
    queryFn: () => fetchBackgroundJobs(),
    retry: (failureCount, error) => {
      if (error instanceof ApiError && error.status === 404) {
        return false
      }
      return failureCount < 1
    },
    refetchInterval: (query) => {
      const error = query.state.error
      if (error instanceof ApiError && error.status === 404) {
        return false
      }
      const data = query.state.data
      if (!data) {
        return 5_000
      }
      return data.active_count > 0 ? 3_000 : 15_000
    },
  })

  const jobs = jobsQuery.data?.jobs ?? EMPTY_JOBS
  const activeCount = jobsQuery.data?.active_count ?? 0

  React.useEffect(() => {
    if (!jobsQuery.isFetched) {
      return
    }

    for (const job of jobs) {
      const previousStatus = previousStatusRef.current.get(job.id)
      previousStatusRef.current.set(job.id, job.status)

      if (!isTerminalJobStatus(job.status)) {
        continue
      }

      if (!initializedRef.current) {
        seenTerminalJobsRef.current.add(job.id)
        continue
      }

      if (seenTerminalJobsRef.current.has(job.id)) {
        continue
      }

      const transitionedFromActive =
        previousStatus !== undefined && isActiveJobStatus(previousStatus)

      if (!transitionedFromActive) {
        seenTerminalJobsRef.current.add(job.id)
        continue
      }

      seenTerminalJobsRef.current.add(job.id)

      if (job.status === 'completed') {
        notify.success(job.message ?? job.title)
      } else {
        notify.error(job.message ?? `${job.title} failed`)
      }
    }

    initializedRef.current = true
  }, [jobs, jobsQuery.isFetched])

  const refreshJobs = React.useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: JOBS_QUERY_KEY })
  }, [queryClient])

  const value = React.useMemo(
    () => ({
      jobs,
      activeCount,
      sheetOpen,
      setSheetOpen,
      refreshJobs,
    }),
    [jobs, activeCount, sheetOpen, refreshJobs],
  )

  return (
    <JobsContext.Provider value={value}>
      {children}
      <JobsSheet />
    </JobsContext.Provider>
  )
}

export function useJobs() {
  const context = React.useContext(JobsContext)
  if (!context) {
    throw new Error('useJobs must be used within JobsProvider')
  }
  return context
}
