//! SelfOS browser demo core (WASM).
//!
//! Exposes a JSON request/response API used by the frontend when
//! `VITE_SELFOS_DEMO_WASM=1`. Storage is **in-memory** for the page session
//! (reload reseeds unless the TS layer snapshots elsewhere).

use std::collections::HashMap;
use std::sync::Mutex;

use serde_json::{json, Map, Value};
use wasm_bindgen::prelude::*;

static STORE: Mutex<Option<Store>> = Mutex::new(None);

struct Store {
    /// section_id → (record_id → JSON object)
    sections: HashMap<String, HashMap<String, Value>>,
}

impl Store {
    fn new() -> Self {
        let mut s = Self {
            sections: HashMap::new(),
        };
        s.seed();
        s
    }

    fn put(&mut self, section: &str, id: &str, mut data: Value) {
        if let Some(obj) = data.as_object_mut() {
            obj.insert("id".into(), json!(id));
        }
        self.sections
            .entry(section.to_string())
            .or_default()
            .insert(id.to_string(), data);
    }

    fn list(&self, section: &str) -> Vec<Value> {
        self.sections
            .get(section)
            .map(|m| m.values().cloned().collect())
            .unwrap_or_default()
    }

    fn get(&self, section: &str, id: &str) -> Option<Value> {
        self.sections.get(section)?.get(id).cloned()
    }

    fn delete(&mut self, section: &str, id: &str) -> bool {
        self.sections
            .get_mut(section)
            .and_then(|m| m.remove(id))
            .is_some()
    }


    fn seed(&mut self) {
        // Keep IDs/names aligned with frontend/src/demo/seed.ts
        const ME: &str = "per_demo0000000000000001";
        const JORDAN: &str = "per_demo0000000000000002";
        const RILEY: &str = "per_demo0000000000000003";
        const CASEY: &str = "per_demo0000000000000004";
        const PRJ: &str = "prj_demo0000000000000001";
        const PRJ2: &str = "prj_demo0000000000000002";
        const PRJ3: &str = "prj_demo0000000000000003";
        const PRJ4: &str = "prj_demo0000000000000004";
        const PRJ5: &str = "prj_demo0000000000000005";
        const PRJ6: &str = "prj_demo0000000000000006";
        const PRV: &str = "prv_demo0000000000000001";
        const PRV_CF: &str = "prv_demo0000000000000002";
        const PRV_LN: &str = "prv_demo0000000000000003";
        const PRV_AV: &str = "prv_demo0000000000000004";
        const PAC: &str = "pac_demo0000000000000001";
        const PAC_LN: &str = "pac_demo0000000000000002";
        const PAC_AV: &str = "pac_demo0000000000000003";
        const CFA: &str = "cfa_demo0000000000000001";
        const LNA: &str = "lna_demo0000000000000001";
        const LNA2: &str = "lna_demo0000000000000002";
        const HZA: &str = "hza_demo0000000000000001";
        const OVA: &str = "ova_demo0000000000000001";
        const AZA: &str = "aza_demo0000000000000001";
        const AVA: &str = "ava_demo0000000000000001";
        const AVA2: &str = "ava_demo0000000000000002";
        const PBA: &str = "pba_demo0000000000000001";
        const BLB: &str = "blb_demo0000000000000001";
        const SRV: &str = "srv_demo0000000000000001";
        const SRV2: &str = "srv_demo0000000000000002";
        const SRV3: &str = "srv_demo0000000000000003";
        const SRV4: &str = "srv_demo0000000000000004";
        const SRV5: &str = "srv_demo0000000000000005";
        const DOM: &str = "dom_demo0000000000000001";
        const DOM2: &str = "dom_demo0000000000000002";
        const DOM3: &str = "dom_demo0000000000000003";
        const DNS_A: &str = "dns_demo0000000000000001";
        const DNS_WWW: &str = "dns_demo0000000000000002";
        const DNS_AV: &str = "dns_demo0000000000000003";
        const WEB: &str = "web_demo0000000000000001";
        const WEB2: &str = "web_demo0000000000000002";
        const WAC: &str = "wac_demo0000000000000001";
        const KEY: &str = "key_demo0000000000000001";
        const KXA: &str = "kxa_demo0000000000000001";
        const SAC: &str = "sac_demo0000000000000001";
        const SSV: &str = "ssv_demo0000000000000001";
        const SSA: &str = "ssa_demo0000000000000001";
        const SSU: &str = "ssu_demo0000000000000001";
        const SAT: &str = "sat_demo0000000000000001";
        const DAC: &str = "dac_demo0000000000000001";
        const DIN: &str = "din_demo0000000000000001";
        const SIN: &str = "sin_demo0000000000000001";
        const HIN: &str = "hin_demo0000000000000001";
        const HII: &str = "hii_demo0000000000000001";
        const SUB: &str = "sub_demo0000000000000001";
        const SBI: &str = "sbi_demo0000000000000001";
        const PAY: &str = "pay_demo0000000000000001";
        const PAY2: &str = "pay_demo0000000000000002";
        const WAL: &str = "wal_demo0000000000000001";
        const TAG_PROD: &str = "tag_demo0000000000000001";
        const TAG_TEAM: &str = "tag_demo0000000000000002";
        const TAG_FIN: &str = "tag_demo0000000000000003";
        const TAG_CLOUD: &str = "tag_demo0000000000000004";
        const TAG_PRJ: &str = "tag_demo0000000000000005";
        let now = "2026-07-13T00:00:00Z";

        let stamp = |mut v: Value| -> Value {
            if let Some(o) = v.as_object_mut() {
                o.entry("created_at".to_string())
                    .or_insert_with(|| json!(now));
                o.entry("updated_at".to_string())
                    .or_insert_with(|| json!(now));
            }
            v
        };

        // Core
        self.put("providers", PRV, stamp(json!({"name":"Hetzner","website":"https://www.hetzner.com","notes":"Demo cloud provider"})));
        self.put("providers", PRV_CF, stamp(json!({"name":"Cloudflare","website":"https://www.cloudflare.com","notes":"Demo DNS / CDN"})));
        self.put("providers", PRV_LN, stamp(json!({"name":"Linode / Akamai","website":"https://www.linode.com","notes":"Demo Linode / Akamai Cloud provider"})));
        self.put("providers", PRV_AV, stamp(json!({"name":"ArvanCloud","website":"https://www.arvancloud.ir","notes":"Demo ArvanCloud (IaaS + CDN)"})));
        self.put("provider-accounts", PAC, stamp(json!({"provider_id":PRV,"account_name":"Hetzner Production","account_email":"billing@selfos.demo","is_active":true})));
        self.put("provider-accounts", PAC_LN, stamp(json!({"provider_id":PRV_LN,"account_name":"Linode Production","account_email":"linode@selfos.demo","is_active":true})));
        self.put("provider-accounts", PAC_AV, stamp(json!({"provider_id":PRV_AV,"account_name":"Arvan Production","account_email":"arvan@selfos.demo","is_active":true})));
        self.put("cloudflare-accounts", CFA, stamp(json!({"account_email":"cf@selfos.demo","account_name":"SelfOS CF","api_token":"demo-cf-token","is_active":true})));
        self.put("linode-accounts", LNA, stamp(json!({"account_email":"linode@selfos.demo","api_token":"demo-linode-token","account_username":"selfos-demo","linode_user_id":"12345001","project_id":PRJ,"is_active":true,"notes":"Primary Linode account (US / EU workloads)"})));
        self.put("linode-accounts", LNA2, stamp(json!({"account_email":"linode.staging@selfos.demo","api_token":"demo-linode-staging-token","account_username":"selfos-staging","linode_user_id":"12345002","project_id":PRJ2,"is_active":true,"notes":"Staging Linode account"})));
        self.put("hetzner-accounts", HZA, stamp(json!({"account_email":"hetzner@selfos.demo","api_token":"demo-hetzner-token","account_name":"SelfOS Hetzner","is_active":true})));
        self.put("ovh-accounts", OVA, stamp(json!({"account_email":"ovh@selfos.demo","application_key":"demo-ak","application_secret":"demo-as","consumer_key":"demo-ck","endpoint":"ovh-eu","account_name":"SelfOS OVH","is_active":true})));
        self.put("azure-accounts", AZA, stamp(json!({"account_email":"azure@selfos.demo","tenant_id":"demo-tenant","client_id":"demo-client","client_secret":"demo-secret","subscription_id":"demo-sub-id","subscription_name":"SelfOS Azure","account_name":"SelfOS Azure","is_active":true})));
        self.put("arvan-accounts", AVA, stamp(json!({"account_email":"arvan@selfos.demo","api_key":"demo-arvan-key","account_name":"SelfOS Arvan","project_id":PRJ,"account_balance_rials":12500000,"account_balance_display":"12,500,000 IRR","balance_synced_at":"2026-07-12T18:00:00Z","monthly_estimate_rials":3200000,"monthly_estimate_display":"~3.2M IRR / mo","cdn_domain_count":2,"instances_used":2,"cores_used":4,"ram_used_mb":8192,"billing_synced_at":"2026-07-12T18:00:00Z","is_active":true,"notes":"Primary ArvanCloud account (compute + CDN)"})));
        self.put("arvan-accounts", AVA2, stamp(json!({"account_email":"arvan.cdn@selfos.demo","api_key":"demo-arvan-cdn-key","account_name":"SelfOS Arvan CDN","project_id":PRJ2,"account_balance_rials":4100000,"account_balance_display":"4,100,000 IRR","balance_synced_at":"2026-07-11T12:00:00Z","monthly_estimate_rials":890000,"monthly_estimate_display":"~890k IRR / mo","cdn_domain_count":1,"instances_used":0,"cores_used":0,"ram_used_mb":0,"billing_synced_at":"2026-07-11T12:00:00Z","is_active":true,"notes":"CDN-only Arvan account"})));
        self.put("blobs", BLB, stamp(json!({"storage_path":"demo/readme.txt","original_filename":"readme.txt","mime_type":"text/plain","size_bytes":128,"sha256":"demo00000000000000000000000000000000000000000000000000000000000000"})));
        self.put("projects", PRJ, stamp(json!({"name":"Northwind App","description":"Customer-facing SaaS — app, API, and primary domain stack","status":"active","color":"#14b8a6","start_date":"2026-01-01","notes":"Primary production project (Hetzner + Linode + Arvan)"})));
        self.put("projects", PRJ2, stamp(json!({"name":"Edge CDN","description":"Global edge / CDN experiments and staging workloads","status":"active","color":"#6366f1","start_date":"2026-03-01","notes":"Uses Linode staging + Arvan CDN accounts"})));
        self.put("projects", PRJ3, stamp(json!({"name":"Madmail Relay","description":"Mail / relay platform deploy pipeline (demo)","status":"active","color":"#f97316","start_date":"2026-02-15","notes":"Deployment and messaging infra"})));
        self.put("projects", PRJ4, stamp(json!({"name":"Internal Ops","description":"Billing, wallets, payouts, and team tooling","status":"active","color":"#eab308","start_date":"2025-11-01","notes":"Finance + people home project"})));
        self.put("projects", PRJ5, stamp(json!({"name":"Docs Portal","description":"Public documentation and marketing site","status":"active","color":"#0ea5e9","start_date":"2026-04-01","notes":"Lightweight static site project"})));
        self.put("projects", PRJ6, stamp(json!({"name":"Legacy Archive","description":"Sunset systems kept for historical reference","status":"archived","color":"#94a3b8","start_date":"2024-06-01","end_date":"2026-01-31","notes":"No active servers — archive only"})));

        // People
        self.put("people", ME, stamp(json!({"full_name":"Me","email":"me@selfos.demo","phone":"+1-555-0100","role":"owner","emoji":"🧑‍💻","notes":"selfos:me","default_key_id":KEY})));
        self.put("people", JORDAN, stamp(json!({"full_name":"Jordan Blake","email":"jordan.blake@selfos.demo","phone":"+1-555-0101","role":"contractor","emoji":"🚀","notes":"Primary payee for demo payouts"})));
        self.put("people", RILEY, stamp(json!({"full_name":"Riley Chen","email":"riley.chen@selfos.demo","phone":"+1-555-0102","role":"developer","emoji":"⚙️"})));
        self.put("people", CASEY, stamp(json!({"full_name":"Casey Morgan","email":"casey.morgan@selfos.demo","phone":"+1-555-0103","role":"ops","emoji":"🛰️"})));

        // Websites
        self.put("websites", WEB, stamp(json!({"name":"GitHub","site_type":"saas","url":"https://github.com","is_cloudflare":false})));
        self.put("websites", WEB2, stamp(json!({"name":"Cloudflare Dashboard","site_type":"panel","url":"https://dash.cloudflare.com","is_cloudflare":true})));
        self.put("website-accounts", WAC, stamp(json!({"website_id":WEB,"account_name":"selfos-org","username":"selfos-demo","role":"owner","is_active":true})));

        // Domains
        self.put("porkbun-accounts", PBA, stamp(json!({"account_email":"porkbun@selfos.demo","api_key":"demo-pb-key","secret_api_key":"demo-pb-secret","account_name":"SelfOS Porkbun","is_active":true})));
        const DOM4: &str = "dom_demo0000000000000004";
        const DNS_MX: &str = "dns_demo0000000000000004";
        const DNS_TXT: &str = "dns_demo0000000000000005";
        const DNS_PB: &str = "dns_demo0000000000000006";
        const DNS_MAIL: &str = "dns_demo0000000000000007";
        const SRV6: &str = "srv_demo0000000000000006";
        self.put("domains", DOM, stamp(json!({"name":"selfos.demo","status":"active","owner_person_id":ME,"purchased_for_person_id":ME,"cloudflare_account_id":CFA,"cloudflare_zone_id":"zone_selfos_demo_001","registrar":"Cloudflare","expiry_date":"2027-06-15","renewal_price":12.99,"renewal_currency":"USD","auto_renew":true,"dns_provider":"Cloudflare","whois_privacy":true})));
        self.put("domains", DOM2, stamp(json!({"name":"northwind.app","status":"active","owner_person_id":ME,"porkbun_account_id":PBA,"registrar":"Porkbun","expiry_date":"2026-12-01","renewal_price":9.99,"renewal_currency":"USD","auto_renew":true,"dns_provider":"Porkbun"})));
        self.put("domains", DOM3, stamp(json!({"name":"arvan-edge.demo","status":"active","owner_person_id":ME,"purchased_for_person_id":ME,"arvan_account_id":AVA,"registrar":"ArvanCloud","expiry_date":"2026-11-01","auto_renew":true,"dns_provider":"ArvanCloud","whois_privacy":true,"notes":"Demo domain on Arvan CDN"})));
        self.put("domains", DOM4, stamp(json!({"name":"madmail.demo","status":"active","owner_person_id":ME,"cloudflare_account_id":CFA,"cloudflare_zone_id":"zone_madmail_demo_001","registrar":"Cloudflare","expiry_date":"2027-02-01","renewal_price":10.44,"renewal_currency":"USD","auto_renew":true,"dns_provider":"Cloudflare","notes":"Madmail Relay project domain"})));
        self.put("dns-records", DNS_A, stamp(json!({"domain_id":DOM,"server_id":SRV,"record_type":"A","host":"@","full_hostname":"selfos.demo","value":"203.0.113.10","ttl":300,"proxied":true})));
        self.put("dns-records", DNS_WWW, stamp(json!({"domain_id":DOM,"record_type":"CNAME","host":"www","full_hostname":"www.selfos.demo","value":"selfos.demo","ttl":300,"proxied":true})));
        self.put("dns-records", DNS_AV, stamp(json!({"domain_id":DOM3,"server_id":SRV4,"record_type":"A","host":"@","full_hostname":"arvan-edge.demo","value":"185.143.233.10","ttl":120,"proxied":true})));
        self.put("dns-records", DNS_MX, stamp(json!({"domain_id":DOM,"record_type":"MX","host":"@","full_hostname":"selfos.demo","value":"mail.selfos.demo","ttl":3600,"priority":10,"proxied":false})));
        self.put("dns-records", DNS_TXT, stamp(json!({"domain_id":DOM,"record_type":"TXT","host":"@","full_hostname":"selfos.demo","value":"v=spf1 include:_spf.google.com ~all","ttl":3600,"proxied":false})));
        self.put("dns-records", DNS_PB, stamp(json!({"domain_id":DOM2,"server_id":SRV3,"record_type":"A","host":"@","full_hostname":"northwind.app","value":"203.0.113.30","ttl":300,"proxied":false})));
        self.put("dns-records", DNS_MAIL, stamp(json!({"domain_id":DOM4,"server_id":SRV3,"record_type":"A","host":"@","full_hostname":"madmail.demo","value":"203.0.113.30","ttl":300,"proxied":true})));
        self.put("domain-activities", DAC, stamp(json!({"domain_id":DOM,"action_type":"renewed","description":"Auto-renewed for 1 year","performed_by":"me"})));

        // Servers
        self.put("servers", SRV, stamp(json!({"name":"demo-edge-1","hostname":"edge1.selfos.demo","status":"active","ipv4":"203.0.113.10","region":"fsn1","country_code":"DE","latitude":52.52,"longitude":13.405,"server_type":"cx22","cpu_cores":2,"ram_gb":4,"storage_gb":40,"os_name":"Ubuntu","os_version":"24.04","init_system":"systemd","ssh_user":"root","ssh_port":22,"monthly_cost":8.5,"currency":"USD","billing_period":"monthly","hetzner_account_id":HZA,"renewal_date":"2026-08-01"})));
        self.put("servers", SRV2, stamp(json!({"name":"demo-db-1","hostname":"db1.selfos.demo","status":"active","ipv4":"203.0.113.20","ipv6":"2001:db8::20","region":"us-east","country_code":"US","latitude":39.04,"longitude":-77.49,"server_type":"g6-standard-2","cpu_cores":2,"ram_gb":4,"storage_gb":80,"os_name":"Debian","os_version":"12","init_system":"systemd","ssh_user":"root","ssh_port":22,"monthly_cost":24.0,"currency":"USD","billing_period":"monthly","linode_account_id":LNA,"linode_instance_id":"51234001","renewal_date":"2026-08-05","notes":"Linode Postgres / Redis host"})));
        self.put("servers", SRV3, stamp(json!({"name":"madmail-eu-1","hostname":"madmail-eu-1.selfos.demo","status":"active","ipv4":"203.0.113.30","region":"eu-west","country_code":"GB","latitude":51.5,"longitude":-0.12,"server_type":"g6-standard-2","cpu_cores":2,"ram_gb":4,"storage_gb":80,"os_name":"Debian","os_version":"12","init_system":"systemd","ssh_user":"root","ssh_port":22,"monthly_cost":24.0,"currency":"USD","billing_period":"monthly","linode_account_id":LNA2,"linode_instance_id":"51234002","renewal_date":"2026-08-03","notes":"Managed services server — Madmail (demo deploy)"})));
        self.put("servers", SRV4, stamp(json!({"name":"demo-arvan-edge","hostname":"ir-edge1.selfos.demo","status":"active","ipv4":"185.143.233.10","region":"ir-thr-ba1","country_code":"IR","latitude":35.69,"longitude":51.39,"server_type":"g1-2-2-40","cpu_cores":2,"ram_gb":2,"storage_gb":40,"os_name":"Ubuntu","os_version":"22.04","init_system":"systemd","ssh_user":"ubuntu","ssh_port":22,"monthly_cost":12.0,"currency":"USD","billing_period":"monthly","arvan_account_id":AVA,"arvan_server_id":"arvan-srv-demo-0001","renewal_date":"2026-08-08","notes":"ArvanCloud Tehran edge"})));
        self.put("servers", SRV5, stamp(json!({"name":"relay-ir-1","hostname":"relay-ir-1.selfos.demo","status":"active","ipv4":"185.143.233.20","region":"ir-thr-fr1","country_code":"IR","latitude":35.7,"longitude":51.4,"server_type":"g1-4-4-80","cpu_cores":4,"ram_gb":4,"storage_gb":80,"os_name":"Debian","os_version":"12","init_system":"systemd","ssh_user":"ubuntu","ssh_port":22,"monthly_cost":28.0,"currency":"USD","billing_period":"monthly","arvan_account_id":AVA,"arvan_server_id":"arvan-srv-demo-0002","renewal_date":"2026-08-08","notes":"Managed services server — Chatmail Relay (demo deploy)"})));
        self.put("servers", SRV6, stamp(json!({"name":"demo-ovh-backup","hostname":"backup.ovh.selfos.demo","status":"active","ipv4":"51.38.0.10","region":"gra","country_code":"FR","server_type":"s1-2","cpu_cores":1,"ram_gb":2,"storage_gb":20,"os_name":"Ubuntu","os_version":"22.04","ssh_user":"ubuntu","ssh_port":22,"monthly_cost":3.5,"currency":"EUR","billing_period":"monthly","ovh_account_id":OVA,"renewal_date":"2026-08-12","notes":"OVH backup host"})));
        self.put("person-keys", KEY, stamp(json!({"person_id":ME,"key_name":"laptop","key_type":"ssh","key_value":"ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIDEMOseedselfoskey selfos-demo","fingerprint":"SHA256:demoFingerprint0000000000000000000","is_active":true})));
        self.put("person-key-access", KXA, stamp(json!({"key_id":KEY,"person_id":RILEY,"access_role":"use","granted_at":"2026-01-15"})));
        self.put("server-access", SAC, stamp(json!({"server_id":SRV,"person_id":ME,"key_id":KEY,"username":"root","access_method":"ssh_key","access_type":"admin","granted_at":"2026-01-01"})));
        self.put("server-access", "sac_demo0000000000000002", stamp(json!({"server_id":SRV2,"person_id":ME,"key_id":KEY,"username":"root","access_method":"ssh_key","access_type":"admin","granted_at":"2026-02-01"})));
        self.put("server-access", "sac_demo0000000000000003", stamp(json!({"server_id":SRV4,"person_id":ME,"key_id":KEY,"username":"ubuntu","access_method":"ssh_key","access_type":"admin","granted_at":"2026-03-01"})));
        self.put("server-access", "sac_demo0000000000000004", stamp(json!({"server_id":SRV3,"person_id":RILEY,"key_id":KEY,"username":"root","access_method":"ssh_key","access_type":"deploy","granted_at":"2026-04-01"})));
        self.put("server-services", SSV, stamp(json!({"server_id":SRV,"service_name":"caddy","version":"2.8","port_start":443,"port_end":443,"web_ui_url":"https://selfos.demo","is_web":true,"is_running":true})));
        self.put("server-services", "ssv_demo0000000000000002", stamp(json!({"server_id":SRV2,"service_name":"postgresql","version":"16","port_start":5432,"port_end":5432,"is_web":false,"is_running":true})));
        self.put("server-services", "ssv_demo0000000000000003", stamp(json!({"server_id":SRV4,"service_name":"nginx","version":"1.26","port_start":443,"port_end":443,"web_ui_url":"https://arvan-edge.demo","is_web":true,"is_running":true})));
        self.put("server-service-accounts", SSA, stamp(json!({"server_service_id":SSV,"account_name":"admin","username":"admin","role_in_service":"admin","is_active":true,"access_url":"https://selfos.demo/admin"})));
        self.put("server-systemd-units", SSU, stamp(json!({"server_id":SRV,"unit_name":"caddy.service","unit_type":"service","is_enabled":true,"is_active":true,"description":"Caddy web server"})));
        self.put("server-systemd-units", "ssu_demo0000000000000002", stamp(json!({"server_id":SRV2,"unit_name":"postgresql.service","unit_type":"service","is_enabled":true,"is_active":true,"description":"PostgreSQL database"})));
        self.put("server-activities", SAT, stamp(json!({"server_id":SRV,"action_type":"reboot","description":"Scheduled reboot after kernel update","performed_by":"me","ip_address":"198.51.100.1"})));
        self.put("server-activities", "sat_demo0000000000000002", stamp(json!({"server_id":SRV4,"action_type":"provision","description":"Created ArvanCloud instance via demo seed","performed_by":"me","ip_address":"185.143.233.10"})));

        // Finance
        self.put("domain-invoices", DIN, stamp(json!({"domain_id":DOM,"person_id":ME,"amount":12.99,"currency":"USD","due_date":"2026-08-10","status":"pending","description":"Domain renewal","invoice_number":"DOM-2026-08"})));
        self.put("server-invoices", SIN, stamp(json!({"server_id":SRV,"person_id":ME,"amount":8.5,"currency":"USD","due_date":"2026-08-01","status":"pending","description":"Hetzner server monthly","invoice_number":"SRV-2026-08"})));
        self.put("server-invoices", "sin_demo0000000000000002", stamp(json!({"server_id":SRV2,"person_id":ME,"amount":24.0,"currency":"USD","due_date":"2026-08-05","status":"pending","description":"Linode g6-standard-2 monthly","invoice_number":"LND-2026-08"})));
        self.put("server-invoices", "sin_demo0000000000000003", stamp(json!({"server_id":SRV4,"person_id":ME,"amount":12.0,"currency":"USD","due_date":"2026-08-08","status":"pending","description":"ArvanCloud edge monthly (est. USD)","invoice_number":"ARV-2026-08"})));
        self.put("hetzner-invoices", HIN, stamp(json!({"hetzner_account_id":HZA,"invoice_number":"HTZ-DEMO-001","invoice_date":"2026-07-01","customer_id":"CUST-DEMO","currency":"EUR","subtotal_excl_vat":7.14,"tax_rate":19.0,"tax_amount":1.36,"total_incl_vat":8.5,"status":"imported","extracted_data":"{\"demo\":true}","source_filename":"hetzner-demo.pdf","blob_id":BLB})));
        self.put("hetzner-invoice-items", HII, stamp(json!({"hetzner_invoice_id":HIN,"position":1,"product_code":"CX22","description":"CX22 cloud server","unit":"month","quantity":1,"unit_price_excl_vat":7.14,"total_excl_vat":7.14,"server_id":SRV})));
        self.put("subscriptions", SUB, stamp(json!({"name":"GitHub Pro","description":"Team plan (demo)","person_id":ME,"amount":4.0,"currency":"USD","billing_cycle":"monthly","status":"active","next_billing_date":"2026-08-01","cancel_reminder_date":"2026-07-25","auto_renew":true,"category":"software","website_id":WEB})));
        self.put("subscription-invoices", SBI, stamp(json!({"subscription_id":SUB,"person_id":ME,"amount":4.0,"currency":"USD","due_date":"2026-08-01","status":"pending","description":"August charge","invoice_number":"SUB-2026-08"})));
        self.put("payouts", PAY, stamp(json!({"name":"Jordan monthly","person_id":JORDAN,"project_id":PRJ4,"amount":2000.0,"currency":"USD","frequency":"monthly","payment_day":6,"status":"active","start_date":"2026-06-06","next_payment_date":"2026-08-06","description":"Internal Ops stipend (Northwind + ops)"})));
        self.put("payouts", PAY2, stamp(json!({"name":"Riley weekly support","person_id":RILEY,"project_id":PRJ3,"amount":400.0,"currency":"USD","frequency":"weekly","payment_day":1,"status":"active","next_payment_date":"2026-07-14","description":"Madmail Relay contractor retainer"})));
        self.put("wallets", WAL, stamp(json!({"name":"Treasury ETH","network":"ethereum","address":"0x000000000000000000000000000000000000dEaD","person_id":ME,"is_active":true,"native_balance":"1.25","native_symbol":"ETH","notes":"Demo wallet"})));
        self.put("wallet-transactions", "wtx_demo0000000000000001", stamp(json!({"wallet_id":WAL,"person_id":ME,"payout_id":PAY,"tx_hash":"0xdemoabc123","direction":"out","amount":"0.55","asset_symbol":"ETH","amount_usd":2000.0,"status":"confirmed","tx_timestamp":"2026-07-06T12:00:00Z","notes":"Payout settlement to Jordan Blake","category":"payout","ignored":false})));
        self.put("wallet-transactions", "wtx_demo0000000000000002", stamp(json!({"wallet_id":WAL,"person_id":ME,"tx_hash":"0xdemodef456","direction":"in","amount":"0.1","asset_symbol":"ETH","amount_usd":350.0,"status":"confirmed","tx_timestamp":"2026-07-02T09:00:00Z","notes":"Deposit","ignored":false})));
        self.put("exchange-rates", "xrt_demo0000000000000001", stamp(json!({"from_currency":"ETH","to_currency":"USD","rate":3500.0,"rate_date":"2026-07-13","source":"demo"})));
        self.put("exchange-rates", "xrt_demo0000000000000002", stamp(json!({"from_currency":"BTC","to_currency":"USD","rate":65000.0,"rate_date":"2026-07-13","source":"demo"})));
        self.put("exchange-rates", "xrt_demo0000000000000003", stamp(json!({"from_currency":"EUR","to_currency":"USD","rate":1.08,"rate_date":"2026-07-13","source":"demo"})));

        // Relations
        self.put("server-projects", &format!("{SRV}_{PRJ}"), stamp(json!({"server_id":SRV,"project_id":PRJ,"role":"production"})));
        self.put("server-projects", &format!("{SRV2}_{PRJ}"), stamp(json!({"server_id":SRV2,"project_id":PRJ,"role":"database"})));
        self.put("server-projects", &format!("{SRV3}_{PRJ2}"), stamp(json!({"server_id":SRV3,"project_id":PRJ2,"role":"staging"})));
        self.put("server-projects", &format!("{SRV4}_{PRJ}"), stamp(json!({"server_id":SRV4,"project_id":PRJ,"role":"cdn-origin"})));
        self.put("server-projects", &format!("{SRV5}_{PRJ}"), stamp(json!({"server_id":SRV5,"project_id":PRJ,"role":"app"})));
        self.put("project-people", &format!("{PRJ}_{JORDAN}"), stamp(json!({"project_id":PRJ,"person_id":JORDAN,"role":"contractor"})));
        self.put("project-people", &format!("{PRJ}_{ME}"), stamp(json!({"project_id":PRJ,"person_id":ME,"role":"owner"})));
        self.put("project-people", &format!("{PRJ}_{RILEY}"), stamp(json!({"project_id":PRJ,"person_id":RILEY,"role":"developer"})));
        self.put("project-people", &format!("{PRJ2}_{CASEY}"), stamp(json!({"project_id":PRJ2,"person_id":CASEY,"role":"ops"})));
        self.put("project-people", &format!("{PRJ2}_{ME}"), stamp(json!({"project_id":PRJ2,"person_id":ME,"role":"owner"})));
        self.put("project-people", &format!("{PRJ2}_{RILEY}"), stamp(json!({"project_id":PRJ2,"person_id":RILEY,"role":"developer"})));
        self.put("project-people", &format!("{PRJ3}_{ME}"), stamp(json!({"project_id":PRJ3,"person_id":ME,"role":"owner"})));
        self.put("project-people", &format!("{PRJ3}_{CASEY}"), stamp(json!({"project_id":PRJ3,"person_id":CASEY,"role":"ops"})));
        self.put("project-people", &format!("{PRJ3}_{RILEY}"), stamp(json!({"project_id":PRJ3,"person_id":RILEY,"role":"developer"})));
        self.put("project-people", &format!("{PRJ4}_{ME}"), stamp(json!({"project_id":PRJ4,"person_id":ME,"role":"owner"})));
        self.put("project-people", &format!("{PRJ4}_{JORDAN}"), stamp(json!({"project_id":PRJ4,"person_id":JORDAN,"role":"contractor","notes":"Payouts routed under Internal Ops"})));
        self.put("project-people", &format!("{PRJ5}_{ME}"), stamp(json!({"project_id":PRJ5,"person_id":ME,"role":"owner"})));
        self.put("project-people", &format!("{PRJ5}_{RILEY}"), stamp(json!({"project_id":PRJ5,"person_id":RILEY,"role":"developer"})));
        self.put("project-people", &format!("{PRJ6}_{ME}"), stamp(json!({"project_id":PRJ6,"person_id":ME,"role":"owner"})));
        self.put("project-domains", &format!("{PRJ}_{DOM}"), stamp(json!({"project_id":PRJ,"domain_id":DOM,"role":"primary"})));
        self.put("project-domains", &format!("{PRJ2}_{DOM2}"), stamp(json!({"project_id":PRJ2,"domain_id":DOM2,"role":"primary"})));
        self.put("project-domains", &format!("{PRJ}_{DOM3}"), stamp(json!({"project_id":PRJ,"domain_id":DOM3,"role":"cdn"})));
        self.put("project-domains", &format!("{PRJ5}_{DOM}"), stamp(json!({"project_id":PRJ5,"domain_id":DOM,"role":"docs-host","notes":"Docs share selfos.demo apex in demo seed"})));
        self.put("project-dns-records", &format!("{PRJ}_{DNS_A}"), stamp(json!({"project_id":PRJ,"dns_record_id":DNS_A,"role":"apex"})));
        self.put("project-dns-records", &format!("{PRJ}_{DNS_WWW}"), stamp(json!({"project_id":PRJ,"dns_record_id":DNS_WWW,"role":"www"})));
        self.put("project-dns-records", &format!("{PRJ}_{DNS_AV}"), stamp(json!({"project_id":PRJ,"dns_record_id":DNS_AV,"role":"arvan-apex"})));
        self.put("blob-references", "fre_demo0000000000000001", stamp(json!({"blob_id":BLB,"reference_type":"hetzner_invoices","reference_id":HIN,"role":"source_pdf"})));

        // Meta
        self.put("tags", TAG_PROD, stamp(json!({"name":"production","color":"#22c55e","description":"Production systems"})));
        self.put("tags", TAG_TEAM, stamp(json!({"name":"team","color":"#14b8a6","description":"People / contractors"})));
        self.put("tags", TAG_FIN, stamp(json!({"name":"finance","color":"#f59e0b","description":"Billing related"})));
        self.put("tags", TAG_CLOUD, stamp(json!({"name":"cloud","color":"#3b82f6","description":"Cloud provider accounts"})));
        self.put("tags", TAG_PRJ, stamp(json!({"name":"project","color":"#a855f7","description":"Featured / portfolio projects"})));
        self.put("tag-assignments", "tas_demo0000000000000001", stamp(json!({"tag_id":TAG_PROD,"taggable_type":"servers","taggable_id":SRV,"assigned_by":ME})));
        self.put("tag-assignments", "tas_demo0000000000000002", stamp(json!({"tag_id":TAG_TEAM,"taggable_type":"people","taggable_id":JORDAN,"assigned_by":ME})));
        self.put("tag-assignments", "tas_demo0000000000000003", stamp(json!({"tag_id":TAG_FIN,"taggable_type":"payouts","taggable_id":PAY,"assigned_by":ME})));
        self.put("tag-assignments", "tas_demo0000000000000004", stamp(json!({"tag_id":TAG_CLOUD,"taggable_type":"linode_accounts","taggable_id":LNA,"assigned_by":ME})));
        self.put("tag-assignments", "tas_demo0000000000000005", stamp(json!({"tag_id":TAG_CLOUD,"taggable_type":"arvan_accounts","taggable_id":AVA,"assigned_by":ME})));
        self.put("tag-assignments", "tas_demo0000000000000006", stamp(json!({"tag_id":TAG_PRJ,"taggable_type":"projects","taggable_id":PRJ,"assigned_by":ME})));
        self.put("tag-assignments", "tas_demo0000000000000007", stamp(json!({"tag_id":TAG_PRJ,"taggable_type":"projects","taggable_id":PRJ3,"assigned_by":ME})));
        self.put("tag-assignments", "tas_demo0000000000000008", stamp(json!({"tag_id":TAG_FIN,"taggable_type":"projects","taggable_id":PRJ4,"assigned_by":ME})));

        // Background jobs + SSH (deploy jobs → /deploy/jobs + /deploy/services)
        self.put("background-jobs", "job_demo0000000000000001", stamp(json!({
            "job_type":"deployment","status":"completed","title":"Deploy madmail (madmail-eu-1)",
            "message":"Madmail installed successfully (demo)",
            "payload":{"app":"madmail","app_domain":"madmail.demo","label":"madmail-eu-1","linode_account_id":LNA2},
            "summary":{
                "app":"madmail","server_id":SRV3,"server_label":"madmail-eu-1","ipv4":"203.0.113.30",
                "app_domain":"madmail.demo","dns_record_created":true,
                "madmail_stats":{"version":"1.4.2-demo","registered_users":128,"imap_connections":14,"sent_messages":4521,"received_messages":5102,"uptime":"12d 4h","disk_percent_used":38.5,"push_enabled":true},
                "madmail_admin":{"admin_web_enabled":"enabled","admin_web_path":"/admin","admin_api_url":"https://madmail.demo/admin/api","admin_token":"demo-madmail-admin-token"},
                "madmail_stats_synced_at":"2026-07-12T20:00:00Z"
            },
            "started_at":"2026-07-10T10:00:00Z","finished_at":"2026-07-10T10:12:00Z","has_log_archive":true
        })));
        self.put("background-jobs", "job_demo0000000000000006", stamp(json!({
            "job_type":"deployment","status":"completed","title":"Deploy bedrud (bedrud-us-1)",
            "message":"Bedrud installed successfully (demo)",
            "payload":{"app":"bedrud","app_domain":"meet.selfos.demo","label":"bedrud-us-1","linode_account_id":LNA,"bedrud_version":"v1.2.0"},
            "summary":{"app":"bedrud","server_id":SRV8,"server_label":"bedrud-us-1","ipv4":"203.0.113.50","app_domain":"meet.selfos.demo","dns_record_created":true,"bedrud_version":"v1.2.0"},
            "started_at":"2026-07-08T09:00:00Z","finished_at":"2026-07-08T09:18:00Z","has_log_archive":true
        })));
        self.put("background-jobs", "job_demo0000000000000007", stamp(json!({
            "job_type":"deployment","status":"completed","title":"Deploy relay (relay-ir-1)",
            "message":"Chatmail relay installed successfully (demo)",
            "payload":{"app":"relay","app_domain":"chat.selfos.demo","label":"relay-ir-1"},
            "summary":{"app":"relay","server_id":SRV5,"server_label":"relay-ir-1","ipv4":"185.143.233.20","app_domain":"chat.selfos.demo","dns_record_created":true,"relay_registration_open":true,"relay_registered_accounts":42,"relay_registration_synced_at":"2026-07-12T18:30:00Z"},
            "started_at":"2026-07-05T14:00:00Z","finished_at":"2026-07-05T14:28:00Z","has_log_archive":true
        })));
        self.put("background-jobs", "job_demo0000000000000008", stamp(json!({
            "job_type":"deployment","status":"running","title":"Deploy madmail (madmail-staging)",
            "message":"Provisioning Linode instance…",
            "payload":{"app":"madmail","app_domain":"staging.selfos.dev","label":"madmail-staging"},
            "summary":{"app":"madmail","server_id":SRV7,"server_label":"madmail-staging","ipv4":null,"app_domain":"staging.selfos.dev","dns_record_created":false},
            "started_at":now,"finished_at":null,"has_log_archive":false
        })));
        self.put("background-jobs", "job_demo0000000000000009", stamp(json!({
            "job_type":"deployment","status":"failed","title":"Deploy bedrud (bedrud-failed)",
            "message":"Demo failure: Cloudflare DNS API timeout (simulated)",
            "payload":{"app":"bedrud","label":"bedrud-failed"},"summary":null,
            "started_at":"2026-07-11T16:00:00Z","finished_at":"2026-07-11T16:04:00Z","has_log_archive":false
        })));
        self.put("background-jobs", "job_demo0000000000000002", stamp(json!({"job_type":"cloudflare_account_sync","status":"completed","title":"Sync Cloudflare account","message":"Imported 2 zones (demo)","payload":{"cloudflare_account_id":CFA},"summary":{"domains_updated":2,"dns_created":3},"started_at":"2026-07-11T08:00:00Z","finished_at":"2026-07-11T08:01:30Z","has_log_archive":false})));
        self.put("background-jobs", "job_demo0000000000000003", stamp(json!({"job_type":"hetzner_account_import","status":"completed","title":"Import Hetzner account","message":"1 server linked (demo)","payload":{"hetzner_account_id":HZA},"summary":{"servers_updated":1},"started_at":"2026-07-09T14:00:00Z","finished_at":"2026-07-09T14:02:00Z","has_log_archive":false})));
        self.put("background-jobs", "job_demo0000000000000004", stamp(json!({"job_type":"server_introspect","status":"running","title":"Introspect demo-edge-1","message":"Scanning systemd units…","payload":{"server_id":SRV},"summary":null,"started_at":now,"finished_at":null,"has_log_archive":false})));
        self.put("ssh-sessions", "ssh_demo0000000000000001", stamp(json!({"label":"edge1 · root","host":"203.0.113.10","port":22,"username":"root","status":"connected","error_message":null,"cols":120,"rows":40})));
        self.put("ssh-sessions", "ssh_demo0000000000000002", stamp(json!({"label":"db1 · root","host":"203.0.113.20","port":22,"username":"root","status":"connected","error_message":null,"cols":100,"rows":36})));

        // Extra finance for calendar / dashboard
        self.put("subscriptions", "sub_demo0000000000000002", stamp(json!({"name":"1Password Families","description":"Password manager","person_id":ME,"amount":19.95,"currency":"USD","billing_cycle":"yearly","status":"active","next_billing_date":"2026-11-01","auto_renew":true,"category":"software"})));
        self.put("subscriptions", "sub_demo0000000000000003", stamp(json!({"name":"Figma Professional","description":"Design seats","person_id":RILEY,"amount":15.0,"currency":"USD","billing_cycle":"monthly","status":"active","next_billing_date":"2026-08-03","cancel_reminder_date":"2026-07-20","auto_renew":true,"category":"software"})));
        self.put("payouts", "pay_demo0000000000000003", stamp(json!({"name":"Casey ops monthly","person_id":CASEY,"project_id":PRJ2,"amount":1200.0,"currency":"USD","frequency":"monthly","payment_day":15,"status":"active","start_date":"2026-05-15","next_payment_date":"2026-08-15","description":"Edge CDN ops retainer"})));
        self.put("domain-invoices", "din_demo0000000000000002", stamp(json!({"domain_id":DOM2,"person_id":ME,"amount":9.99,"currency":"USD","due_date":"2026-07-15","status":"paid","description":"northwind.app renewal","invoice_number":"DOM-2026-07-NW"})));
        self.put("domain-invoices", "din_demo0000000000000003", stamp(json!({"domain_id":DOM4,"person_id":ME,"amount":10.44,"currency":"USD","due_date":"2026-09-01","status":"pending","description":"madmail.demo renewal","invoice_number":"DOM-2026-09-MM"})));
        self.put("websites", "web_demo0000000000000003", stamp(json!({"name":"Linode Cloud Manager","site_type":"panel","url":"https://cloud.linode.com","is_cloudflare":false})));
        self.put("websites", "web_demo0000000000000004", stamp(json!({"name":"ArvanCloud Panel","site_type":"panel","url":"https://panel.arvancloud.ir","is_cloudflare":false})));
        self.put("websites", "web_demo0000000000000005", stamp(json!({"name":"Figma","site_type":"saas","url":"https://www.figma.com","is_cloudflare":false})));
        self.put("project-domains", &format!("{PRJ3}_{DOM4}"), stamp(json!({"project_id":PRJ3,"domain_id":DOM4,"role":"primary"})));
        self.put("server-projects", &format!("{SRV6}_{PRJ4}"), stamp(json!({"server_id":SRV6,"project_id":PRJ4,"role":"backup"})));
        self.put("server-projects", &format!("{SRV3}_{PRJ3}"), stamp(json!({"server_id":SRV3,"project_id":PRJ3,"role":"relay"})));

        // Seed v7 extras (parity with frontend/src/demo/seed.ts highlights)
        const AVERY: &str = "per_demo0000000000000005";
        const SAM: &str = "per_demo0000000000000006";
        const PRJ7: &str = "prj_demo0000000000000007";
        const CFA2: &str = "cfa_demo0000000000000002";
        const HZA2: &str = "hza_demo0000000000000002";
        const OVA2: &str = "ova_demo0000000000000002";
        const AZA2: &str = "aza_demo0000000000000002";
        const PBA2: &str = "pba_demo0000000000000002";
        const SRV7: &str = "srv_demo0000000000000007";
        const SRV8: &str = "srv_demo0000000000000008";
        const DOM5: &str = "dom_demo0000000000000005";
        self.put("people", AVERY, stamp(json!({"full_name":"Avery Quinn","email":"avery.quinn@selfos.demo","phone":"+1-555-0104","role":"designer","emoji":"🎨","notes":"Docs Portal + design systems"})));
        self.put("people", SAM, stamp(json!({"full_name":"Sam Okonkwo","email":"sam.okonkwo@selfos.demo","phone":"+1-555-0105","role":"sre","emoji":"🔧","notes":"On-call / SRE for edge fleet"})));
        self.put("projects", PRJ7, stamp(json!({"name":"Mobile Companion","description":"Companion app + API for field ops","status":"active","color":"#ec4899","start_date":"2026-05-01","notes":"Early stage — Linode staging only"})));
        self.put("cloudflare-accounts", CFA2, stamp(json!({"account_email":"cf.staging@selfos.demo","account_name":"SelfOS CF Staging","api_token":"demo-cf-staging-token","project_id":PRJ2,"is_active":true,"notes":"Staging / preview zones"})));
        self.put("hetzner-accounts", HZA2, stamp(json!({"account_email":"hetzner.dev@selfos.demo","api_token":"demo-hetzner-dev-token","account_name":"SelfOS Hetzner Dev","project_id":PRJ5,"is_active":true,"notes":"Dev / scratch Hetzner project"})));
        self.put("ovh-accounts", OVA2, stamp(json!({"account_email":"ovh.ca@selfos.demo","application_key":"demo-ak-ca","application_secret":"demo-as-ca","consumer_key":"demo-ck-ca","endpoint":"ovh-ca","account_name":"SelfOS OVH Canada","is_active":true})));
        self.put("azure-accounts", AZA2, stamp(json!({"account_email":"azure.dev@selfos.demo","tenant_id":"demo-tenant-dev","client_id":"demo-client-dev","client_secret":"demo-secret-dev","subscription_id":"demo-sub-dev-id","subscription_name":"SelfOS Azure Dev","account_name":"SelfOS Azure Dev","is_active":true})));
        self.put("porkbun-accounts", PBA2, stamp(json!({"account_email":"porkbun.personal@selfos.demo","api_key":"demo-pb-personal-key","secret_api_key":"demo-pb-personal-secret","account_name":"SelfOS Porkbun Personal","is_active":true})));
        self.put("servers", SRV7, stamp(json!({"name":"demo-hetzner-dev","hostname":"dev1.selfos.demo","status":"active","ipv4":"203.0.113.40","region":"nbg1","country_code":"DE","server_type":"cx22","cpu_cores":2,"ram_gb":4,"storage_gb":40,"os_name":"Ubuntu","os_version":"24.04","ssh_user":"root","ssh_port":22,"monthly_cost":8.5,"currency":"EUR","billing_period":"monthly","hetzner_account_id":HZA2,"renewal_date":"2026-08-20"})));
        self.put("servers", SRV8, stamp(json!({"name":"bedrud-us-1","hostname":"bedrud-us-1.selfos.demo","status":"active","ipv4":"203.0.113.50","region":"us-central","country_code":"US","server_type":"g6-standard-2","cpu_cores":2,"ram_gb":4,"storage_gb":80,"os_name":"Debian","os_version":"12","ssh_user":"root","ssh_port":22,"monthly_cost":24.0,"currency":"USD","billing_period":"monthly","linode_account_id":LNA,"linode_instance_id":"51234003","renewal_date":"2026-08-05","notes":"Managed services server — Bedrud video (demo deploy)"})));
        self.put("domains", DOM5, stamp(json!({"name":"staging.selfos.dev","status":"active","owner_person_id":ME,"cloudflare_account_id":CFA2,"cloudflare_zone_id":"zone_staging_selfos_001","registrar":"Cloudflare","expiry_date":"2027-03-01","renewal_price":10.44,"renewal_currency":"USD","auto_renew":true,"dns_provider":"Cloudflare","notes":"Staging zone on CF staging account"})));
        self.put("domains", "dom_demo0000000000000006", stamp(json!({"name":"meet.selfos.demo","status":"active","owner_person_id":ME,"cloudflare_account_id":CFA,"cloudflare_zone_id":"zone_meet_selfos_001","registrar":"Cloudflare","expiry_date":"2027-04-01","auto_renew":true,"dns_provider":"Cloudflare","notes":"Bedrud video domain"})));
        self.put("domains", "dom_demo0000000000000007", stamp(json!({"name":"chat.selfos.demo","status":"active","owner_person_id":ME,"cloudflare_account_id":CFA,"cloudflare_zone_id":"zone_chat_selfos_001","registrar":"Cloudflare","expiry_date":"2027-04-01","auto_renew":true,"dns_provider":"Cloudflare","notes":"Chatmail Relay domain"})));
        self.put("dns-records", "dns_demo0000000000000008", stamp(json!({"domain_id":DOM,"server_id":SRV,"record_type":"A","host":"api","full_hostname":"api.selfos.demo","value":"203.0.113.10","ttl":120,"proxied":true})));
        self.put("dns-records", "dns_demo0000000000000009", stamp(json!({"domain_id":DOM5,"server_id":SRV7,"record_type":"A","host":"@","full_hostname":"staging.selfos.dev","value":"203.0.113.40","ttl":60,"proxied":true})));
        self.put("dns-records", "dns_demo0000000000000010", stamp(json!({"domain_id":"dom_demo0000000000000006","server_id":SRV8,"record_type":"A","host":"@","full_hostname":"meet.selfos.demo","value":"203.0.113.50","ttl":120,"proxied":true})));
        self.put("dns-records", "dns_demo0000000000000011", stamp(json!({"domain_id":"dom_demo0000000000000007","server_id":SRV5,"record_type":"A","host":"@","full_hostname":"chat.selfos.demo","value":"185.143.233.20","ttl":120,"proxied":false})));
        self.put("payouts", "pay_demo0000000000000004", stamp(json!({"name":"Avery design retainer","person_id":AVERY,"project_id":PRJ5,"amount":800.0,"currency":"USD","frequency":"monthly","payment_day":20,"status":"active","start_date":"2026-04-20","next_payment_date":"2026-08-20"})));
        self.put("subscriptions", "sub_demo0000000000000004", stamp(json!({"name":"Vercel Pro","description":"Frontend hosting","person_id":ME,"amount":20.0,"currency":"USD","billing_cycle":"monthly","status":"active","next_billing_date":"2026-08-09","auto_renew":true,"category":"hosting"})));
        self.put("wallets", "wal_demo0000000000000003", stamp(json!({"name":"Jordan BTC","network":"bitcoin","address":"bc1qdemo00000000000000000000000000000000","person_id":JORDAN,"is_active":true,"native_balance":"0.015","native_symbol":"BTC"})));
        self.put("background-jobs", "job_demo0000000000000005", stamp(json!({"job_type":"linode_account_sync","status":"failed","title":"Sync Linode staging","message":"Demo failure: rate limited by provider (simulated)","payload":{"linode_account_id":LNA2},"summary":{"error":"rate_limited"},"started_at":"2026-07-12T11:00:00Z","finished_at":"2026-07-12T11:00:05Z","has_log_archive":false})));
        self.put("ssh-sessions", "ssh_demo0000000000000003", stamp(json!({"label":"bedrud-us-1 · root","host":"203.0.113.50","port":22,"username":"root","status":"connected","error_message":null,"cols":120,"rows":40})));
        self.put("project-people", &format!("{PRJ7}_{ME}"), stamp(json!({"project_id":PRJ7,"person_id":ME,"role":"owner"})));
        self.put("project-people", &format!("{PRJ7}_{RILEY}"), stamp(json!({"project_id":PRJ7,"person_id":RILEY,"role":"developer"})));
        self.put("project-people", &format!("{PRJ5}_{AVERY}"), stamp(json!({"project_id":PRJ5,"person_id":AVERY,"role":"designer"})));
        self.put("project-people", &format!("{PRJ}_{SAM}"), stamp(json!({"project_id":PRJ,"person_id":SAM,"role":"sre"})));
        self.put("server-projects", &format!("{SRV7}_{PRJ5}"), stamp(json!({"server_id":SRV7,"project_id":PRJ5,"role":"dev"})));
        self.put("server-projects", &format!("{SRV8}_{PRJ}"), stamp(json!({"server_id":SRV8,"project_id":PRJ,"role":"worker"})));
        self.put("project-domains", &format!("{PRJ7}_{DOM5}"), stamp(json!({"project_id":PRJ7,"domain_id":DOM5,"role":"staging"})));
        self.put("tags", "tag_demo0000000000000006", stamp(json!({"name":"staging","color":"#f472b6","description":"Non-production environments"})));
        self.put("hetzner-invoices", "hin_demo0000000000000002", stamp(json!({"hetzner_account_id":HZA2,"invoice_number":"HTZ-DEMO-002","invoice_date":"2026-07-01","customer_id":"CUST-DEMO-DEV","currency":"EUR","subtotal_excl_vat":7.14,"tax_rate":19.0,"tax_amount":1.36,"total_incl_vat":8.5,"status":"imported"})));
        self.put("hetzner-invoice-items", "hii_demo0000000000000002", stamp(json!({"hetzner_invoice_id":HIN,"position":2,"product_code":"TRAFFIC","description":"Traffic overage","unit":"TB","quantity":0.2,"unit_price_excl_vat":1.0,"total_excl_vat":0.2,"server_id":SRV})));
        self.put("hetzner-invoice-items", "hii_demo0000000000000003", stamp(json!({"hetzner_invoice_id":"hin_demo0000000000000002","position":1,"product_code":"CX22","description":"CX22 dev server","unit":"month","quantity":1,"unit_price_excl_vat":7.14,"total_excl_vat":7.14,"server_id":SRV7})));
    }

}

fn with_store<F, R>(f: F) -> R
where
    F: FnOnce(&mut Store) -> R,
{
    let mut guard = STORE.lock().expect("store lock");
    if guard.is_none() {
        *guard = Some(Store::new());
    }
    f(guard.as_mut().expect("store"))
}

fn ok(data: Value) -> String {
    json!({ "ok": true, "data": data }).to_string()
}

fn err(status: u16, message: &str) -> String {
    json!({ "ok": false, "status": status, "message": message }).to_string()
}

fn prefix_for(section: &str) -> &'static str {
    match section {
        "people" => "per",
        "projects" => "prj",
        "payouts" => "pay",
        "subscriptions" => "sub",
        "wallets" => "wal",
        "wallet-transactions" => "wtx",
        "servers" => "srv",
        "domains" => "dom",
        "tags" => "tag",
        "providers" => "prv",
        _ => "rec",
    }
}

fn new_id(section: &str) -> String {
    let n = (js_sys::Date::now() as u64).wrapping_mul(1000);
    format!("{}_{n:x}", prefix_for(section))
}

fn now_iso() -> String {
    // JS Date toISOString via js_sys
    let d = js_sys::Date::new_0();
    d.to_iso_string().into()
}

fn parse_path(path: &str) -> (String, String) {
    let (path_only, query) = match path.split_once('?') {
        Some((p, q)) => (p.to_string(), q.to_string()),
        None => (path.to_string(), String::new()),
    };
    (path_only, query)
}

fn filter_list(mut rows: Vec<Value>, query: &str) -> Vec<Value> {
    if query.is_empty() {
        return rows;
    }
    let params: Vec<(&str, &str)> = query
        .split('&')
        .filter_map(|pair| pair.split_once('='))
        .collect();
    rows.retain(|row| {
        let Some(obj) = row.as_object() else {
            return true;
        };
        for (k, v) in &params {
            if *k == "q" || *k == "limit" || *k == "offset" {
                continue;
            }
            let cell = obj.get(*k).map(|x| match x {
                Value::String(s) => s.clone(),
                other => other.to_string(),
            });
            if cell.as_deref() != Some(*v) {
                return false;
            }
        }
        true
    });
    rows
}

fn section_from_api_slug(slug: &str) -> Option<String> {
    // path segment equals section id for all SelfOS sections
    Some(slug.to_string())
}

fn handle(method: &str, path: &str, body: Option<&str>) -> String {
    let method = method.to_uppercase();
    let (pathname, query) = parse_path(path);

    if method == "GET" && (pathname == "/health" || pathname == "/api/health") {
        return ok(json!({ "status": "ok", "demo": true, "mode": "wasm" }));
    }

    if method == "GET" && pathname == "/api-docs/openapi.json" {
        // Frontend falls back to TS openapi fixture if needed; return minimal.
        return ok(json!({
            "openapi": "3.1.0",
            "info": { "title": "SelfOS WASM Demo", "version": "0.1.0-wasm" },
            "paths": {},
            "components": { "schemas": {} }
        }));
    }

    if method == "POST" && pathname == "/api/v1/demo/reset" {
        with_store(|s| {
            *s = Store::new();
        });
        return ok(json!({ "ok": true, "message": "WASM demo store reseeded" }));
    }

    if method == "GET" && pathname == "/api/v1/me" {
        return with_store(|s| {
            let people = s.list("people");
            let me = people
                .into_iter()
                .find(|p| {
                    p.get("notes")
                        .and_then(|n| n.as_str())
                        .is_some_and(|n| n.contains("selfos:me"))
                        || p.get("full_name").and_then(|n| n.as_str()) == Some("Me")
                });
            match me {
                Some(v) => ok(v),
                None => err(404, "Me person not found"),
            }
        });
    }

    if method == "GET" && pathname == "/api/v1/search" {
        let q = query
            .split('&')
            .find_map(|p| p.strip_prefix("q="))
            .unwrap_or("")
            .to_lowercase();
        if q.is_empty() {
            return ok(json!([]));
        }
        return with_store(|s| {
            let mut hits = Vec::new();
            for (section_id, map) in &s.sections {
                for (id, data) in map {
                    let blob = data.to_string().to_lowercase();
                    if !blob.contains(&q) {
                        continue;
                    }
                    let title = data
                        .get("name")
                        .or_else(|| data.get("full_name"))
                        .or_else(|| data.get("hostname"))
                        .cloned()
                        .unwrap_or_else(|| json!(id));
                    hits.push(json!({
                        "section_id": section_id,
                        "id": id,
                        "title": title,
                    }));
                    if hits.len() >= 40 {
                        break;
                    }
                }
            }
            ok(Value::Array(hits))
        });
    }

    if method == "POST" && pathname.contains("/wallets/") && pathname.ends_with("/sync") {
        return ok(json!({
            "ok": true,
            "message": "WASM demo: wallet sync is a no-op",
            "imported": 0,
            "updated": 0,
            "skipped": 0
        }));
    }

    // ── Background jobs ─────────────────────────────────────────────
    if pathname.starts_with("/api/v1/background-jobs") {
        return with_store(|s| {
            if pathname == "/api/v1/background-jobs" && method == "GET" {
                let mut jobs = s.list("background-jobs");
                jobs.sort_by(|a, b| {
                    let ta = a.get("created_at").and_then(|v| v.as_str()).unwrap_or("");
                    let tb = b.get("created_at").and_then(|v| v.as_str()).unwrap_or("");
                    tb.cmp(ta)
                });
                let active = jobs
                    .iter()
                    .filter(|j| {
                        matches!(
                            j.get("status").and_then(|v| v.as_str()),
                            Some("pending") | Some("running")
                        )
                    })
                    .count();
                return ok(json!({ "jobs": jobs, "active_count": active }));
            }
            if let Some(rest) = pathname.strip_prefix("/api/v1/background-jobs/") {
                let id = rest.split('/').next().unwrap_or("");
                if method == "GET" && !id.is_empty() && !rest.contains('/') {
                    return match s.get("background-jobs", id) {
                        Some(j) => ok(j),
                        None => err(404, "Job not found"),
                    };
                }
            }
            err(501, "WASM demo: background job op not available")
        });
    }

    // ── Deployments bedrud releases + start ─────────────────────────
    if pathname == "/api/v1/deployments/bedrud-releases" && method == "GET" {
        return ok(json!({
            "releases": [{
                "tag": "nightly-20260711",
                "name": "Nightly 2026-07-11",
                "prerelease": true,
                "published_at": "2026-07-11T06:00:00Z",
                "has_amd64": true,
                "has_arm64": true,
                "download_count": 42
            }]
        }));
    }
    if pathname == "/api/v1/deployments" && method == "POST" {
        let job_id = new_id("job");
        let t = now_iso();
        with_store(|s| {
            s.put(
                "background-jobs",
                &job_id,
                json!({
                    "id": job_id,
                    "job_type": "deployment",
                    "status": "completed",
                    "title": "Deploy (WASM demo)",
                    "message": "Demo deployment finished",
                    "payload": {},
                    "summary": {
                        "app": "madmail",
                        "server_id": "srv_demo0000000000000003",
                        "server_label": "demo-app-stg",
                        "ipv4": "203.0.113.30",
                        "app_domain": "madmail.demo",
                        "dns_record_created": true
                    },
                    "started_at": t,
                    "finished_at": t,
                    "created_at": t,
                    "updated_at": t,
                    "has_log_archive": false
                }),
            );
        });
        return ok(json!({ "job_id": job_id, "status": "completed" }));
    }
    if let Some(rest) = pathname.strip_prefix("/api/v1/deployment-jobs/") {
        let job_id = rest.split('/').next().unwrap_or("");
        if method == "GET" && !rest.contains('/') {
            return with_store(|s| match s.get("background-jobs", job_id) {
                Some(j) => ok(json!({
                    "id": j.get("id"),
                    "status": j.get("status"),
                    "message": j.get("message"),
                    "summary": j.get("summary"),
                    "started_at": j.get("started_at"),
                    "finished_at": j.get("finished_at")
                })),
                None => err(404, "Deployment job not found"),
            });
        }
    }

    // ── Linode / Arvan managers ─────────────────────────────────────
    if pathname == "/api/v1/linode-manager/accounts" && method == "GET" {
        return with_store(|s| {
            let accounts = s.list("linode-accounts");
            let servers = s.list("servers");
            let out: Vec<Value> = accounts
                .into_iter()
                .map(|a| {
                    let id = a.get("id").and_then(|v| v.as_str()).unwrap_or("");
                    let count = servers
                        .iter()
                        .filter(|srv| {
                            srv.get("linode_account_id").and_then(|v| v.as_str()) == Some(id)
                        })
                        .count();
                    json!({
                        "id": a.get("id"),
                        "account_email": a.get("account_email"),
                        "account_username": a.get("account_username"),
                        "is_active": a.get("is_active").unwrap_or(&json!(true)),
                        "linked_server_count": count
                    })
                })
                .collect();
            ok(Value::Array(out))
        });
    }
    if let Some(rest) = pathname.strip_prefix("/api/v1/linode-manager/accounts/") {
        // /{accountId}/instances/{instanceId}/stats|transfer
        let parts: Vec<&str> = rest.split('/').filter(|p| !p.is_empty()).collect();
        if parts.len() == 4 && parts[1] == "instances" && method == "GET" {
            let kind = parts[3];
            if kind == "transfer" {
                return ok(json!({
                    "used_bytes": 12_000_000_000u64,
                    "quota_bytes": 1_000_000_000_000u64,
                    "used_gb": 12.0,
                    "quota_gb": 1000.0,
                    "used_percent": 1.2
                }));
            }
            if kind == "stats" {
                let now = js_sys::Date::now() as i64;
                let points: Vec<Value> = (0..24)
                    .map(|i| {
                        json!({
                            "timestamp": now - (23 - i) * 3_600_000,
                            "cpu": 8 + (i % 5) * 3,
                            "net_in": 1000 + i * 50,
                            "net_out": 800 + i * 40,
                            "disk_io": 20 + (i % 3)
                        })
                    })
                    .collect();
                return ok(json!({ "title": "Demo stats", "points": points }));
            }
        }
        if let Some(account_id) = rest.strip_suffix("/instances") {
            if method == "GET" {
                return with_store(|s| {
                    let servers = s.list("servers");
                    let out: Vec<Value> = servers
                        .into_iter()
                        .filter(|srv| {
                            srv.get("linode_account_id").and_then(|v| v.as_str())
                                == Some(account_id)
                        })
                        .map(|srv| {
                            json!({
                                "id": srv.get("linode_instance_id").or_else(|| srv.get("id")),
                                "label": srv.get("name"),
                                "status": srv.get("status").unwrap_or(&json!("running")),
                                "region": srv.get("region").unwrap_or(&json!("us-east")),
                                "instance_type": srv.get("server_type").unwrap_or(&json!("g6-nanode-1")),
                                "ipv4": srv.get("ipv4"),
                                "ipv6": srv.get("ipv6"),
                                "os_name": srv.get("os_name"),
                                "os_version": srv.get("os_version"),
                                "cpu_cores": srv.get("cpu_cores"),
                                "ram_gb": srv.get("ram_gb"),
                                "storage_gb": srv.get("storage_gb"),
                                "bandwidth_gb": 1000,
                                "created": srv.get("created_at"),
                                "tags": ["demo"],
                                "server_id": srv.get("id"),
                                "server_name": srv.get("name")
                            })
                        })
                        .collect();
                    ok(Value::Array(out))
                });
            }
        }
    }
    if pathname == "/api/v1/arvan-manager/accounts" && method == "GET" {
        return with_store(|s| {
            let accounts = s.list("arvan-accounts");
            let servers = s.list("servers");
            let out: Vec<Value> = accounts
                .into_iter()
                .map(|a| {
                    let id = a.get("id").and_then(|v| v.as_str()).unwrap_or("");
                    let count = servers
                        .iter()
                        .filter(|srv| {
                            srv.get("arvan_account_id").and_then(|v| v.as_str()) == Some(id)
                        })
                        .count();
                    json!({
                        "id": a.get("id"),
                        "account_email": a.get("account_email"),
                        "account_name": a.get("account_name"),
                        "is_active": a.get("is_active").unwrap_or(&json!(true)),
                        "linked_server_count": count
                    })
                })
                .collect();
            ok(Value::Array(out))
        });
    }
    if let Some(rest) = pathname.strip_prefix("/api/v1/arvan-manager/accounts/") {
        if let Some(account_id) = rest.strip_suffix("/servers") {
            if method == "GET" {
                return with_store(|s| {
                    let servers = s.list("servers");
                    let out: Vec<Value> = servers
                        .into_iter()
                        .filter(|srv| {
                            srv.get("arvan_account_id").and_then(|v| v.as_str())
                                == Some(account_id)
                        })
                        .map(|srv| {
                            json!({
                                "id": srv.get("arvan_server_id").or_else(|| srv.get("id")),
                                "label": srv.get("name"),
                                "status": srv.get("status").unwrap_or(&json!("power_on")),
                                "region": srv.get("region"),
                                "server_type": srv.get("server_type"),
                                "ipv4": srv.get("ipv4"),
                                "os_name": srv.get("os_name"),
                                "os_version": srv.get("os_version"),
                                "cpu_cores": srv.get("cpu_cores"),
                                "ram_gb": srv.get("ram_gb"),
                                "server_id": srv.get("id"),
                                "server_name": srv.get("name")
                            })
                        })
                        .collect();
                    ok(Value::Array(out))
                });
            }
        }
    }

    // ── DNS managers ────────────────────────────────────────────────
    for provider in ["cloudflare", "porkbun", "arvan"] {
        let list_path = format!("/api/v1/{provider}-dns/domains");
        if pathname == list_path && method == "GET" {
            return with_store(|s| {
                let domains = s.list("domains");
                let field = match provider {
                    "cloudflare" => "cloudflare_account_id",
                    "porkbun" => "porkbun_account_id",
                    _ => "arvan_account_id",
                };
                let out: Vec<Value> = domains
                    .into_iter()
                    .filter(|d| d.get(field).and_then(|v| v.as_str()).is_some())
                    .map(|d| {
                        let mut obj = serde_json::Map::new();
                        obj.insert("id".into(), d.get("id").cloned().unwrap_or(json!("")));
                        obj.insert("name".into(), d.get("name").cloned().unwrap_or(json!("")));
                        obj.insert(
                            "status".into(),
                            d.get("status").cloned().unwrap_or(json!("active")),
                        );
                        if provider == "cloudflare" {
                            obj.insert(
                                "cloudflare_zone_id".into(),
                                d.get("cloudflare_zone_id")
                                    .cloned()
                                    .unwrap_or(json!("zone_demo")),
                            );
                            obj.insert(
                                "cloudflare_account_id".into(),
                                d.get("cloudflare_account_id").cloned().unwrap_or(json!("")),
                            );
                        } else if provider == "porkbun" {
                            obj.insert(
                                "porkbun_account_id".into(),
                                d.get("porkbun_account_id").cloned().unwrap_or(json!("")),
                            );
                        } else {
                            obj.insert(
                                "arvan_account_id".into(),
                                d.get("arvan_account_id").cloned().unwrap_or(json!("")),
                            );
                        }
                        Value::Object(obj)
                    })
                    .collect();
                ok(Value::Array(out))
            });
        }
        let prefix = format!("/api/v1/{provider}-dns/domains/");
        if let Some(rest) = pathname.strip_prefix(&prefix) {
            if let Some(domain_id) = rest.strip_suffix("/records") {
                if method == "GET" {
                    return with_store(|s| {
                        let rows = s.list("dns-records");
                        let out: Vec<Value> = rows
                            .into_iter()
                            .filter(|r| {
                                r.get("domain_id").and_then(|v| v.as_str()) == Some(domain_id)
                            })
                            .map(|r| {
                                json!({
                                    "id": r.get("id"),
                                    "record_type": r.get("record_type"),
                                    "name": r.get("full_hostname").or_else(|| r.get("host")),
                                    "host": r.get("host"),
                                    "content": r.get("value"),
                                    "ttl": r.get("ttl").unwrap_or(&json!(300)),
                                    "proxied": r.get("proxied").unwrap_or(&json!(false)),
                                    "priority": r.get("priority"),
                                    "server_id": r.get("server_id")
                                })
                            })
                            .collect();
                        ok(Value::Array(out))
                    });
                }
            }
        }
    }

    // ── SSH sessions ────────────────────────────────────────────────
    if pathname == "/api/v1/ssh-sessions" {
        if method == "GET" {
            return with_store(|s| ok(Value::Array(s.list("ssh-sessions"))));
        }
        if method == "POST" {
            let body_val: Value = body
                .and_then(|b| serde_json::from_str(b).ok())
                .unwrap_or_else(|| json!({}));
            let id = new_id("ssh");
            let t = now_iso();
            let host = body_val
                .get("host")
                .and_then(|v| v.as_str())
                .unwrap_or("203.0.113.10");
            let username = body_val
                .get("username")
                .and_then(|v| v.as_str())
                .unwrap_or("root");
            let label = body_val
                .get("label")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string())
                .unwrap_or_else(|| format!("{username}@{host}"));
            let port = body_val
                .get("port")
                .and_then(|v| v.as_u64())
                .unwrap_or(22);
            let row = json!({
                "id": id,
                "label": label,
                "host": host,
                "port": port,
                "username": username,
                "status": "connected",
                "error_message": null,
                "cols": 120,
                "rows": 40,
                "created_at": t,
                "updated_at": t
            });
            with_store(|s| s.put("ssh-sessions", &id, row.clone()));
            return ok(row);
        }
    }
    if let Some(rest) = pathname.strip_prefix("/api/v1/ssh-sessions/") {
        let id = rest.split('/').next().unwrap_or("");
        if !id.is_empty() {
            if method == "GET" {
                return with_store(|s| match s.get("ssh-sessions", id) {
                    Some(v) => ok(v),
                    None => err(404, "SSH session not found"),
                });
            }
            if method == "PUT" || method == "PATCH" {
                let body_val: Value = body
                    .and_then(|b| serde_json::from_str(b).ok())
                    .unwrap_or_else(|| json!({}));
                return with_store(|s| {
                    let Some(mut existing) = s.get("ssh-sessions", id) else {
                        return err(404, "SSH session not found");
                    };
                    if let (Some(obj), Some(patch)) =
                        (existing.as_object_mut(), body_val.as_object())
                    {
                        for (k, v) in patch {
                            obj.insert(k.clone(), v.clone());
                        }
                        obj.insert("updated_at".into(), json!(now_iso()));
                    }
                    s.put("ssh-sessions", id, existing.clone());
                    ok(existing)
                });
            }
            if method == "DELETE" {
                return with_store(|s| {
                    if s.delete("ssh-sessions", id) {
                        ok(json!({ "deleted": true, "id": id }))
                    } else {
                        err(404, "SSH session not found")
                    }
                });
            }
        }
    }

    // ── Provider wizards (demo stubs — no live Cloudflare/etc. API) ──
    if pathname.contains("/wizard/") || pathname.contains("-wizard-jobs/") {
        return handle_wizard_demo(&method, &pathname, body);
    }

    // Account sync stubs
    if method == "POST"
        && pathname.starts_with("/api/v1/")
        && pathname.ends_with("/sync")
        && pathname.contains("-accounts/")
    {
        let job_id = new_id("job");
        with_store(|s| {
            s.put(
                "wizard-jobs",
                &job_id,
                json!({
                    "id": job_id,
                    "status": "completed",
                    "message": "WASM demo: account sync is a no-op",
                    "summary": {
                        "cloudflare_account_id": "",
                        "domains_created": 0,
                        "domains_updated": 0,
                        "domains_skipped": 0,
                        "dns_created": 0,
                        "dns_skipped": 0,
                        "zones_with_dns_errors": 0,
                        "invoices_created": 0
                    },
                    "started_at": now_iso(),
                    "finished_at": now_iso()
                }),
            );
        });
        return ok(json!({ "job_id": job_id, "status": "pending" }));
    }

    // /api/v1/{section}[/{id}]
    if let Some(rest) = pathname.strip_prefix("/api/v1/") {
        let parts: Vec<&str> = rest.split('/').filter(|p| !p.is_empty()).collect();
        if !parts.is_empty() {
            let section_slug = parts[0];
            let section_id = match section_from_api_slug(section_slug) {
                Some(s) => s,
                None => return err(404, "unknown section"),
            };

            if parts.len() == 1 {
                if method == "GET" {
                    return with_store(|s| {
                        let rows = filter_list(s.list(&section_id), &query);
                        ok(Value::Array(rows))
                    });
                }
                if method == "POST" {
                    let mut data: Value = body
                        .and_then(|b| serde_json::from_str(b).ok())
                        .unwrap_or_else(|| json!({}));
                    let id = data
                        .get("id")
                        .and_then(|v| v.as_str())
                        .map(|s| s.to_string())
                        .filter(|s| !s.is_empty())
                        .unwrap_or_else(|| new_id(&section_id));
                    let t = now_iso();
                    if let Some(obj) = data.as_object_mut() {
                        obj.insert("id".into(), json!(id));
                        obj.entry("created_at".to_string())
                            .or_insert_with(|| json!(t));
                        obj.insert("updated_at".into(), json!(t));
                        if section_id == "payouts" {
                            obj.entry("currency".to_string())
                                .or_insert_with(|| json!("USD"));
                            obj.entry("frequency".to_string())
                                .or_insert_with(|| json!("monthly"));
                            obj.entry("status".to_string())
                                .or_insert_with(|| json!("active"));
                        }
                    }
                    return with_store(|s| {
                        s.put(&section_id, &id, data.clone());
                        ok(data)
                    });
                }
            }

            if parts.len() == 2 {
                let record_id = parts[1];
                if method == "GET" {
                    return with_store(|s| match s.get(&section_id, record_id) {
                        Some(v) => ok(v),
                        None => err(404, "not found"),
                    });
                }
                if method == "PUT" || method == "PATCH" {
                    return with_store(|s| {
                        let existing = match s.get(&section_id, record_id) {
                            Some(v) => v,
                            None => return err(404, "not found"),
                        };
                        let body_val: Value = body
                            .and_then(|b| serde_json::from_str(b).ok())
                            .unwrap_or_else(|| json!({}));
                        let t = now_iso();
                        let data = if method == "PUT" {
                            let mut o = Map::new();
                            if let Some(map) = body_val.as_object() {
                                o.extend(map.clone());
                            }
                            o.insert("id".into(), json!(record_id));
                            if let Some(c) = existing.get("created_at") {
                                o.insert("created_at".into(), c.clone());
                            }
                            o.insert("updated_at".into(), json!(t));
                            Value::Object(o)
                        } else {
                            let mut o = existing.as_object().cloned().unwrap_or_default();
                            if let Some(map) = body_val.as_object() {
                                for (k, v) in map {
                                    o.insert(k.clone(), v.clone());
                                }
                            }
                            o.insert("id".into(), json!(record_id));
                            o.insert("updated_at".into(), json!(t));
                            Value::Object(o)
                        };
                        s.put(&section_id, record_id, data.clone());
                        ok(data)
                    });
                }
                if method == "DELETE" {
                    return with_store(|s| {
                        if s.delete(&section_id, record_id) {
                            ok(json!({ "deleted": true, "id": record_id }))
                        } else {
                            err(404, "not found")
                        }
                    });
                }
            }
        }
    }

    // Soft-empty for GET collections / unknown custom GET
    if method == "GET" {
        // Charts treat [] as a truthy "transfer/stats" object — always return real shapes.
        if pathname.contains("/instances/") && pathname.ends_with("/transfer") {
            return ok(json!({
                "used_bytes": 12_000_000_000u64,
                "quota_bytes": 1_000_000_000_000u64,
                "used_gb": 12.0,
                "quota_gb": 1000.0,
                "used_percent": 1.2
            }));
        }
        if pathname.contains("/instances/") && pathname.ends_with("/stats") {
            let now = js_sys::Date::now() as i64;
            let points: Vec<Value> = (0..24)
                .map(|i| {
                    json!({
                        "timestamp": now - (23 - i) * 3_600_000,
                        "cpu": 10,
                        "net_in": 1000,
                        "net_out": 800,
                        "disk_io": 20
                    })
                })
                .collect();
            return ok(json!({ "title": "Demo stats", "points": points }));
        }
        if pathname.starts_with("/api/v1/") {
            let parts: Vec<&str> = pathname.split('/').filter(|p| !p.is_empty()).collect();
            if parts.len() == 3 {
                return ok(json!([]));
            }
        }
        return ok(json!([]));
    }

    err(
        501,
        &format!("WASM demo: no handler for {method} {pathname}"),
    )
}

/// Demo stubs for Cloudflare / other provider wizards.
/// Live wizards call external APIs; WASM demo returns sample preview/import shapes.
fn handle_wizard_demo(method: &str, pathname: &str, body: Option<&str>) -> String {
    let body_val: Value = body
        .and_then(|b| serde_json::from_str(b).ok())
        .unwrap_or_else(|| json!({}));

    // GET /api/v1/*-wizard-jobs/{id}
    if method == "GET" && pathname.contains("-wizard-jobs/") {
        if let Some(job_id) = pathname.rsplit('/').next() {
            return with_store(|s| {
                if let Some(job) = s.get("wizard-jobs", job_id) {
                    return ok(job);
                }
                // Always succeed with a completed demo job so the UI finishes.
                ok(json!({
                    "id": job_id,
                    "status": "completed",
                    "message": "WASM demo import finished",
                    "summary": {
                        "cloudflare_account_id": "cfa_demo_wasm",
                        "domains_created": 1,
                        "domains_updated": 0,
                        "domains_skipped": 0,
                        "dns_created": 1,
                        "dns_skipped": 0,
                        "zones_with_dns_errors": 0,
                        "invoices_created": 0
                    },
                    "started_at": now_iso(),
                    "finished_at": now_iso()
                }))
            });
        }
    }

    // POST …/wizard/preview (Cloudflare, Hetzner, Linode, OVH, Porkbun, …)
    if method == "POST" && pathname.ends_with("/wizard/preview")
        || method == "POST" && pathname.ends_with("/wizard/preview-oauth")
    {
        let account_name = body_val
            .get("account_name")
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .unwrap_or("Demo Cloudflare");
        let preview_id = new_id("cfp");

        // Cloudflare-shaped preview (UI for other providers is more tolerant of extra fields).
        let preview = json!({
            "preview_id": preview_id,
            "account_name": account_name,
            "cloudflare_account_id": "cf_demo_account",
            "cloudflare_account_label": format!("{account_name} (WASM demo)"),
            "dns_auth_hint": "Demo mode: no live Cloudflare call — sample zones only.",
            "registrar_auth_hint": null,
            "zones": [{
                "zone_id": "zone_demo_1",
                "name": "selfos.demo",
                "status": "active",
                "source": "zone",
                "dns_fetch_error": null,
                "fetched_dns_count": 1,
                "fetched_dns_records": [{
                    "cloudflare_record_id": "dns_demo_1",
                    "record_type": "A",
                    "host": "@",
                    "full_hostname": "selfos.demo",
                    "value": "203.0.113.10",
                    "ttl": 300,
                    "priority": null,
                    "proxied": true
                }],
                "domain_exists": true,
                "existing_domain_id": "dom_demo0000000000000001",
                "will_create_domain": false,
                "dns_to_create": [],
                "dns_existing_count": 1,
                "registrar_purchase_date": null,
                "registrar_expiry_date": "2027-06-15",
                "registrar_auto_renew": true
            }],
            "summary": {
                "zone_count": 1,
                "registrar_domain_count": 0,
                "registrar_only_count": 0,
                "domains_to_create": 0,
                "domains_existing": 1,
                "dns_fetched": 1,
                "dns_to_create": 0,
                "dns_existing": 1,
                "zones_with_dns_errors": 0,
                "registrar_fetch_error": null
            },
            // Extra fields some other wizards expect
            "account_email": body_val.get("account_email").cloned().unwrap_or(json!("demo@selfos.demo")),
            "message": "WASM demo preview (no live provider API)"
        });

        with_store(|s| {
            s.put(
                "wizard-previews",
                &preview_id,
                json!({
                    "preview_id": preview_id,
                    "provider_path": pathname,
                    "account_name": account_name,
                    "body": body_val,
                    "response": preview
                }),
            );
        });
        return ok(preview);
    }

    // POST …/wizard/import
    if method == "POST" && pathname.ends_with("/wizard/import") {
        let preview_id = body_val
            .get("preview_id")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        if preview_id.is_empty() {
            return err(400, "preview_id is required");
        }

        let account_name = with_store(|s| {
            s.get("wizard-previews", preview_id)
                .and_then(|p| {
                    p.get("account_name")
                        .and_then(|v| v.as_str())
                        .map(|s| s.to_string())
                })
                .unwrap_or_else(|| "Demo Cloudflare".to_string())
        });

        // Persist a demo cloudflare-account (or generic account section if path matches).
        let account_id = new_id("cfa");
        let job_id = new_id("job");
        let t = now_iso();
        with_store(|s| {
            if pathname.contains("cloudflare-accounts") {
                s.put(
                    "cloudflare-accounts",
                    &account_id,
                    json!({
                        "id": account_id,
                        "account_email": "demo@selfos.demo",
                        "account_name": account_name,
                        "api_token": "demo-token",
                        "is_active": true,
                        "notes": "Imported via WASM demo wizard",
                        "created_at": t,
                        "updated_at": t
                    }),
                );
            }
            s.put(
                "wizard-jobs",
                &job_id,
                json!({
                    "id": job_id,
                    "status": "completed",
                    "message": "WASM demo: import complete (sample data)",
                    "summary": {
                        "cloudflare_account_id": account_id,
                        "domains_created": 0,
                        "domains_updated": 1,
                        "domains_skipped": 0,
                        "dns_created": 0,
                        "dns_skipped": 1,
                        "zones_with_dns_errors": 0,
                        "invoices_created": 0
                    },
                    "started_at": t,
                    "finished_at": t
                }),
            );
        });

        return ok(json!({ "job_id": job_id, "status": "pending" }));
    }

    if method == "GET" {
        return ok(json!([]));
    }

    err(
        501,
        &format!("WASM demo: wizard path not stubbed: {method} {pathname}"),
    )
}

/// Initialize / reseed the in-memory store.
#[wasm_bindgen]
pub fn reset_and_seed() {
    with_store(|s| {
        *s = Store::new();
    });
}

/// Wipe all demo records (empty store, no seed).
#[wasm_bindgen]
pub fn clear_store() {
    let mut guard = STORE.lock().expect("store lock");
    *guard = Some(Store {
        sections: HashMap::new(),
    });
}

/// Handle one REST-shaped request.
/// Returns JSON: `{ "ok": true, "data": ... }` or `{ "ok": false, "status": n, "message": "..." }`.
#[wasm_bindgen]
pub fn handle_request(method: &str, path: &str, body: Option<String>) -> String {
    with_store(|_| {}); // ensure init
    handle(method, path, body.as_deref())
}

/// True after first use / seed.
#[wasm_bindgen]
pub fn is_ready() -> bool {
    STORE.lock().map(|g| g.is_some()).unwrap_or(false)
}
