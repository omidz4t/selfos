import * as React from 'react'
import { IconLoader2, IconWorld } from '@tabler/icons-react'

import { useWebsiteFetchAllInfo } from '@/hooks/use-website-fetch-info'
import { websiteFetchInfoId } from '@/lib/website-fetch-info-api'
import { Button } from '@/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'

type WebsiteFetchAllButtonProps = {
  rows: Record<string, unknown>[]
}

export function WebsiteFetchAllButton({ rows }: WebsiteFetchAllButtonProps) {
  const fetchAll = useWebsiteFetchAllInfo()

  const fetchableIds = React.useMemo(
    () =>
      rows
        .map((row) => websiteFetchInfoId(row))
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
          aria-label="Fetch all website favicons"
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
          ? 'No websites with a URL'
          : fetchAll.isPending
            ? 'Fetching favicons…'
            : `Fetch favicons for ${fetchableIds.length} website${fetchableIds.length === 1 ? '' : 's'}`}
      </TooltipContent>
    </Tooltip>
  )
}