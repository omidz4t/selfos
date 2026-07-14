# Create a Linode personal access token

SelfOS needs a **read-only** token to list your Linodes and account profile.

## Steps

1. Sign in to [Linode Cloud Manager](https://cloud.linode.com/).
2. Click your profile (top right) → **API Tokens**.
3. Click **Create Personal Access Token**.
4. Label it (e.g. `SelfOS read`).
5. Set expiry as you prefer (or no expiry for long-lived automation).
6. Grant **Read Only** scopes for:
   - **Linodes**
   - **Account** (profile / email)
7. Click **Create Token** and copy the token — it is shown only once.
8. Paste it into the **Personal access token** field in SelfOS.

## Tips

- Read-only is enough for import and sync; SelfOS does not need write access for account linking.
- Revoke the token from Linode if you remove the account from SelfOS.