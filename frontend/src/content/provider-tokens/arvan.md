# Create Arvan Cloud API key

Arvan Cloud uses a single **API key** sent as an `AUTHORIZATION` header.

## Where to create it

1. Sign in to the [Arvan Cloud panel](https://panel.arvancloud.ir).
2. Open **Developer Tools** → **API Keys** (or **IAM** → **API Keys**).
3. Create a new API key for SelfOS.

## Recommended permissions

SelfOS only **reads** your account to import and sync servers, billing, and CDN usage. Grant **read-only** access:

- **IaaS / Cloud servers** — list and read server details
- **Billing / account** — read balance and usage estimates
- **CDN** — read domain counts (optional, for dashboard stats)

Do **not** grant create, update, or delete permissions unless you need them elsewhere. SelfOS does not create or delete cloud resources through this integration.

## What SelfOS needs

| Field | Description |
|-------|-------------|
| Account name | A label for this account in SelfOS |
| Account email | Identifier for the account record |
| API key | The key from the Arvan panel (`apikey …` prefix is added automatically if omitted) |

Copy the key and paste it into the Arvan import wizard in SelfOS.

## Security

- Treat the API key like a password — store it only in SelfOS or your password manager.
- Rotate keys from the Arvan panel if a key may have been exposed.
- Revoke unused keys after rotating.