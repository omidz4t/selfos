import * as React from 'react'
import { IconPlugConnected, IconTerminal2 } from '@tabler/icons-react'
import type { TagAssignment } from '@/form-builder/tags'
import {
  formatCellValue,
  recordDetailKeys,
  recordTitle,
} from '@/form-builder/values'

import { ServerAccessActionDialog } from '@/components/server-access-action-dialog'
import { TagCell } from '@/components/tag-cell'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { useOpenSshSession } from '@/hooks/use-open-ssh-session'
import { entityIdFrom } from '@/lib/entity-id'
import {
  isTestDockerServer,
  serverLabel,
  serverSshConfig,
  SSH_TEST_DOCKER_NAME,
  type SshConnectConfig,
} from '@/lib/ssh-ws'

type ServerDetailModalProps = {
  record: Record<string, unknown> | null
  open: boolean
  onOpenChange: (open: boolean) => void
  assignments?: TagAssignment[]
  assignmentsLoading?: boolean
}

export function ServerDetailModal({
  record,
  open,
  onOpenChange,
  assignments = [],
  assignmentsLoading = false,
}: ServerDetailModalProps) {
  const openSshSession = useOpenSshSession()
  const [sshDialogOpen, setSshDialogOpen] = React.useState(false)

  const recordId = record ? entityIdFrom(record.id) : null

  const fields = record ? recordDetailKeys(record) : []
  const label = record ? serverLabel(record) : 'Server'
  const startSession = (config: SshConnectConfig) => {
    openSshSession(label, config)
    onOpenChange(false)
  }

  const openSshTerminal = () => {
    if (record && isTestDockerServer(record)) {
      startSession(serverSshConfig(record))
      return
    }
    setSshDialogOpen(true)
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          overlayClassName="bg-[rgba(15,15,15,0.45)] backdrop-blur-[2px]"
          className="flex max-h-[min(90vh,720px)] flex-col gap-0 overflow-hidden rounded-xl border border-black/[0.08] bg-background p-0 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.25)] sm:max-w-[640px] dark:border-white/[0.08]"
          showCloseButton
        >
          <div className="border-b border-border/60 px-6 py-4 pr-12">
            <DialogTitle className="text-[15px] font-semibold tracking-tight">
              {record ? recordTitle(record) : 'Server'}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Servers
              {recordId ? ` · #${recordId}` : ''}
            </DialogDescription>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5">
            {record ? (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={openSshTerminal}
                  >
                    <IconTerminal2 className="size-4" />
                    SSH Terminal
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => startSession(serverSshConfig(record))}
                  >
                    <IconPlugConnected className="size-4" />
                    {SSH_TEST_DOCKER_NAME}
                  </Button>
                </div>

                <div className="space-y-2">
                  {fields.map((key) => (
                    <div
                      key={key}
                      className="flex items-start justify-between gap-4 border-b border-border/40 py-2 text-sm last:border-0"
                    >
                      <span className="shrink-0 text-muted-foreground capitalize">
                        {key.replace(/_/g, ' ')}
                      </span>
                      <span className="max-w-[65%] text-right font-medium break-words">
                        {formatCellValue(key, record[key])}
                      </span>
                    </div>
                  ))}
                </div>

                {recordId ? (
                  <div className="border-t pt-4">
                    <div className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                      Tags
                    </div>
                    <TagCell
                      taggableType="servers"
                      taggableId={recordId}
                      assignments={assignments}
                      assignmentsLoading={assignmentsLoading}
                    />
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="flex justify-end border-t border-border/60 bg-muted/20 px-6 py-3">
            <Button
              type="button"
              variant="ghost"
              className="h-8 px-3 text-[13px]"
              onClick={() => onOpenChange(false)}
            >
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {record && recordId ? (
        <ServerAccessActionDialog
          open={sshDialogOpen}
          onOpenChange={setSshDialogOpen}
          mode="ssh"
          serverId={recordId}
          serverRecord={record}
          serverLabel={label}
          onSshConnect={startSession}
          onIntrospectStart={() => {}}
        />
      ) : null}
    </>
  )
}