use serde::{Deserialize, Serialize};

use crate::error::{AppError, AppResult};

pub use super::identity::{
    normalize_auth, validate_auth, AzureAuth, AzureAuthKind, AzureSubscription,
};

use super::identity::TokenCredential;

const AZURE_MANAGEMENT_BASE: &str = "https://management.azure.com";
const VM_API_VERSION: &str = "2024-03-01";
const SUBSCRIPTION_API_VERSION: &str = "2020-01-01";
const NIC_API_VERSION: &str = "2023-09-01";
const PUBLIC_IP_API_VERSION: &str = "2023-05-01";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AzureVm {
    pub vm_id: String,
    pub name: String,
    pub location: String,
    pub vm_size: Option<String>,
    pub os_name: Option<String>,
    pub power_state: String,
    pub ipv4: Option<String>,
    pub ipv6: Option<String>,
    pub cpu_cores: Option<i64>,
    pub ram_gb: Option<i64>,
}

#[derive(Debug, Deserialize)]
struct AzureErrorResponse {
    error: Option<AzureErrorBody>,
}

#[derive(Debug, Deserialize)]
struct AzureErrorBody {
    code: Option<String>,
    message: Option<String>,
}

#[derive(Debug, Deserialize)]
struct VmListResponse {
    #[serde(default)]
    value: Vec<AzureVmListItem>,
    #[serde(default, rename = "nextLink")]
    next_link: Option<String>,
}

#[derive(Debug, Deserialize)]
struct AzureVmListItem {
    id: String,
    name: String,
    location: String,
    #[serde(default)]
    properties: Option<AzureVmProperties>,
}

#[derive(Debug, Deserialize)]
struct AzureVmProperties {
    #[serde(default, rename = "hardwareProfile")]
    hardware_profile: Option<AzureHardwareProfile>,
    #[serde(default, rename = "storageProfile")]
    storage_profile: Option<AzureStorageProfile>,
    #[serde(default, rename = "networkProfile")]
    network_profile: Option<AzureNetworkProfile>,
}

#[derive(Debug, Deserialize)]
struct AzureHardwareProfile {
    #[serde(default, rename = "vmSize")]
    vm_size: Option<String>,
}

#[derive(Debug, Deserialize)]
struct AzureStorageProfile {
    #[serde(default, rename = "osDisk")]
    os_disk: Option<AzureOsDisk>,
    #[serde(default, rename = "imageReference")]
    image_reference: Option<AzureImageReference>,
}

#[derive(Debug, Deserialize)]
struct AzureOsDisk {
    #[serde(default, rename = "osType")]
    os_type: Option<String>,
}

#[derive(Debug, Deserialize)]
struct AzureImageReference {
    #[serde(default)]
    offer: Option<String>,
    #[serde(default)]
    sku: Option<String>,
}

#[derive(Debug, Deserialize)]
struct AzureNetworkProfile {
    #[serde(default, rename = "networkInterfaces")]
    network_interfaces: Vec<AzureNetworkInterfaceRef>,
}

#[derive(Debug, Deserialize)]
struct AzureNetworkInterfaceRef {
    id: String,
}

#[derive(Debug, Deserialize)]
struct InstanceViewResponse {
    #[serde(default)]
    statuses: Vec<AzureStatus>,
}

#[derive(Debug, Deserialize)]
struct AzureStatus {
    code: String,
}

#[derive(Debug, Deserialize)]
struct NicResponse {
    #[serde(default)]
    properties: Option<NicProperties>,
}

#[derive(Debug, Deserialize)]
struct NicProperties {
    #[serde(default, rename = "ipConfigurations")]
    ip_configurations: Vec<NicIpConfiguration>,
}

#[derive(Debug, Deserialize)]
struct NicIpConfiguration {
    #[serde(default)]
    properties: Option<NicIpConfigurationProperties>,
}

#[derive(Debug, Deserialize)]
struct NicIpConfigurationProperties {
    #[serde(default, rename = "publicIPAddress")]
    public_ip_address: Option<PublicIpRef>,
    #[serde(default, rename = "privateIPAddress")]
    _private_ip_address: Option<String>,
}

#[derive(Debug, Deserialize)]
struct PublicIpRef {
    id: String,
}

#[derive(Debug, Deserialize)]
struct PublicIpResponse {
    #[serde(default)]
    properties: Option<PublicIpProperties>,
}

#[derive(Debug, Deserialize)]
struct PublicIpProperties {
    #[serde(default, rename = "ipAddress")]
    ip_address: Option<String>,
    #[serde(default, rename = "publicIPAddressVersion")]
    public_ip_address_version: Option<String>,
}

#[derive(Clone, Debug)]
pub struct AzureClient {
    http: reqwest::Client,
    auth: AzureAuth,
    credential: TokenCredential,
}

impl AzureClient {
    pub fn new(auth: AzureAuth) -> AppResult<Self> {
        let credential = TokenCredential::new(auth.clone())?;
        Ok(Self {
            http: reqwest::Client::new(),
            auth,
            credential,
        })
    }

    pub async fn subscription(&self) -> AppResult<AzureSubscription> {
        let path = format!(
            "/subscriptions/{}?api-version={SUBSCRIPTION_API_VERSION}",
            self.auth.subscription_id
        );
        let payload: serde_json::Value = self.get_json(&path).await?;
        Ok(AzureSubscription {
            subscription_id: payload
                .get("subscriptionId")
                .and_then(|value| value.as_str())
                .unwrap_or(self.auth.subscription_id.as_str())
                .to_string(),
            display_name: payload
                .get("displayName")
                .and_then(|value| value.as_str())
                .unwrap_or("Azure Subscription")
                .to_string(),
            state: payload
                .get("state")
                .and_then(|value| value.as_str())
                .map(str::to_string),
        })
    }

    pub async fn list_all_vms(&self) -> AppResult<Vec<AzureVm>> {
        let mut url = format!(
            "{AZURE_MANAGEMENT_BASE}/subscriptions/{}/providers/Microsoft.Compute/virtualMachines?api-version={VM_API_VERSION}",
            self.auth.subscription_id
        );
        let mut items = Vec::new();

        while !url.is_empty() {
            let response: VmListResponse = self.get_json_url(&url).await?;

            items.extend(response.value);
            url = response.next_link.unwrap_or_default();
        }

        let mut vms = Vec::with_capacity(items.len());
        for item in items {
            if let Ok(vm) = self.enrich_vm(item).await {
                vms.push(vm);
            }
        }

        Ok(vms)
    }

    async fn enrich_vm(&self, item: AzureVmListItem) -> AppResult<AzureVm> {
        let vm_id = normalize_vm_id(&item.id);
        let power_state = self.fetch_power_state(&vm_id).await.unwrap_or_else(|_| {
            item.properties
                .as_ref()
                .and_then(|props| props.storage_profile.as_ref())
                .and_then(|profile| profile.os_disk.as_ref())
                .and_then(|disk| disk.os_type.as_deref())
                .map(|os| format!("provisioning/{os}"))
                .unwrap_or_else(|| "unknown".to_string())
        });

        let vm_size = item
            .properties
            .as_ref()
            .and_then(|props| props.hardware_profile.as_ref())
            .and_then(|profile| profile.vm_size.clone());

        let os_name = item
            .properties
            .as_ref()
            .and_then(|props| props.storage_profile.as_ref())
            .and_then(format_os_name);

        let (ipv4, ipv6) = self
            .resolve_public_ips(item.properties.as_ref())
            .await
            .unwrap_or((None, None));

        Ok(AzureVm {
            vm_id,
            name: item.name,
            location: item.location,
            vm_size,
            os_name,
            power_state,
            ipv4,
            ipv6,
            cpu_cores: None,
            ram_gb: None,
        })
    }

    async fn fetch_power_state(&self, vm_id: &str) -> AppResult<String> {
        let path = format!("{vm_id}/instanceView?api-version={VM_API_VERSION}");
        let response: InstanceViewResponse = self.get_json(&path).await?;
        Ok(extract_power_state(&response.statuses))
    }

    async fn resolve_public_ips(
        &self,
        properties: Option<&AzureVmProperties>,
    ) -> AppResult<(Option<String>, Option<String>)> {
        let Some(properties) = properties else {
            return Ok((None, None));
        };
        let Some(network_profile) = properties.network_profile.as_ref() else {
            return Ok((None, None));
        };

        let mut ipv4 = None;
        let mut ipv6 = None;

        for nic_ref in &network_profile.network_interfaces {
            let nic: NicResponse = match self.get_json(&nic_path(&nic_ref.id)).await {
                Ok(value) => value,
                Err(_) => continue,
            };
            let Some(nic_properties) = nic.properties else {
                continue;
            };

            for config in nic_properties.ip_configurations {
                let Some(config_properties) = config.properties else {
                    continue;
                };
                let Some(public_ip_ref) = config_properties.public_ip_address else {
                    continue;
                };
                let public_ip: PublicIpResponse =
                    match self.get_json(&public_ip_path(&public_ip_ref.id)).await {
                        Ok(value) => value,
                        Err(_) => continue,
                    };
                let Some(public_ip_properties) = public_ip.properties else {
                    continue;
                };
                let Some(address) = public_ip_properties
                    .ip_address
                    .as_deref()
                    .map(str::trim)
                    .filter(|value| !value.is_empty())
                    .map(str::to_string)
                else {
                    continue;
                };

                let version = public_ip_properties
                    .public_ip_address_version
                    .as_deref()
                    .unwrap_or("IPv4")
                    .to_ascii_lowercase();

                if version.contains('6') {
                    ipv6.get_or_insert(address);
                } else {
                    ipv4.get_or_insert(address);
                }
            }
        }

        Ok((ipv4, ipv6))
    }

    async fn get_json<T>(&self, path: &str) -> AppResult<T>
    where
        T: serde::de::DeserializeOwned,
    {
        let url = if path.starts_with("http") {
            path.to_string()
        } else if path.starts_with('/') {
            format!("{AZURE_MANAGEMENT_BASE}{path}")
        } else {
            format!("{AZURE_MANAGEMENT_BASE}/{path}")
        };
        self.get_json_url(&url).await
    }

    async fn get_json_url<T>(&self, url: &str) -> AppResult<T>
    where
        T: serde::de::DeserializeOwned,
    {
        let token = self.credential.access_token().await?;
        let response = self
            .http
            .get(url)
            .bearer_auth(token)
            .send()
            .await
            .map_err(|error| AppError::BadRequest(format!("Azure API request failed: {error}")))?;

        let status = response.status();
        let body = response
            .text()
            .await
            .map_err(|error| AppError::BadRequest(format!("Azure API read failed: {error}")))?;

        if !status.is_success() {
            return Err(AppError::BadRequest(format_azure_error(
                status.as_u16(),
                &body,
            )));
        }

        serde_json::from_str(&body).map_err(|error| {
            let snippet: String = body.chars().take(240).collect();
            AppError::BadRequest(format!(
                "Azure API returned unexpected response: {error}. Body: {snippet}"
            ))
        })
    }
}

pub fn normalize_vm_id(value: &str) -> String {
    value.trim().to_ascii_lowercase()
}

pub fn account_email_for_subscription(subscription_id: &str) -> String {
    format!("{}@azure.selfos", subscription_id.trim())
}

fn extract_power_state(statuses: &[AzureStatus]) -> String {
    statuses
        .iter()
        .find(|status| status.code.starts_with("PowerState/"))
        .map(|status| status.code.trim_start_matches("PowerState/").to_string())
        .unwrap_or_else(|| "unknown".to_string())
}

fn format_os_name(profile: &AzureStorageProfile) -> Option<String> {
    if let Some(os_disk) = profile.os_disk.as_ref() {
        if let Some(os_type) = os_disk.os_type.as_deref().filter(|value| !value.is_empty()) {
            return Some(os_type.to_string());
        }
    }

    let image = profile.image_reference.as_ref()?;
    let offer = image.offer.as_deref().unwrap_or("").trim();
    let sku = image.sku.as_deref().unwrap_or("").trim();
    match (offer.is_empty(), sku.is_empty()) {
        (true, true) => None,
        (false, true) => Some(offer.to_string()),
        (true, false) => Some(sku.to_string()),
        (false, false) => Some(format!("{offer} {sku}")),
    }
}

fn nic_path(resource_id: &str) -> String {
    format!("{resource_id}?api-version={NIC_API_VERSION}")
}

fn public_ip_path(resource_id: &str) -> String {
    format!("{resource_id}?api-version={PUBLIC_IP_API_VERSION}")
}

fn format_azure_error(http_status: u16, body: &str) -> String {
    if let Ok(parsed) = serde_json::from_str::<AzureErrorResponse>(body) {
        if let Some(error) = parsed.error {
            let code = error.code.unwrap_or_default();
            let message = error.message.unwrap_or_default();
            if !message.is_empty() {
                if code.is_empty() {
                    return format!("HTTP {http_status}: {message}");
                }
                return format!("HTTP {http_status}: {code} — {message}");
            }
        }
    }

    let snippet: String = body.chars().take(240).collect();
    format!("Azure API request failed (HTTP {http_status}): {snippet}")
}

#[cfg(test)]
mod tests {
    use super::{
        account_email_for_subscription, extract_power_state, normalize_vm_id, AzureStatus,
    };

    #[test]
    fn normalize_vm_id_lowercases_arm_id() {
        let id =
            "/subscriptions/ABC/resourceGroups/RG/providers/Microsoft.Compute/virtualMachines/VM1";
        assert_eq!(
            normalize_vm_id(id),
            "/subscriptions/abc/resourcegroups/rg/providers/microsoft.compute/virtualmachines/vm1"
        );
    }

    #[test]
    fn account_email_uses_subscription_id() {
        assert_eq!(
            account_email_for_subscription("sub-123"),
            "sub-123@azure.selfos"
        );
    }

    #[test]
    fn extract_power_state_reads_instance_view_code() {
        let statuses = vec![
            AzureStatus {
                code: "ProvisioningState/succeeded".to_string(),
            },
            AzureStatus {
                code: "PowerState/running".to_string(),
            },
        ];
        assert_eq!(extract_power_state(&statuses), "running");
    }
}
