mod api;
mod service;

pub use api::routes;
pub use service::{
    delete_dns_records_from_candidates, delete_domains_from_candidates, delete_server_dns_records,
    delete_server_domains, preview_dns_deletions_for_records,
    preview_domain_deletions_from_dns_records, preview_server_dns_deletions,
    preview_server_domain_deletions, DeleteServerDnsRecordsRequest, DeleteServerDnsRecordsResponse,
    DeleteServerDomainsRequest, DeleteServerDomainsResponse, ServerDnsDeleteCandidate,
    ServerDnsDeleteFailure, ServerDomainDeleteCandidate, ServerDomainDeleteFailure,
};
