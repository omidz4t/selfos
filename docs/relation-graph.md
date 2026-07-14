# Relation Graph

**Last updated:** 2026-06-27

Interactive visual graph of entity relationships — explore how servers, domains, projects, people, and provider accounts connect.

**Route:** `/relations/graph`  
**Entry:** Relations group card on `/groups/relations`

See also: [relations.md](./relations.md), [entity-detail.md](./entity-detail.md).

## Overview

The relation graph renders a force-directed or layout-based canvas of nodes (entities) and edges (FK relationships). It helps answer questions like "which servers belong to this project?" or "what domains does this Cloudflare account manage?" without clicking through detail pages.

## Frontend files

| File | Role |
|------|------|
| `routes/relations/graph.tsx` | Full-page route |
| `components/relation-graph-workspace.tsx` | Graph UI shell (search, filters, layout) |
| `components/relation-graph-card.tsx` | Entry tile on relations group |
| `components/entity-relation-graph-canvas.tsx` | Canvas rendering (nodes, edges, pan/zoom) |
| `lib/entity-graph.ts` | Graph node/edge builders |
| `lib/schema-relation-graph.ts` | Schema-derived relation edges |
| `lib/relation-graph-path.ts` | Path/highlight utilities |

## Data model

Nodes represent records from taggable sections. Edges come from:

1. **Forward FKs** — `relations.ts` `fieldRelations` map
2. **Incoming relations** — `entity-relations.ts` direct + resolved + through links
3. **Schema relations** — `schema-relation-graph.ts` for tables without UI relations yet

## Interaction

| Action | Behavior |
|--------|----------|
| Click node | Navigate to entity detail page |
| Alt+click node | Open record popup modal |
| Pan/zoom | Mouse drag + scroll on canvas |
| Search | Filter/highlight nodes by name |
| Focus node | Expand immediate neighbors |

## Graph building

`entity-graph.ts` loads records via standard CRUD APIs and builds adjacency from FK fields on each record. Large graphs may limit depth or section scope to stay performant.

## When to use vs detail pages

| Use graph when | Use detail page when |
|----------------|----------------------|
| Exploring unknown connections | Editing properties or tags |
| Finding cross-project links | Creating relation **+** connections |
| Visual overview of infrastructure | Running provider sync or introspect |

## Verify

```bash
make dev
# Seed data (make seed) → open /relations/graph → click a server node → confirm navigation
```