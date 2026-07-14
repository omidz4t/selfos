import * as React from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Label,
  ComposedChart,
  Line,
  PolarGrid,
  PolarRadiusAxis,
  RadialBar,
  RadialBarChart,
  XAxis,
  YAxis,
} from 'recharts'

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'
import type {
  LinodeInstanceStatsSeries,
  LinodeInstanceTransferSummary,
} from '@/lib/linode-manager-api'
import { linodeBrandColor } from '@/lib/linode-brand'
import { ApiError } from '@/lib/api'
import { formatApiErrorMessage } from '@/lib/api-error-message'
import { cn } from '@/lib/utils'

const cpuChartConfig = {
  cpu: {
    label: 'CPU',
    color: linodeBrandColor,
  },
} satisfies ChartConfig

const networkChartConfig = {
  netIn: {
    label: 'In',
    color: 'hsl(199 89% 48%)',
  },
  netOut: {
    label: 'Out',
    color: 'hsl(25 95% 53%)',
  },
} satisfies ChartConfig

const transferChartConfig = {
  used: {
    label: 'Used',
    color: linodeBrandColor,
  },
} satisfies ChartConfig

const utilizationSeriesChartClassName =
  'aspect-auto h-[220px] min-h-[220px] min-w-0 w-full'
const utilizationSeriesCardContentClassName =
  'flex flex-1 flex-col px-2 pt-3 pb-3 sm:px-4'
const utilizationSeriesCardHeaderClassName =
  'gap-2 border-b px-4 py-3 sm:min-h-[4.25rem] sm:flex-row sm:items-start sm:justify-between'

function formatTimeLabel(timestamp: number): string {
  return new Date(timestamp * 1000).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatAxisTimeLabel(timestamp: number): string {
  return new Date(timestamp * 1000).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatBytesPerSecond(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return '—'
  }
  if (value >= 1024 * 1024) {
    return `${(value / (1024 * 1024)).toFixed(1)} MB/s`
  }
  if (value >= 1024) {
    return `${(value / 1024).toFixed(1)} KB/s`
  }
  return `${Math.round(value)} B/s`
}

function isTransferSummary(
  value: unknown,
): value is LinodeInstanceTransferSummary {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false
  }
  const row = value as Record<string, unknown>
  return (
    typeof row.used_gb === 'number' ||
    typeof row.used_bytes === 'number' ||
    typeof row.quota_gb === 'number' ||
    typeof row.quota_bytes === 'number'
  )
}

function isStatsSeries(value: unknown): value is LinodeInstanceStatsSeries {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false
  }
  const row = value as Record<string, unknown>
  return Array.isArray(row.points)
}

function utilizationErrorMessage(error: Error | null): string {
  if (!error) {
    return 'Request failed'
  }

  if (error instanceof ApiError && error.status === 404) {
    return 'Utilization API is unavailable. Restart the backend (make dev-stop-all && make dev).'
  }

  return formatApiErrorMessage(error)
}

function formatGigabytes(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return '—'
  }
  if (value >= 100) {
    return `${value.toFixed(0)} GB`
  }
  if (value >= 10) {
    return `${value.toFixed(1)} GB`
  }
  return `${value.toFixed(2)} GB`
}

function buildChartRows(stats?: LinodeInstanceStatsSeries) {
  return [...(stats?.points ?? [])]
    .sort((left, right) => left.timestamp - right.timestamp)
    .map((point) => ({
      timestamp: point.timestamp,
      label: formatTimeLabel(point.timestamp),
      cpu: point.cpu ?? null,
      netIn: point.net_in ?? null,
      netOut: point.net_out ?? null,
    }))
}

type NetworkTrafficChartProps = {
  chartId: string
  rows: ReturnType<typeof buildChartRows>
}

function NetworkTrafficChart({ chartId, rows }: NetworkTrafficChartProps) {
  return (
    <ChartContainer
      config={networkChartConfig}
      className={utilizationSeriesChartClassName}
    >
      <ComposedChart
        accessibilityLayer
        data={rows}
        margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
      >
        <defs>
          <linearGradient
            id={`fillNetIn-${chartId}`}
            x1="0"
            y1="0"
            x2="0"
            y2="1"
          >
            <stop
              offset="0%"
              stopColor="var(--color-netIn)"
              stopOpacity={0.28}
            />
            <stop
              offset="100%"
              stopColor="var(--color-netIn)"
              stopOpacity={0.02}
            />
          </linearGradient>
          <linearGradient
            id={`fillNetOut-${chartId}`}
            x1="0"
            y1="0"
            x2="0"
            y2="1"
          >
            <stop
              offset="0%"
              stopColor="var(--color-netOut)"
              stopOpacity={0.28}
            />
            <stop
              offset="100%"
              stopColor="var(--color-netOut)"
              stopOpacity={0.02}
            />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis
          dataKey="timestamp"
          type="number"
          scale="time"
          domain={['dataMin', 'dataMax']}
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          minTickGap={48}
          fontSize={10}
          tickFormatter={(value) =>
            typeof value === 'number' ? formatTimeLabel(value) : String(value)
          }
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={48}
          fontSize={10}
          tickFormatter={(value) =>
            typeof value === 'number'
              ? formatBytesPerSecond(value)
              : String(value)
          }
        />
        <ChartTooltip
          cursor={{ stroke: 'hsl(var(--border))', strokeWidth: 1 }}
          content={
            <ChartTooltipContent
              indicator="line"
              labelFormatter={(_, payload) => {
                const timestamp = payload?.[0]?.payload?.timestamp
                return typeof timestamp === 'number'
                  ? formatAxisTimeLabel(timestamp)
                  : null
              }}
              formatter={(value) =>
                typeof value === 'number'
                  ? formatBytesPerSecond(value)
                  : value
              }
            />
          }
        />
        <Area
          dataKey="netIn"
          type="monotone"
          fill={`url(#fillNetIn-${chartId})`}
          stroke="none"
          connectNulls
          isAnimationActive={false}
        />
        <Area
          dataKey="netOut"
          type="monotone"
          fill={`url(#fillNetOut-${chartId})`}
          stroke="none"
          connectNulls
          isAnimationActive={false}
        />
        <Line
          dataKey="netIn"
          type="monotone"
          stroke="var(--color-netIn)"
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 3.5, strokeWidth: 0 }}
          connectNulls
          isAnimationActive={false}
        />
        <Line
          dataKey="netOut"
          type="monotone"
          stroke="var(--color-netOut)"
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 3.5, strokeWidth: 0 }}
          connectNulls
          isAnimationActive={false}
        />
      </ComposedChart>
    </ChartContainer>
  )
}

function NetworkChartLegend() {
  return (
    <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
      <span className="inline-flex items-center gap-1.5">
        <span
          className="size-2 rounded-full"
          style={{ backgroundColor: networkChartConfig.netIn.color }}
        />
        In
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span
          className="size-2 rounded-full"
          style={{ backgroundColor: networkChartConfig.netOut.color }}
        />
        Out
      </span>
    </div>
  )
}

type TransferRadialChartProps = {
  transfer: LinodeInstanceTransferSummary
}

function TransferRadialChart({ transfer }: TransferRadialChartProps) {
  const rawPercent =
    typeof transfer.used_percent === 'number' &&
    Number.isFinite(transfer.used_percent)
      ? transfer.used_percent
      : typeof transfer.used_bytes === 'number' &&
          typeof transfer.quota_bytes === 'number' &&
          transfer.quota_bytes > 0
        ? (transfer.used_bytes / transfer.quota_bytes) * 100
        : 0
  const usedPercent = Number.isFinite(rawPercent)
    ? Math.min(Math.max(rawPercent, 0), 100)
    : 0
  const usedLabel = Number.isFinite(usedPercent)
    ? `${usedPercent.toFixed(1)}% used`
    : '— used'
  const chartData = [
    {
      used: usedPercent,
      fill: 'var(--color-used)',
    },
  ]

  return (
    <ChartContainer
      config={transferChartConfig}
      className="mx-auto aspect-square h-[180px] w-full max-w-[220px]"
    >
      <RadialBarChart
        data={chartData}
        startAngle={90}
        endAngle={-270}
        innerRadius={58}
        outerRadius={82}
      >
        <PolarGrid
          gridType="circle"
          radialLines={false}
          stroke="none"
          className="first:fill-muted last:fill-background"
          polarRadius={[64, 52]}
        />
        <RadialBar
          dataKey="used"
          background
          cornerRadius={8}
          max={100}
          fill="var(--color-used)"
        />
        <PolarRadiusAxis tick={false} tickLine={false} axisLine={false}>
          <Label
            content={({ viewBox }) => {
              if (!viewBox || !('cx' in viewBox) || !('cy' in viewBox)) {
                return null
              }

              const cx = viewBox.cx ?? 0
              const cy = viewBox.cy ?? 0

              return (
                <text x={cx} y={cy} textAnchor="middle">
                  <tspan
                    x={cx}
                    y={cy - 6}
                    className="fill-foreground text-xl font-semibold"
                  >
                    {formatGigabytes(transfer.used_gb)}
                  </tspan>
                  <tspan
                    x={cx}
                    y={cy + 14}
                    className="fill-muted-foreground text-[11px]"
                  >
                    of {formatGigabytes(transfer.quota_gb)}
                  </tspan>
                  <tspan
                    x={cx}
                    y={cy + 30}
                    className="fill-muted-foreground text-[10px]"
                  >
                    {usedLabel}
                  </tspan>
                </text>
              )
            }}
          />
        </PolarRadiusAxis>
      </RadialBarChart>
    </ChartContainer>
  )
}

type LinodeManagerUtilizationChartsProps = {
  stats?: LinodeInstanceStatsSeries
  transfer?: LinodeInstanceTransferSummary
  statsLoading?: boolean
  transferLoading?: boolean
  statsError?: Error | null
  transferError?: Error | null
  className?: string
}

export function LinodeManagerUtilizationCharts({
  stats,
  transfer,
  statsLoading = false,
  transferLoading = false,
  statsError = null,
  transferError = null,
  className,
}: LinodeManagerUtilizationChartsProps) {
  const chartId = React.useId().replace(/:/g, '')
  const safeStats = isStatsSeries(stats) ? stats : undefined
  const safeTransfer = isTransferSummary(transfer) ? transfer : undefined
  const chartRows = buildChartRows(safeStats)
  const hasCpu = chartRows.some((row) => row.cpu != null)
  const hasNetwork = chartRows.some(
    (row) => row.netIn != null || row.netOut != null,
  )

  return (
    <section className={cn('space-y-3', className)}>
      <div className="flex items-center gap-2">
        <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Utilization
        </h2>
        <span className="text-[11px] text-muted-foreground">
          Live from Linode API · last 24 hours
        </span>
      </div>

      <div className="grid items-stretch gap-3 sm:grid-cols-2">
        <Card className="gap-0 py-0">
          <CardHeader className="gap-1 border-b px-4 py-3">
            <CardTitle className="text-sm">Monthly transfer</CardTitle>
            <CardDescription className="text-xs">
              Network transfer quota for this instance
            </CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-center px-4 py-4">
            {transferLoading ? (
              <Skeleton className="aspect-square h-[180px] w-full max-w-[220px] rounded-full" />
            ) : transferError ? (
              <p className="text-sm text-destructive">
                {utilizationErrorMessage(transferError)}
              </p>
            ) : safeTransfer ? (
              <TransferRadialChart transfer={safeTransfer} />
            ) : (
              <p className="text-sm text-muted-foreground">
                No transfer data available.
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="flex flex-col gap-0 py-0">
          <CardHeader className={utilizationSeriesCardHeaderClassName}>
            <div className="space-y-1">
              <CardTitle className="text-sm">CPU</CardTitle>
              <CardDescription className="text-xs">
                Average CPU utilization (%)
              </CardDescription>
            </div>
            <div className="hidden h-4 w-[4.75rem] sm:block" aria-hidden />
          </CardHeader>
          <CardContent className={utilizationSeriesCardContentClassName}>
            {statsLoading ? (
              <Skeleton
                className={cn(utilizationSeriesChartClassName, 'rounded-md')}
              />
            ) : statsError ? (
              <p className="px-2 py-8 text-sm text-destructive">
                {utilizationErrorMessage(statsError)}
              </p>
            ) : hasCpu ? (
              <ChartContainer
                config={cpuChartConfig}
                className={utilizationSeriesChartClassName}
              >
                <AreaChart accessibilityLayer data={chartRows}>
                  <defs>
                    <linearGradient
                      id={`fillCpu-${chartId}`}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="5%"
                        stopColor="var(--color-cpu)"
                        stopOpacity={0.8}
                      />
                      <stop
                        offset="95%"
                        stopColor="var(--color-cpu)"
                        stopOpacity={0.1}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={6}
                    minTickGap={28}
                    fontSize={11}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={32}
                    fontSize={11}
                    domain={[0, 100]}
                  />
                  <ChartTooltip
                    cursor={false}
                    content={
                      <ChartTooltipContent
                        indicator="dot"
                        formatter={(value) =>
                          typeof value === 'number' ? `${value.toFixed(1)}%` : value
                        }
                      />
                    }
                  />
                  <Area
                    dataKey="cpu"
                    type="monotone"
                    fill={`url(#fillCpu-${chartId})`}
                    stroke="var(--color-cpu)"
                    strokeWidth={2}
                    connectNulls
                  />
                </AreaChart>
              </ChartContainer>
            ) : (
              <p className="px-2 py-8 text-sm text-muted-foreground">
                CPU stats are not available for this instance yet.
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="flex flex-col gap-0 py-0 sm:col-span-2">
          <CardHeader className={utilizationSeriesCardHeaderClassName}>
            <div className="space-y-1">
              <CardTitle className="text-sm">Network</CardTitle>
              <CardDescription className="text-xs">
                IPv4 traffic in and out
              </CardDescription>
            </div>
            {hasNetwork && !statsLoading && !statsError ? (
              <NetworkChartLegend />
            ) : (
              <div className="hidden h-4 w-[4.75rem] sm:block" aria-hidden />
            )}
          </CardHeader>
          <CardContent className={utilizationSeriesCardContentClassName}>
            {statsLoading ? (
              <Skeleton
                className={cn(utilizationSeriesChartClassName, 'rounded-md')}
              />
            ) : statsError ? (
              <p className="px-2 py-8 text-sm text-destructive">
                {utilizationErrorMessage(statsError)}
              </p>
            ) : hasNetwork ? (
              <NetworkTrafficChart chartId={chartId} rows={chartRows} />
            ) : (
              <p className="px-2 py-8 text-sm text-muted-foreground">
                Network stats are not available for this instance yet.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </section>
  )
}