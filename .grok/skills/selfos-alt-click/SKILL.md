---
name: selfos-alt-click
description: >
  Implement SelfOS Alt+click preview links: section popup and entity record popup.
  Use when adding navigation links that should open a modal on Alt+click instead of
  navigating, wiring SectionLink / EntityRecordLink, fixing missing Alt+click on a
  page, or "popup modal", "preview link", "alt click". Triggers: /selfos-alt-click,
  Alt+click, section popup, record popup, EntityRecordLink, SectionLink.
---

# SelfOS Alt+click popups

**Convention:** plain click navigates; **Alt+click** (or **Alt+Enter**) opens a preview modal without leaving the page.

Full docs: `docs/frontend.md`, `docs/hooks.md`, `docs/entity-detail.md`.

## Providers (already mounted)

| Provider | Hook | Modal | Opens |
|----------|------|-------|-------|
| `EntityRecordPopupProvider` | `useEntityRecordPopup` | `entity-record-popup-modal.tsx` | `/$sectionId/$recordId` preview |
| `SectionPopupProvider` | `useSectionPopup` | `section-popup-modal.tsx` | section list preview |

Mounted in `frontend/src/components/app-shell.tsx`. Do **not** add new providers per page.

```ts
const { openRecord } = useEntityRecordPopup()
openRecord(sectionId, recordId) // no-op if recordId is not a valid entity id

const { openSection } = useSectionPopup()
openSection(sectionId)
```

## Prefer the link components

| Need | Component | File |
|------|-----------|------|
| Link to a **section** list | `SectionLink` | `components/section-link.tsx` |
| Link to a **record** detail | `EntityRecordLink` | `components/entity-record-link.tsx` |
| Relation **card** (icon + title + section) | `EntityRelationLink` | `components/entity-relation-link.tsx` |

### Section

```tsx
import { SectionLink } from '@/components/section-link'

// Text / button content
<SectionLink sectionId="wallets" className="…">
  Wallets
</SectionLink>

// With shadcn Button
<Button asChild size="sm" variant="outline">
  <SectionLink sectionId="wallets" title="Wallets · Alt+click to preview">
    Wallets
  </SectionLink>
</Button>
```

### Record

```tsx
import { EntityRecordLink } from '@/components/entity-record-link'

<EntityRecordLink
  sectionId="wallets"
  recordId={walletId}
  title={`${name} · Alt+click to preview`}
  className="…"
>
  {name}
</EntityRecordLink>
```

`EntityRecordLink` uses `entityRecordRoute` + `supportsEntityRecordPage`. Composite sections without a detail page skip the popup.

## Do not

```tsx
// BAD — no Alt+click
<Link to="/$sectionId" params={{ sectionId: 'wallets' }}>Wallets</Link>
<Link {...entityRecordRoute('wallets', id)}>{name}</Link>
```

```tsx
// GOOD
<SectionLink sectionId="wallets">Wallets</SectionLink>
<EntityRecordLink sectionId="wallets" recordId={id}>{name}</EntityRecordLink>
```

Special non-section routes (e.g. `/finance/calendar`, `/ssh`) stay plain `Link` — no popup registry for them.

## Custom click target (not a Link)

When the whole row is a button/div or you need ad-hoc handling:

```tsx
const { openRecord } = useEntityRecordPopup()

onClick={(event) => {
  if (event.altKey) {
    event.preventDefault()
    event.stopPropagation()
    openRecord(sectionId, recordId)
    return
  }
  // normal navigate or action
}}
onKeyDown={(event) => {
  if (event.altKey && event.key === 'Enter') {
    event.preventDefault()
    event.stopPropagation()
    openRecord(sectionId, recordId)
  }
}}
```

Always `preventDefault` + `stopPropagation` on Alt+click so the router does not navigate.

## Checklist when adding links on a new page

```
[ ] Section destinations → SectionLink
[ ] Record destinations → EntityRecordLink (or EntityRelationLink for cards)
[ ] Optional title: "… · Alt+click to preview"
[ ] Smoke: click navigates; Alt+click opens modal; Esc closes
[ ] Page is under AppShell (providers present)
```

## Grep anchors

```bash
rg "useEntityRecordPopup|useSectionPopup" frontend/src
rg "EntityRecordLink|SectionLink|EntityRelationLink" frontend/src
rg "event.altKey" frontend/src
```

## Reference pages that already do this

- Group cards: `group-section-cards.tsx` (`SectionLink`)
- Finance asset dashboard: `finance-asset-dashboard.tsx`
- Relation lists: `entity-relation-link.tsx`
- DNS / managers: search `Alt+click to preview`
