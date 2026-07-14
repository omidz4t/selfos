import * as React from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { IconArrowsExchange } from '@tabler/icons-react'

import { apiGet } from '@/lib/api'
import { useEntityDetail } from '@/hooks/use-entity-detail'

import { useSectionTagAssignments } from '@/hooks/use-section-tag-assignments'
import { EntityPageShell } from '@/components/entity-page-shell'
import { EntityPropertiesList } from '@/components/entity-properties-list'
import { TagCell } from '@/components/tag-cell'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { entityRecordRoute } from '@/lib/entity-record-route'
import {
  currencyMeta,
  formatExchangeRate,
  formatRateDate,
  groupExchangeRates,
  inverseRate,
  pairKey,
  toExchangeRateRecord,
} from '@/lib/exchange-rates'

import type { Section } from '@/sections'

type ExchangeRateDetailPageProps = {
  section: Section
  recordId: string
}

function CurrencyChip({ code }: { code: string }) {
  const meta = currencyMeta(code)
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold ${meta.accent}`}
    >
      <span className="font-mono">{code}</span>
      <span className="text-xs opacity-70">{meta.symbol}</span>
    </span>
  )
}

export function ExchangeRateDetailPage({
  section,
  recordId,
}: ExchangeRateDetailPageProps) {
  const navigate = useNavigate()
  const { data, error, isLoading } = useEntityDetail(section.id, recordId)

  const { data: allRates = [] } = useQuery({
    queryKey: ['section-list', section.id],
    queryFn: () => apiGet<Record<string, unknown>[]>(section.path),
    staleTime: 30_000,
  })

  const {
    data: tagAssignments = [],
    isLoading: assignmentsLoading,
  } = useSectionTagAssignments(section.taggableType)

  const recordAssignments = React.useMemo(
    () => tagAssignments.filter((assignment) => assignment.taggable_id === recordId),
    [recordId, tagAssignments],
  )

  const record = data?.record
  const current = record ? toExchangeRateRecord(record) : null

  const pairHistory = React.useMemo(() => {
    if (!current) {
      return []
    }
    const key = pairKey(current.from_currency, current.to_currency)
    const group = groupExchangeRates(allRates).find((item) => item.key === key)
    return group?.history ?? []
  }, [allRates, current])

  const inverse = current ? inverseRate(current.rate) : null

  const title = current
    ? `${current.from_currency} → ${current.to_currency}`
    : section.title

  const subtitle = current
    ? `${formatRateDate(current.rate_date)}${current.source ? ` · ${current.source}` : ''}`
    : undefined

  return (
    <EntityPageShell
      section={section}
      recordId={recordId}
      title={title}
      subtitle={subtitle}
      icon={IconArrowsExchange}
      isLoading={isLoading}
      error={error}
    >
      {record && current && data ? (
        <>
          <section className="rounded-2xl border border-border/60 bg-gradient-to-br from-card via-card to-muted/30 p-6">
            <div className="flex flex-wrap items-center gap-3">
              <CurrencyChip code={current.from_currency} />
              <IconArrowsExchange className="size-5 text-muted-foreground" />
              <CurrencyChip code={current.to_currency} />
            </div>

            <div className="mt-6 space-y-2">
              <p className="text-sm text-muted-foreground">
                1 {current.from_currency} equals
              </p>
              <p className="font-mono text-4xl font-semibold tracking-tight tabular-nums sm:text-5xl">
                {formatExchangeRate(current.rate)}{' '}
                <span className="text-2xl text-muted-foreground sm:text-3xl">
                  {current.to_currency}
                </span>
              </p>
              {inverse ? (
                <p className="text-sm text-muted-foreground">
                  Inverse: 1 {current.to_currency} ={' '}
                  <span className="font-mono font-medium text-foreground">
                    {formatExchangeRate(inverse)}
                  </span>{' '}
                  {current.from_currency}
                </p>
              ) : null}
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              <Badge variant="outline">{formatRateDate(current.rate_date)}</Badge>
              {current.source ? (
                <Badge variant="secondary">{current.source}</Badge>
              ) : null}
              {pairHistory[0]?.id === current.id ? (
                <Badge>Latest for this pair</Badge>
              ) : (
                <Badge variant="outline">Historical rate</Badge>
              )}
            </div>
          </section>

          <EntityPropertiesList
            title="Details"
            fields={data.properties}
            skipInView={['from_currency', 'to_currency', 'rate', 'rate_date']}
            record={record}
          />

          {section.taggableType ? (
            <section className="space-y-2">
              <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Tags
              </h2>
              <TagCell
                taggableType={section.taggableType}
                taggableId={recordId}
                assignments={recordAssignments}
                assignmentsLoading={assignmentsLoading}
              />
            </section>
          ) : null}

          {pairHistory.length > 1 ? (
            <section className="space-y-3">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <h2 className="font-medium text-foreground">Rate history</h2>
                <span className="text-xs tabular-nums">{pairHistory.length}</span>
              </div>
              <div className="overflow-hidden rounded-xl border border-border/60">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Rate</TableHead>
                      <TableHead>Source</TableHead>
                      <TableHead />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pairHistory.map((item) => {
                      const isCurrent = item.id === current.id
                      return (
                        <TableRow
                          key={item.id}
                          className={isCurrent ? 'bg-muted/30' : 'cursor-pointer'}
                          onClick={() => {
                            if (isCurrent) {
                              return
                            }
                            navigate(entityRecordRoute(section.id, item.id))
                          }}
                        >
                          <TableCell>{formatRateDate(item.rate_date)}</TableCell>
                          <TableCell className="font-mono font-semibold tabular-nums">
                            {formatExchangeRate(item.rate)}
                          </TableCell>
                          <TableCell>
                            {item.source ? (
                              <Badge variant="outline" className="text-[10px]">
                                {item.source}
                              </Badge>
                            ) : (
                              '—'
                            )}
                          </TableCell>
                          <TableCell>
                            {isCurrent ? (
                              <Badge className="text-[10px]">Current</Badge>
                            ) : item.id === pairHistory[0]?.id ? (
                              <Badge variant="secondary" className="text-[10px]">
                                Latest
                              </Badge>
                            ) : null}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            </section>
          ) : null}
        </>
      ) : null}
    </EntityPageShell>
  )
}