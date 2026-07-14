# Database Seeding

Bulk **synthetic** data generator using [Faker](https://faker.readthedocs.io/). Never seed from or commit real personal databases.

**Location:** `seed/`  
**Entry:** `seed/seed.py`  
**Last updated:** 2026-07-13

## Quick start

```bash
make seed                  # default scale (1×)
make seed SCALE=3          # 3× row counts
make seed FRESH=1          # delete existing data first
make seed SEED=42          # reproducible random seed
make seed-colors           # backfill project pastel colors only
```

Uses `uv` with virtualenv at `~/.cache/uv/venvs/selfos-seed`.

## Default row counts (scale=1)

| Table | Rows |
|-------|------|
| providers | 6 |
| provider_accounts | 12 |
| cloudflare_accounts | 4 |
| projects | 10 |
| people | 20 |
| person_keys | 25 |
| websites | 10 |
| website_accounts | 18 |
| servers | 24 |
| domains | 30 |
| dns_records | 60 |
| domain_activities | 40 |
| domain_invoices | 45 |
| server_access | 20 |
| server_services | 36 |
| server_service_accounts | 24 |
| server_systemd_units | 48 |
| server_invoices | 36 |
| exchange_rates | 12 |
| server_activities | 40 |
| tags | 14 |
| tag_assignments | 60 |
| server_projects | 18 |
| project_people | 24 |

Multiply all counts by `SCALE` (minimum 1 per table).

## What gets generated

- **Realistic providers** — Hetzner, DigitalOcean, Linode, etc.
- **Server coordinates** — lat/long for world map
- **Domain relations** — owners, registrars, websites
- **Pastel project colors** — from 20-color palette
- **Tag colors** — random pastel hex
- **Join table links** — server↔project, project↔people
- **Invoices** — pending/paid mix with amounts

## CLI options

```bash
uv run --directory seed seed.py --help

--database URL     SQLite path (default: $DATABASE_URL or sqlite:selfos.db)
--scale N          Row count multiplier (default: 1.0)
--seed N           Faker random seed
--fresh            Clear all tables before seeding
--backfill-project-colors   Only assign colors to projects missing color
```

## Fresh database workflow

```bash
rm -f selfos.db
make run              # SQLx applies migrations (PORT=8070 via Makefile)
make seed FRESH=1
make dev
```

Do not export or document real people, domains, wallet addresses, or API credentials from a personal `selfos.db`.

## Implementation

| File | Role |
|------|------|
| `seed/seed.py` | CLI entry |
| `seed/lib/seeder.py` | `Seeder` class, `BASE_COUNTS`, Faker logic |
| `seed/lib/db.py` | Connect, ensure schema, clear tables |
| `seed/lib/project_colors.py` | Pastel color palette |

`ensure_schema()` applies all `migrations/*.sql` — same schema as production.

## SSH test server record

Separate from bulk seed:

```bash
make ssh-test         # docker + scripts/ensure_test_ssh_server.py
```

Inserts a known test server record pointing at `localhost:2222`.