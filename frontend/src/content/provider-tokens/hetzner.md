# Create a Hetzner API token

SelfOS needs a **read-only** personal access token to list your servers and account profile.

## Steps

1. Sign in to [Hetzner Cloud Console](https://console.hetzner.cloud/).
2. Open **Security** → **API tokens** (or **Account** → **API Tokens** in the classic panel).
3. Click **Generate API token**.
4. Name it (e.g. `SelfOS read`).
5. Set permissions:
   - **Read** access to **Servers** (Hetzners)
   - **Read** access to **Account** / profile (email lookup)
6. Copy the token immediately — it is shown only once.
7. Paste it into the **Personal access token** field in SelfOS.

## Tips

- Use a dedicated token per integration; revoke it from Hetzner if you disconnect the account.
- The token is stored encrypted in your SelfOS database and is never shown again in the UI.