# Create Porkbun API keys

Porkbun uses a pair of credentials: an **API key** and a **secret API key**.

## Where to create them

1. Sign in to [Porkbun](https://porkbun.com/).
2. Open **Account** → **API Access** at [porkbun.com/account/api](https://porkbun.com/account/api).
3. Create a new API key pair if you do not already have one.

## What SelfOS needs

| Field | Description |
|-------|-------------|
| API key | Public identifier for your API access |
| Secret API key | Private secret shown once when the key is created |

Copy both values and paste them into the Porkbun import wizard in SelfOS.

## Domain API access

Each domain must be opted in to API access in Porkbun before DNS records can be fetched or managed. In the Porkbun domain management page, enable **API access** for domains you want SelfOS to sync.

Domains without API access are still listed during preview, but DNS cannot be imported for them.

## Security

- Treat the secret API key like a password — store it only in SelfOS or your password manager.
- Rotate keys from the Porkbun API page if a key may have been exposed.