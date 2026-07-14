import * as React from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { IconPlus, IconRefresh, IconX } from '@tabler/icons-react'

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'
import type { SshSession } from '@/hooks/use-ssh-sessions'
import { isSshSessionFailed, useSshSessions } from '@/hooks/use-ssh-sessions'
import { cn } from '@/lib/utils'

type SshTerminalTabsProps = {
  activeSessionId: string | null
}

function statusDotClass(session: SshSession): string {
  if (isSshSessionFailed(session)) {
    return 'bg-destructive'
  }

  switch (session.status) {
    case 'connected':
      return 'bg-emerald-500'
    case 'connecting':
      return 'bg-amber-500 animate-pulse'
    default:
      return 'bg-muted-foreground/50'
  }
}

function tabDisplayLabel(label: string): string {
  return label.replace(/\s*\(#\d+\)$/, '')
}

function applyTabDisplayLabel(originalLabel: string, displayName: string): string {
  const trimmed = displayName.trim()
  const match = originalLabel.match(/\s*\(#(\d+)\)$/)
  if (match) {
    return `${trimmed} (#${match[1]})`
  }
  return trimmed
}

const tabChipClass =
  'inline-flex items-center rounded border border-border/60 text-xs leading-none transition-colors'

type SshTabProps = {
  session: SshSession
  active: boolean
  editing: boolean
  draft: string
  onSelect: () => void
  onClose: () => void
  onReconnect: () => void
  onNewTab: () => void
  onStartRename: () => void
  onDraftChange: (value: string) => void
  onCommitRename: () => void
  onCancelRename: () => void
}

function SshTab({
  session,
  active,
  editing,
  draft,
  onSelect,
  onClose,
  onReconnect,
  onNewTab,
  onStartRename,
  onDraftChange,
  onCommitRename,
  onCancelRename,
}: SshTabProps) {
  const inputRef = React.useRef<HTMLInputElement>(null)
  const label = tabDisplayLabel(session.label)
  const skipBlurCommitRef = React.useRef(false)

  React.useEffect(() => {
    if (!editing) {
      return
    }

    const input = inputRef.current
    if (!input) {
      return
    }

    input.focus()
    input.select()
  }, [editing])

  const handleCommit = () => {
    skipBlurCommitRef.current = true
    onCommitRename()
  }

  const handleCancel = () => {
    skipBlurCommitRef.current = true
    onCancelRename()
  }

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          className={cn(
            'group h-6 max-w-[180px] min-w-0 shrink-0 gap-0.5 overflow-hidden pl-1.5 pr-0.5',
            tabChipClass,
            active
              ? 'border-primary/55 bg-background text-foreground'
              : 'bg-muted/35 text-muted-foreground hover:bg-muted/55 hover:text-foreground',
          )}
        >
          <button
            type="button"
            onClick={onSelect}
            onDoubleClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              onStartRename()
            }}
            className="flex min-w-0 flex-1 items-center gap-1 text-left"
          >
            <span
              className={cn(
                'size-1.5 shrink-0 rounded-full',
                statusDotClass(session),
              )}
              aria-hidden
            />
            {editing ? (
              <input
                ref={inputRef}
                value={draft}
                onChange={(event) => onDraftChange(event.target.value)}
                onClick={(event) => event.stopPropagation()}
                onDoubleClick={(event) => event.stopPropagation()}
                onKeyDown={(event) => {
                  event.stopPropagation()
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    handleCommit()
                  }
                  if (event.key === 'Escape') {
                    event.preventDefault()
                    handleCancel()
                  }
                }}
                onBlur={() => {
                  if (skipBlurCommitRef.current) {
                    skipBlurCommitRef.current = false
                    return
                  }
                  handleCommit()
                }}
                className="min-w-0 flex-1 bg-transparent font-medium outline-none"
                aria-label={`Rename ${label}`}
              />
            ) : (
              <span className="truncate font-medium">{label}</span>
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${label}`}
            className={cn(
              'flex size-4 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground',
              active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
            )}
          >
            <IconX className="size-3" />
          </button>
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-48">
        <ContextMenuLabel className="max-w-44 truncate">{label}</ContextMenuLabel>
        <ContextMenuSeparator />
        <ContextMenuItem onSelect={onNewTab}>
          <IconPlus className="size-4" />
          New tab
        </ContextMenuItem>
        <ContextMenuItem onSelect={onStartRename}>Rename</ContextMenuItem>
        <ContextMenuItem onSelect={onReconnect}>
          <IconRefresh className="size-4" />
          Reconnect
        </ContextMenuItem>
        <ContextMenuItem variant="destructive" onSelect={onClose}>
          <IconX className="size-4" />
          Close
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}

export function SshTerminalTabs({ activeSessionId }: SshTerminalTabsProps) {
  const { sessions, disconnect, reconnect, renameSession } = useSshSessions()
  const navigate = useNavigate()
  const isNewTab = activeSessionId === null && sessions.length > 0
  const [editingSessionId, setEditingSessionId] = React.useState<string | null>(
    null,
  )
  const [renameDraft, setRenameDraft] = React.useState('')

  const closeTab = (sessionId: string) => {
    if (editingSessionId === sessionId) {
      setEditingSessionId(null)
      setRenameDraft('')
    }

    const remaining = sessions.filter((session) => session.id !== sessionId)
    void disconnect(sessionId)

    if (activeSessionId !== sessionId) {
      return
    }

    const next = remaining.at(-1)
    if (next) {
      navigate({
        to: '/ssh/$sessionId',
        params: { sessionId: next.id },
      })
      return
    }

    navigate({ to: '/ssh' })
  }

  const startRename = (session: SshSession) => {
    setEditingSessionId(session.id)
    setRenameDraft(tabDisplayLabel(session.label))
  }

  const cancelRename = () => {
    setEditingSessionId(null)
    setRenameDraft('')
  }

  const commitRename = (session: SshSession) => {
    const nextLabel = applyTabDisplayLabel(session.label, renameDraft)
    setEditingSessionId(null)
    setRenameDraft('')

    if (!nextLabel || tabDisplayLabel(session.label) === tabDisplayLabel(nextLabel)) {
      return
    }

    void renameSession(session.id, nextLabel)
  }

  if (sessions.length === 0) {
    return null
  }

  return (
    <div className="flex h-7 shrink-0 items-center gap-0.5 bg-muted/25 px-1">
      <div className="flex min-h-0 min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
        {sessions.map((session) => (
          <SshTab
            key={session.id}
            session={session}
            active={activeSessionId === session.id}
            editing={editingSessionId === session.id}
            draft={renameDraft}
            onSelect={() => {
              if (editingSessionId === session.id) {
                return
              }
              navigate({
                to: '/ssh/$sessionId',
                params: { sessionId: session.id },
              })
            }}
            onClose={() => closeTab(session.id)}
            onReconnect={() => reconnect(session.id)}
            onNewTab={() => navigate({ to: '/ssh' })}
            onStartRename={() => startRename(session)}
            onDraftChange={setRenameDraft}
            onCommitRename={() => commitRename(session)}
            onCancelRename={cancelRename}
          />
        ))}
      </div>
      <Link
        to="/ssh"
        aria-label="New terminal tab"
        className={cn(
          'size-6 shrink-0 justify-center px-0',
          tabChipClass,
          isNewTab
            ? 'border-primary/55 bg-background text-foreground'
            : 'bg-muted/35 text-muted-foreground hover:bg-muted/55 hover:text-foreground',
        )}
      >
        <IconPlus className="size-3.5" />
      </Link>
    </div>
  )
}