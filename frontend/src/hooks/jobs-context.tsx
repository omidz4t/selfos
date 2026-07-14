/**
 * Back-compat re-exports. Prefer importing from `@/hooks/use-jobs`.
 * Kept so any residual `@/hooks/jobs-context` imports resolve to the same
 * singleton JobsContext as `use-jobs` (avoids dual-context HMR crashes).
 */
export { JOBS_QUERY_KEY, JobsProvider, useJobs } from '@/hooks/use-jobs'
