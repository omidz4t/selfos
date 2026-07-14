pub mod api;
mod service;

pub use service::{
    create_live_record_for_server, delete_live_record, list_live_records, load_domain_context,
    upsert_live_record_for_server, DnsManagerDomain, DomainContext, LiveDnsRecord, LiveRecordInput,
};
