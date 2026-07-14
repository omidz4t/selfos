import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'

import type { ServerStatusCounts } from '@/hooks/use-dashboard-stats'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'

const chartConfig = {
  active: {
    label: 'Active',
    color: 'var(--chart-1)',
  },
  shutdown: {
    label: 'Shutdown',
    color: 'var(--chart-2)',
  },
  inactive: {
    label: 'Inactive',
    color: 'var(--chart-3)',
  },
  provisioning: {
    label: 'Provisioning',
    color: 'var(--chart-4)',
  },
  deleted: {
    label: 'Deleted',
    color: 'var(--chart-5)',
  },
} satisfies ChartConfig

type ChartAreaInteractiveProps = {
  serverStatus?: ServerStatusCounts
}

export function ChartAreaInteractive({
  serverStatus,
}: ChartAreaInteractiveProps) {
  const counts = serverStatus ?? {
    active: 0,
    shutdown: 0,
    inactive: 0,
    provisioning: 0,
    deleted: 0,
    total: 0,
  }

  const chartData = [
    { status: 'Active', count: counts.active, fill: 'var(--color-active)' },
    {
      status: 'Shutdown',
      count: counts.shutdown,
      fill: 'var(--color-shutdown)',
    },
    {
      status: 'Inactive',
      count: counts.inactive,
      fill: 'var(--color-inactive)',
    },
    {
      status: 'Provisioning',
      count: counts.provisioning,
      fill: 'var(--color-provisioning)',
    },
    { status: 'Deleted', count: counts.deleted, fill: 'var(--color-deleted)' },
  ].filter((entry) => entry.count > 0)

  return (
    <Card className="h-full min-w-0 gap-0 py-0">
      <CardHeader className="gap-1 border-b px-4 py-3">
        <CardTitle className="text-sm">Server Status</CardTitle>
        <CardDescription className="text-xs">
          {counts.total} servers across your infrastructure
        </CardDescription>
      </CardHeader>
      <CardContent className="px-2 pt-3 pb-2 sm:px-4">
        {chartData.length > 0 ? (
          <ChartContainer
            config={chartConfig}
            className="aspect-auto h-[180px] min-w-0 w-full"
          >
            <BarChart data={chartData} barCategoryGap="20%">
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis
                dataKey="status"
                tickLine={false}
                axisLine={false}
                tickMargin={6}
                fontSize={11}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={28}
                fontSize={11}
                allowDecimals={false}
              />
              <ChartTooltip
                cursor={false}
                content={<ChartTooltipContent indicator="dot" />}
              />
              <Bar dataKey="count" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ChartContainer>
        ) : (
          <div className="flex h-[180px] items-center justify-center text-sm text-muted-foreground">
            No servers yet
          </div>
        )}
      </CardContent>
    </Card>
  )
}