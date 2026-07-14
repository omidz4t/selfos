# Create Azure Service Principal credentials

SelfOS uses a **Service Principal** (app registration) to list VMs in your subscription.

## 1. Create an app registration

1. Open [Azure Portal → App registrations](https://portal.azure.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade).
2. Click **New registration**.
3. Name it (e.g. `SelfOS`) and register.
4. Copy **Application (client) ID** and **Directory (tenant) ID** from the overview page.

## 2. Create a client secret

1. Open **Certificates & secrets** → **New client secret**.
2. Add a description and expiry, then copy the **Value** (this is the client secret).

## 3. Grant subscription access

1. Open [Subscriptions](https://portal.azure.com/#view/Microsoft_Azure_Billing/SubscriptionsBlade).
2. Select your subscription → **Access control (IAM)** → **Add role assignment**.
3. Role: **Reader** (sufficient for import and sync).
4. Assign access to your app registration (SelfOS).

## 4. Copy subscription ID

On the subscription overview page, copy the **Subscription ID**.

## Paste into SelfOS

| Field | Value |
|-------|-------|
| Tenant ID | Directory (tenant) ID |
| Client ID | Application (client) ID |
| Client secret | Secret value |
| Subscription ID | Subscription ID |

## Tips

- Reader role is enough for VM discovery; no write permissions needed.
- Rotate the client secret before it expires and update SelfOS.
- One subscription per Azure account in SelfOS; add another account for multiple subscriptions.