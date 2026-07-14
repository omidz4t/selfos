# Create a Cloudflare user API token

Use a **user API token** (starts with `cfut_`), not an account-level token (`cfat_`).

## Where to create it

1. Sign in to [Cloudflare Dashboard](https://dash.cloudflare.com/).
2. Open **My Profile** → **API Tokens** — **not** Manage Account → Account API Tokens.
3. Click **Create Token**.

## Recommended: Edit zone DNS template

Start from the **Edit zone DNS** template, then adjust:

| Permission | Access |
|------------|--------|
| Zone → Zone | Read |
| Zone → DNS | Read |
| Account → Cloudflare Registrar | Read |

Apply **All zones** (or pick specific zones you manage in SelfOS).

## Custom token (minimum)

If building from scratch:

- **Zone** → **Zone** → **Read** on *All zones*
- **Zone** → **DNS** → **Read** on *All zones*
- **Account** → **Cloudflare Registrar** → **Read**

Registrar read is required to import purchased domains.

## Avoid

- **Account API tokens** (`cfat_…`) often list zones but return **403** on DNS reads.
- **Global API key** unless tokens cannot read DNS — see the Global API key guide.

Copy the token once and paste it into SelfOS.