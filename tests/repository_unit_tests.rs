use selfos_backend::connect;

macro_rules! repo_crud {
    ($module:ident, $create:expr, $update:expr) => {{
        let pool = connect("sqlite::memory:").await.unwrap();
        let created = $module::create(&pool, $create).await.unwrap();
        let id = created.id.clone();
        let fetched = $module::find_by_id(&pool, &id).await.unwrap();
        assert_eq!(fetched.id, id);

        let updated = $module::update(&pool, &id, $update).await.unwrap();
        assert_ne!(updated.updated_at, created.updated_at);
        $module::delete(&pool, &id).await.unwrap();
        assert!($module::find_by_id(&pool, &id).await.is_err());
    }};
}

#[tokio::test]
async fn provider_repository_crud() {
    use selfos_backend::entities::provider::{self, CreateProvider, UpdateProvider};
    repo_crud!(
        provider,
        CreateProvider {
            name: "DO".into(),
            website: None,
            api_base_url: None,
            favicon: None,
            site_title: None,
            site_description: None,
        },
        UpdateProvider {
            website: Some("https://digitalocean.com".into()),
            name: None,
            api_base_url: None,
            favicon: None,
            site_title: None,
            site_description: None,
        }
    );
}

#[tokio::test]
async fn person_repository_crud() {
    use selfos_backend::entities::person::{self, CreatePerson, UpdatePerson};
    repo_crud!(
        person,
        CreatePerson {
            full_name: "Bob".into(),
            emoji: None,
            icon: None,
            photo_blob_id: None,
            email: Some("bob@test.com".into()),
            phone: None,
            role: None,
            wallet_network: None,
            wallet_address: None,
            default_key_id: None,
            notes: None,
        },
        UpdatePerson {
            full_name: None,
            emoji: None,
            icon: None,
            photo_blob_id: None,
            email: None,
            phone: Some("+123".into()),
            role: None,
            wallet_network: None,
            wallet_address: None,
            default_key_id: None,
            notes: None,
        }
    );
}

#[tokio::test]
async fn tag_repository_crud() {
    use selfos_backend::entities::tag::{self, CreateTag, UpdateTag};
    repo_crud!(
        tag,
        CreateTag {
            name: "infra".into(),
            color: Some("#00ff00".into()),
            description: None,
        },
        UpdateTag {
            name: None,
            color: Some("#0000ff".into()),
            description: None,
        }
    );
}

#[tokio::test]
async fn exchange_rate_repository_crud() {
    use selfos_backend::entities::exchange_rate::{self, CreateExchangeRate, UpdateExchangeRate};
    repo_crud!(
        exchange_rate,
        CreateExchangeRate {
            from_currency: "USD".into(),
            to_currency: "GBP".into(),
            rate: 0.79,
            rate_date: "2026-06-18".into(),
            source: None,
            notes: None,
        },
        UpdateExchangeRate {
            from_currency: None,
            to_currency: None,
            rate: Some(0.80),
            rate_date: None,
            source: None,
            notes: None,
        }
    );
}

#[tokio::test]
async fn dns_record_list_dedupes_server_hostname() {
    use selfos_backend::entities::dns_record::{self, CreateDnsRecord, DnsRecordListParams};
    use selfos_backend::entities::domain::{self, CreateDomain};
    use selfos_backend::entities::server::{self, CreateServer};

    let pool = connect("sqlite::memory:").await.unwrap();
    let domain = domain::create(
        &pool,
        CreateDomain {
            name: "example.com".into(),
            owner_person_id: None,
            purchased_for_person_id: None,
            purchased_from_website_id: None,
            managed_by_website_id: None,
            registrar: None,
            registrar_account: None,
            registrar_provider_account_id: None,
            purchase_date: None,
            purchase_price: None,
            purchase_currency: None,
            renewal_price: None,
            renewal_currency: None,
            expiry_date: None,
            auto_renew: None,
            registration_years: None,
            nameservers: None,
            cloudflare_account_id: None,
            cloudflare_zone_id: None,
            porkbun_account_id: None,
            arvan_account_id: None,
            dns_provider: None,
            whois_privacy: None,
            status: None,
            notes: None,
        },
    )
    .await
    .unwrap();
    let server = server::create(
        &pool,
        CreateServer {
            provider_account_id: None,
            linode_account_id: None,
            linode_instance_id: None,
            hetzner_account_id: None,
            hetzner_server_id: None,
            ovh_account_id: None,
            ovh_server_id: None,
            azure_account_id: None,
            azure_vm_id: None,
            arvan_account_id: None,
            arvan_server_id: None,
            name: "srv".into(),
            hostname: None,
            ipv4: Some("203.0.113.50".into()),
            ipv6: None,
            region: None,
            country_code: None,
            latitude: None,
            longitude: None,
            server_type: None,
            cpu_cores: None,
            ram_gb: None,
            storage_gb: None,
            bandwidth_gb: None,
            os_name: None,
            os_version: None,
            init_system: None,
            ssh_user: None,
            ssh_port: None,
            ssh_key_path: None,
            ssh_password_hash: None,
            purchase_date: None,
            renewal_date: None,
            billing_period: None,
            monthly_cost: None,
            currency: None,
            status: None,
            tags: None,
            notes: None,
            last_backup_at: None,
        },
    )
    .await
    .unwrap();

    dns_record::create(
        &pool,
        CreateDnsRecord {
            domain_id: domain.id.clone(),
            server_id: Some(server.id.clone()),
            record_type: "A".into(),
            host: Some("vt2".into()),
            full_hostname: Some("app.example.com".into()),
            value: "203.0.113.50".into(),
            ttl: Some(3600),
            priority: None,
            proxied: Some(false),
            notes: Some("older".into()),
        },
    )
    .await
    .unwrap();

    dns_record::create(
        &pool,
        CreateDnsRecord {
            domain_id: domain.id.clone(),
            server_id: Some(server.id.clone()),
            record_type: "A".into(),
            host: Some("vt2".into()),
            full_hostname: Some("app.example.com".into()),
            value: "203.0.113.50".into(),
            ttl: Some(7200),
            priority: None,
            proxied: Some(false),
            notes: Some("newer".into()),
        },
    )
    .await
    .unwrap();

    let rows = dns_record::list(
        &pool,
        &DnsRecordListParams {
            domain_id: None,
            server_id: Some(server.id.clone()),
        },
    )
    .await
    .unwrap();

    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0].notes.as_deref(), Some("newer"));
}

#[tokio::test]
async fn server_access_create_upserts_on_natural_key() {
    use selfos_backend::entities::person::{self, CreatePerson};
    use selfos_backend::entities::person_key::{self, CreatePersonKey};
    use selfos_backend::entities::server::{self, CreateServer};
    use selfos_backend::entities::server_access::{self, CreateServerAccess};

    let pool = connect("sqlite::memory:").await.unwrap();
    let person = person::create(
        &pool,
        CreatePerson {
            full_name: "Me".into(),
            emoji: None,
            icon: None,
            photo_blob_id: None,
            email: None,
            phone: None,
            role: None,
            wallet_network: None,
            wallet_address: None,
            default_key_id: None,
            notes: None,
        },
    )
    .await
    .unwrap();
    let server = server::create(
        &pool,
        CreateServer {
            provider_account_id: None,
            linode_account_id: None,
            linode_instance_id: None,
            hetzner_account_id: None,
            hetzner_server_id: None,
            ovh_account_id: None,
            ovh_server_id: None,
            azure_account_id: None,
            azure_vm_id: None,
            arvan_account_id: None,
            arvan_server_id: None,
            name: "srv-a".into(),
            hostname: None,
            ipv4: None,
            ipv6: None,
            region: None,
            country_code: None,
            latitude: None,
            longitude: None,
            server_type: None,
            cpu_cores: None,
            ram_gb: None,
            storage_gb: None,
            bandwidth_gb: None,
            os_name: None,
            os_version: None,
            init_system: None,
            ssh_user: None,
            ssh_port: None,
            ssh_key_path: None,
            ssh_password_hash: None,
            purchase_date: None,
            renewal_date: None,
            billing_period: None,
            monthly_cost: None,
            currency: None,
            status: None,
            tags: None,
            notes: None,
            last_backup_at: None,
        },
    )
    .await
    .unwrap();
    let key = person_key::create(
        &pool,
        CreatePersonKey {
            person_id: person.id.clone(),
            key_name: Some("laptop".into()),
            key_type: Some("ssh".into()),
            key_value: Some("-----BEGIN KEY-----".into()),
            fingerprint: None,
            is_active: None,
            expires_at: None,
            notes: None,
        },
    )
    .await
    .unwrap();

    let first = server_access::create(
        &pool,
        CreateServerAccess {
            server_id: server.id.clone(),
            person_id: person.id.clone(),
            key_id: Some(key.id.clone()),
            username: Some("root".into()),
            password_hash: None,
            access_method: None,
            access_type: None,
            granted_at: None,
            expires_at: None,
            notes: Some("initial".into()),
        },
    )
    .await
    .unwrap();

    let second = server_access::create(
        &pool,
        CreateServerAccess {
            server_id: server.id.clone(),
            person_id: person.id.clone(),
            key_id: Some(key.id.clone()),
            username: Some("ubuntu".into()),
            password_hash: None,
            access_method: None,
            access_type: None,
            granted_at: None,
            expires_at: None,
            notes: Some("updated".into()),
        },
    )
    .await
    .unwrap();

    assert_eq!(first.id, second.id);
    assert_eq!(second.username.as_deref(), Some("ubuntu"));
    assert_eq!(second.notes.as_deref(), Some("updated"));

    let rows = server_access::list(
        &pool,
        &server_access::ServerAccessListParams {
            server_id: Some(server.id.clone()),
            person_id: Some(person.id.clone()),
        },
    )
    .await
    .unwrap();
    assert_eq!(rows.len(), 1);
}

#[tokio::test]
async fn server_project_composite_repository_crud() {
    use selfos_backend::entities::project::{self, CreateProject};
    use selfos_backend::entities::provider::{self, CreateProvider};
    use selfos_backend::entities::server::{self, CreateServer};
    use selfos_backend::entities::server_project::{
        self, CreateServerProject, UpdateServerProject,
    };

    let pool = connect("sqlite::memory:").await.unwrap();
    let provider = provider::create(
        &pool,
        CreateProvider {
            name: "H".into(),
            website: None,
            api_base_url: None,
            favicon: None,
            site_title: None,
            site_description: None,
        },
    )
    .await
    .unwrap();
    let server = server::create(
        &pool,
        CreateServer {
            provider_account_id: None,
            linode_account_id: None,
            linode_instance_id: None,
            hetzner_account_id: None,
            hetzner_server_id: None,
            ovh_account_id: None,
            ovh_server_id: None,
            azure_account_id: None,
            azure_vm_id: None,
            arvan_account_id: None,
            arvan_server_id: None,
            name: "s1".into(),
            hostname: None,
            ipv4: None,
            ipv6: None,
            region: None,
            country_code: None,
            latitude: None,
            longitude: None,
            server_type: None,
            cpu_cores: None,
            ram_gb: None,
            storage_gb: None,
            bandwidth_gb: None,
            os_name: None,
            os_version: None,
            init_system: None,
            ssh_user: None,
            ssh_port: None,
            ssh_key_path: None,
            ssh_password_hash: None,
            purchase_date: None,
            renewal_date: None,
            billing_period: None,
            monthly_cost: None,
            currency: None,
            status: None,
            tags: None,
            notes: None,
            last_backup_at: None,
        },
    )
    .await
    .unwrap();
    let project = project::create(
        &pool,
        CreateProject {
            name: "P".into(),
            description: None,
            status: None,
            color: None,
            start_date: None,
            end_date: None,
            notes: None,
        },
    )
    .await
    .unwrap();

    let created = server_project::create(
        &pool,
        CreateServerProject {
            server_id: server.id.clone(),
            project_id: project.id.clone(),
            role: Some("prod".into()),
            assigned_at: None,
        },
    )
    .await
    .unwrap();
    assert_eq!(created.role.as_deref(), Some("prod"));

    let fetched = server_project::find_by_key(&pool, &server.id, &project.id)
        .await
        .unwrap();
    assert_eq!(fetched.server_id, server.id);

    let updated = server_project::update(
        &pool,
        &server.id,
        &project.id,
        UpdateServerProject {
            role: Some("dev".into()),
            assigned_at: None,
        },
    )
    .await
    .unwrap();
    assert_eq!(updated.role.as_deref(), Some("dev"));

    server_project::delete(&pool, &server.id, &project.id)
        .await
        .unwrap();
    assert!(server_project::find_by_key(&pool, &server.id, &project.id)
        .await
        .is_err());
    let _ = provider;
}
