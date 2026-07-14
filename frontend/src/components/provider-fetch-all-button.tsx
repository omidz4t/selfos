import * as React from 'react'
import { IconLoader2, IconWorld } from '@tabler/icons-react'

import { useProviderFetchAllInfo } from '@/hooks/use-provider-fetch-info'
import { providerFetchInfoId } from '@/lib/provider-fetch-info-api'
import { Button } from '@/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'

type ProviderFetchAllButtonProps = {
  rows: Record<string, unknown>[]
}

export function ProviderFetchAllButton({ rows }: ProviderFetchAllButtonProps) {
  const fetchAll = useProviderFetchAllInfo()

  const fetchableIds = React.useMemo(
    () =>
      rows
        .map((row) => providerFetchInfoId(row))
        .filter((id): id is string => id !== null),
    [rows],
  )

  const disabled = fetchableIds.length === 0 || fetchAll.isPending

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="shrink-0 text-muted-foreground"
          disabled={disabled}
          aria-label="Fetch all provider info"
          onClick={() => fetchAll.mutate(fetchableIds)}
        >
          {fetchAll.isPending ? (
            <IconLoader2 className="animate-spin" />
          ) : (
            <IconWorld />
          )}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {fetchableIds.length === 0
          ? 'No providers with a website or API URL'
          : fetchAll.isPending
            ? 'Fetching provider info…'
            : `Fetch info for ${fetchableIds.length} provider${fetchableIds.length === 1 ? '' : 's'}`}
      </TooltipContent>
    </Tooltip>
  )
}