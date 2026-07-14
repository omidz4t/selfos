# Create OVH API credentials

OVH uses three values: **application key (AK)**, **application secret (AS)**, and **consumer key (CK)**.

## 1. Create an application (AK + AS)

1. Open your region’s API token page:
   - EU: [api.ovh.com/createToken](https://api.ovh.com/createToken/)
   - CA: [ca.api.ovh.com/createToken](https://ca.api.ovh.com/createToken/)
   - US: [api.us.ovhcloud.com/createToken](https://api.us.ovhcloud.com/createToken/)
2. Log in with your OVH account.
3. Fill in application name and description (e.g. `SelfOS`).
4. Set **GET** rights for at least:
   - `/me`
   - `/vps/*`
   - `/dedicated/server/*`
5. Set validity as needed.
6. Submit — you receive **Application Key** and **Application Secret**. Copy both.

## 2. Generate consumer key (CK)

On the same flow (or a new token request with the same AK/AS), OVH returns a **Consumer Key** after you validate the rights.

Paste **Application key**, **Application secret**, and **Consumer key** into SelfOS.

## Optional expiry

SelfOS can read the consumer key expiry from OVH on preview. You may also set **Consumer key expires** manually.

## Tips

- Match the API endpoint region to where your services live (EU / CA / US).
- Read-only GET is sufficient for import and sync.