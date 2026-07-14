//! Repository-level CRUD smoke test for every entity module.

use selfos_backend::connect;

macro_rules! entity_smoke {
    ($pool:expr, $module:ident, $create:expr) => {{
        let created = $module::create($pool, $create).await.unwrap();
        let id = created.id.clone();
        let fetched = $module::find_by_id($pool, &id).await.unwrap();
        assert_eq!(fetched.id, id);
        $module::delete($pool, &id).await.unwrap();
        assert!($module::find_by_id($pool, &id).await.is_err());
    }};
}

#[tokio::test]
async fn all_standard_entities_repository_smoke() {
    use selfos_backend::entities::{
        cloudflare_account::{self, CreateCloudflareAccount},
        dns_record::{self, CreateDnsRecord},
        domain::{self, CreateDomain},
        domain_activity::{self, CreateDomainActivity},
        domain_invoice::{self, CreateDomainInvoice},
        exchange_rate::{self, CreateExchangeRate},
        linode_account::{self, CreateLinodeAccount},
        person::{self, CreatePerson},
        person_key::{self, CreatePersonKey},
        person_key_access::{self, CreatePersonKeyAccess},
        project::{self, CreateProject},
        provider::{self, CreateProvider},
        provider_account::{self, CreateProviderAccount},
        server::{self, CreateServer},
        server_access::{self, CreateServerAccess},
        server_activity::{self, CreateServerActivity},
        server_invoice::{self, CreateServerInvoice},
        server_service::{self, CreateServerService},
        server_service_account::{self, CreateServerServiceAccount},
        server_systemd_unit::{self, CreateServerSystemdUnit},
        payout::{self, CreatePayout},
        subscription::{self, CreateSubscription},
        subscription_invoice::{self, CreateSubscriptionInvoice},
        tag::{self, CreateTag},
        tag_assignment::{self, CreateTagAssignment},
        website::{self, CreateWebsite},
        website_account::{self, CreateWebsiteAccount},
    };

    let pool = connect("sqlite::memory:").await.unwrap();

    let provider = provider::create(
        &pool,
        CreateProvider {
            name: "Hetzner".into(),
            website: None,
            api_base_url: None,
            favicon: None,
            site_title: None,
            site_description: None,
        },
    )
    .await
    .unwrap();

    let pa = provider_account::create(
        &pool,
        CreateProviderAccount {
            provider_id: Some(provider.id.clone()),
            account_email: "ops@test.com".into(),
            account_name: None,
            api_key: None,
            api_secret: None,
            totp_secret: None,
            totp_enabled: None,
            is_active: None,
            notes: None,
        },
    )
    .await
    .unwrap();

    entity_smoke!(
        &pool,
        cloudflare_account,
        CreateCloudflareAccount {
            account_email: "cf@test.com".into(),
            api_token: None,
            api_key: None,
            account_id: None,
            project_id: None,
            is_active: None,
            notes: None,
        }
    );

    entity_smoke!(
        &pool,
        linode_account,
        CreateLinodeAccount {
            account_email: "linode@test.com".into(),
            api_token: None,
            account_username: None,
            linode_user_id: None,
            project_id: None,
            is_active: None,
            notes: None,
        }
    );

    let project = project::create(
        &pool,
        CreateProject {
            name: "SelfOS".into(),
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

    let person = person::create(
        &pool,
        CreatePerson {
            full_name: "Alice".into(),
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

    let customer = person::create(
        &pool,
        CreatePerson {
            full_name: "Bob".into(),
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

    let pk = person_key::create(
        &pool,
        CreatePersonKey {
            person_id: person.id.clone(),
            key_name: None,
            key_type: None,
            key_value: None,
            fingerprint: None,
            is_active: None,
            expires_at: None,
            notes: None,
        },
    )
    .await
    .unwrap();

    entity_smoke!(
        &pool,
        person_key_access,
        CreatePersonKeyAccess {
            key_id: pk.id.clone(),
            person_id: customer.id.clone(),
            access_role: None,
            granted_at: None,
            notes: None,
        }
    );

    let registrar = website::create(
        &pool,
        CreateWebsite {
            name: "Sav.com".into(),
            site_type: "registrar".into(),
            url: None,
            is_cloudflare: None,
            api_base_url: None,
            favicon: None,
            notes: None,
        },
    )
    .await
    .unwrap();

    let dns_panel = website::create(
        &pool,
        CreateWebsite {
            name: "Cloudflare".into(),
            site_type: "cloudflare".into(),
            url: None,
            is_cloudflare: Some(true),
            api_base_url: None,
            favicon: None,
            notes: None,
        },
    )
    .await
    .unwrap();

    entity_smoke!(
        &pool,
        website_account,
        CreateWebsiteAccount {
            website_id: registrar.id.clone(),
            account_name: "main".into(),
            username: None,
            password_hash: None,
            api_key: None,
            api_secret: None,
            totp_secret: None,
            role: None,
            is_active: None,
            notes: None,
        }
    );

    let server = server::create(
        &pool,
        CreateServer {
            provider_account_id: Some(pa.id.clone()),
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
            name: "prod-1".into(),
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

    let cf = cloudflare_account::create(
        &pool,
        CreateCloudflareAccount {
            account_email: "cf2@test.com".into(),
            api_token: None,
            api_key: None,
            account_id: None,
            project_id: None,
            is_active: None,
            notes: None,
        },
    )
    .await
    .unwrap();

    let domain = domain::create(
        &pool,
        CreateDomain {
            name: "example.test".into(),
            owner_person_id: Some(person.id.clone()),
            purchased_for_person_id: Some(customer.id.clone()),
            purchased_from_website_id: Some(registrar.id.clone()),
            managed_by_website_id: Some(dns_panel.id.clone()),
            registrar: None,
            registrar_account: None,
            registrar_provider_account_id: Some(pa.id.clone()),
            purchase_date: None,
            purchase_price: None,
            purchase_currency: None,
            renewal_price: None,
            renewal_currency: None,
            expiry_date: None,
            auto_renew: None,
            registration_years: None,
            nameservers: None,
            cloudflare_account_id: Some(cf.id.clone()),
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

    entity_smoke!(
        &pool,
        dns_record,
        CreateDnsRecord {
            domain_id: domain.id.clone(),
            server_id: Some(server.id.clone()),
            record_type: "A".into(),
            host: None,
            full_hostname: None,
            value: "1.2.3.4".into(),
            ttl: None,
            priority: None,
            proxied: None,
            notes: None,
        }
    );

    entity_smoke!(
        &pool,
        domain_activity,
        CreateDomainActivity {
            domain_id: domain.id.clone(),
            action_type: "dns_update".into(),
            description: None,
            metadata: None,
            performed_by: None,
        }
    );

    entity_smoke!(
        &pool,
        domain_invoice,
        CreateDomainInvoice {
            domain_id: domain.id.clone(),
            person_id: None,
            period_start: None,
            period_end: None,
            amount: 9.99,
            currency: None,
            due_date: None,
            paid_date: None,
            status: None,
            description: None,
            invoice_number: None,
            invoice_url: None,
        }
    );

    entity_smoke!(
        &pool,
        server_access,
        CreateServerAccess {
            server_id: server.id.clone(),
            person_id: person.id.clone(),
            key_id: Some(pk.id.clone()),
            username: None,
            password_hash: None,
            access_method: None,
            access_type: None,
            granted_at: None,
            expires_at: None,
            notes: None,
        }
    );

    let service = server_service::create(
        &pool,
        CreateServerService {
            server_id: Some(server.id.clone()),
            service_name: Some("nginx".into()),
            version: None,
            port_start: None,
            port_end: None,
            web_ui_url: None,
            is_web: None,
            is_running: None,
            notes: None,
        },
    )
    .await
    .unwrap();

    entity_smoke!(
        &pool,
        server_service_account,
        CreateServerServiceAccount {
            server_service_id: service.id.clone(),
            account_name: "admin".into(),
            username: None,
            password_hash: None,
            totp_secret: None,
            access_url: None,
            role_in_service: None,
            is_active: None,
            expires_at: None,
            notes: None,
        }
    );

    entity_smoke!(
        &pool,
        server_systemd_unit,
        CreateServerSystemdUnit {
            server_id: server.id.clone(),
            unit_name: "nginx.service".into(),
            unit_type: None,
            is_enabled: None,
            is_active: None,
            description: None,
            notes: None,
        }
    );

    entity_smoke!(
        &pool,
        server_invoice,
        CreateServerInvoice {
            server_id: server.id.clone(),
            person_id: None,
            period_start: None,
            period_end: None,
            amount: 5.0,
            currency: None,
            due_date: None,
            paid_date: None,
            status: None,
            description: None,
            invoice_number: None,
            invoice_url: None,
        }
    );

    entity_smoke!(
        &pool,
        exchange_rate,
        CreateExchangeRate {
            from_currency: "USD".into(),
            to_currency: "EUR".into(),
            rate: 0.92,
            rate_date: "2026-06-18".into(),
            source: None,
            notes: None,
        }
    );

    let subscription = subscription::create(
        &pool,
        CreateSubscription {
            name: "Netflix".into(),
            description: None,
            person_id: None,
            amount: 15.99,
            currency: Some("USD".into()),
            billing_cycle: Some("monthly".into()),
            status: Some("active".into()),
            start_date: None,
            next_billing_date: Some("2026-08-01".into()),
            cancel_reminder_date: None,
            end_date: None,
            auto_renew: Some(true),
            category: Some("media".into()),
            website_id: None,
            website_account_id: None,
            url: None,
            notes: None,
        },
    )
    .await
    .unwrap();
    assert!(!subscription.person_id.is_empty());

    entity_smoke!(
        &pool,
        subscription_invoice,
        CreateSubscriptionInvoice {
            subscription_id: subscription.id.clone(),
            person_id: None,
            period_start: None,
            period_end: None,
            amount: 15.99,
            currency: Some("USD".into()),
            due_date: Some("2026-08-01".into()),
            paid_date: None,
            status: Some("pending".into()),
            description: Some("August".into()),
            invoice_number: None,
            invoice_url: None,
        }
    );

    subscription::delete(&pool, &subscription.id).await.unwrap();

    entity_smoke!(
        &pool,
        payout,
        CreatePayout {
            name: "Monthly payout".into(),
            person_id: person.id.clone(),
            project_id: Some(project.id.clone()),
            amount: 2000.0,
            currency: Some("USD".into()),
            frequency: Some("monthly".into()),
            payment_day: Some(6),
            status: Some("active".into()),
            start_date: None,
            next_payment_date: Some("2026-07-06".into()),
            end_date: None,
            description: Some("Project stipend".into()),
            notes: None,
        }
    );

    entity_smoke!(
        &pool,
        server_activity,
        CreateServerActivity {
            server_id: server.id.clone(),
            action_type: "reboot".into(),
            description: None,
            metadata: None,
            performed_by: None,
            ip_address: None,
            user_agent: None,
        }
    );

    entity_smoke!(
        &pool,
        tag,
        CreateTag {
            name: "prod".into(),
            color: None,
            description: None,
        }
    );

    let tag = tag::create(
        &pool,
        CreateTag {
            name: "infra".into(),
            color: None,
            description: None,
        },
    )
    .await
    .unwrap();

    entity_smoke!(
        &pool,
        tag_assignment,
        CreateTagAssignment {
            tag_id: tag.id.clone(),
            taggable_type: "server".into(),
            taggable_id: server.id.clone(),
            assigned_by: None,
            notes: None,
        }
    );

    // composite entities
    use selfos_backend::entities::{
        project_dns_record::{self, CreateProjectDnsRecord},
        project_domain::{self, CreateProjectDomain},
        project_person::{self, CreateProjectPerson},
        server_project::{self, CreateServerProject},
    };

    let sp = server_project::create(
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
    assert_eq!(sp.server_id, server.id);
    server_project::delete(&pool, &server.id, &project.id)
        .await
        .unwrap();

    let pp = project_person::create(
        &pool,
        CreateProjectPerson {
            project_id: project.id.clone(),
            person_id: person.id.clone(),
            role: None,
            notes: None,
            assigned_at: None,
        },
    )
    .await
    .unwrap();
    assert_eq!(pp.person_id, person.id);
    project_person::delete(&pool, &project.id, &person.id)
        .await
        .unwrap();

    let pd = project_domain::create(
        &pool,
        CreateProjectDomain {
            project_id: project.id.clone(),
            domain_id: domain.id.clone(),
            role: Some("primary".into()),
            assigned_at: None,
        },
    )
    .await
    .unwrap();
    assert_eq!(pd.domain_id, domain.id);
    project_domain::delete(&pool, &project.id, &domain.id)
        .await
        .unwrap();

    let dns = dns_record::create(
        &pool,
        CreateDnsRecord {
            domain_id: domain.id.clone(),
            server_id: Some(server.id.clone()),
            record_type: "A".into(),
            host: None,
            full_hostname: None,
            value: "1.2.3.4".into(),
            ttl: None,
            priority: None,
            proxied: None,
            notes: None,
        },
    )
    .await
    .unwrap();

    let pdr = project_dns_record::create(
        &pool,
        CreateProjectDnsRecord {
            project_id: project.id.clone(),
            dns_record_id: dns.id.clone(),
            role: Some("web".into()),
            assigned_at: None,
        },
    )
    .await
    .unwrap();
    assert_eq!(pdr.dns_record_id, dns.id);
    project_dns_record::delete(&pool, &project.id, &dns.id)
        .await
        .unwrap();
    dns_record::delete(&pool, &dns.id).await.unwrap();

    let _ = (
        provider, pa, project, person, customer, pk, registrar, dns_panel, server, cf, domain,
        service, tag,
    );
}
