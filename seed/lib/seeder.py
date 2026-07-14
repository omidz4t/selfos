"""Bulk fake data generation using Faker."""

from __future__ import annotations

import json
import random
import sqlite3
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from typing import Any

from faker import Faker

from lib.ids import insert_with_entity_id
from lib.project_colors import (
    backfill_project_colors,
    random_project_color,
    random_tag_color,
)

BASE_COUNTS: dict[str, int] = {
    "providers": 6,
    "provider_accounts": 12,
    "cloudflare_accounts": 4,
    "linode_accounts": 3,
    "arvan_accounts": 2,
    "projects": 10,
    "people": 20,
    "person_keys": 25,
    "person_key_access": 15,
    "websites": 10,
    "website_accounts": 18,
    "servers": 24,
    "domains": 30,
    "dns_records": 60,
    "domain_activities": 40,
    "domain_invoices": 45,
    "server_access": 20,
    "server_services": 36,
    "server_service_accounts": 24,
    "server_systemd_units": 48,
    "server_invoices": 36,
    "exchange_rates": 12,
    "server_activities": 40,
    "tags": 14,
    "tag_assignments": 60,
    "server_projects": 18,
    "project_people": 24,
    "project_domains": 16,
    "project_dns_records": 20,
}

KNOWN_PROVIDERS = [
    ("Hetzner", "https://hetzner.com", "https://api.hetzner.cloud/v1"),
    ("DigitalOcean", "https://digitalocean.com", "https://api.digitalocean.com/v2"),
    ("Linode", "https://linode.com", "https://api.linode.com/v4"),
    ("Arvan Cloud", "https://www.arvancloud.ir", "https://napi.arvancloud.ir"),
    ("Vultr", "https://vultr.com", "https://api.vultr.com/v2"),
    ("OVHcloud", "https://ovhcloud.com", "https://api.ovh.com/1.0"),
    ("Scaleway", "https://scaleway.com", "https://api.scaleway.com"),
]

SITE_TYPES = ["registrar", "cloudflare", "hosting", "marketplace", "dns", "other"]
PROJECT_STATUSES = ["active", "archived", "completed", "on_hold"]
SERVER_STATUSES = ["active", "shutdown", "inactive", "deleted", "provisioning"]
BILLING_PERIODS = ["monthly", "yearly", "quarterly"]
INVOICE_STATUSES = ["pending", "paid", "overdue", "cancelled"]
DNS_TYPES = ["A", "AAAA", "CNAME", "MX", "TXT", "NS"]
ACCESS_METHODS = ["ssh_key", "password", "certificate"]
KEY_TYPES = ["ssh", "gpg", "api", "deploy"]
PERSON_ROLES = ["developer", "devops", "designer", "manager", "contractor", "client"]
SERVER_TYPES = ["vps", "dedicated", "bare_metal", "cloud"]
OS_NAMES = ["Ubuntu", "Debian", "Fedora", "Arch Linux", "Alpine"]
SERVICES = [
    ("nginx", 80, 443, True),
    ("postgresql", 5432, 5432, False),
    ("redis", 6379, 6379, False),
    ("docker", None, None, False),
    ("caddy", 80, 443, True),
    ("mysql", 3306, 3306, False),
]
SYSTEMD_UNITS = [
    "nginx.service",
    "docker.service",
    "sshd.service",
    "postgresql.service",
    "redis-server.service",
    "caddy.service",
]
DOMAIN_ACTIONS = ["dns_update", "renewal", "transfer", "whois_update", "nameserver_change"]
SERVER_ACTIONS = ["reboot", "deploy", "backup", "package_update", "ssh_login", "firewall_change"]

CURRENCIES = ["USD", "EUR", "GBP", "PLN"]
TAGGABLE_TYPES = [
    "providers",
    "provider_accounts",
    "cloudflare_accounts",
    "linode_accounts",
    "arvan_accounts",
    "projects",
    "people",
    "person_keys",
    "person_key_access",
    "websites",
    "website_accounts",
    "servers",
    "domains",
    "dns_records",
    "domain_activities",
    "domain_invoices",
    "server_access",
    "server_services",
    "server_service_accounts",
    "server_systemd_units",
    "server_invoices",
    "exchange_rates",
    "server_activities",
]


@dataclass
class SeedIds:
    providers: list[str] = field(default_factory=list)
    provider_accounts: list[str] = field(default_factory=list)
    cloudflare_accounts: list[str] = field(default_factory=list)
    linode_accounts: list[str] = field(default_factory=list)
    arvan_accounts: list[str] = field(default_factory=list)
    projects: list[str] = field(default_factory=list)
    people: list[str] = field(default_factory=list)
    person_keys: list[str] = field(default_factory=list)
    person_key_access: list[str] = field(default_factory=list)
    websites: list[str] = field(default_factory=list)
    website_accounts: list[str] = field(default_factory=list)
    servers: list[str] = field(default_factory=list)
    domains: list[str] = field(default_factory=list)
    dns_records: list[str] = field(default_factory=list)
    domain_activities: list[str] = field(default_factory=list)
    domain_invoices: list[str] = field(default_factory=list)
    server_access: list[str] = field(default_factory=list)
    server_services: list[str] = field(default_factory=list)
    server_service_accounts: list[str] = field(default_factory=list)
    server_systemd_units: list[str] = field(default_factory=list)
    server_invoices: list[str] = field(default_factory=list)
    exchange_rates: list[str] = field(default_factory=list)
    server_activities: list[str] = field(default_factory=list)
    tags: list[str] = field(default_factory=list)
    tag_assignments: list[str] = field(default_factory=list)
    server_projects: list[str] = field(default_factory=list)
    project_people: list[str] = field(default_factory=list)
    project_domains: list[str] = field(default_factory=list)
    project_dns_records: list[str] = field(default_factory=list)


class Seeder:
    def __init__(self, conn: sqlite3.Connection, *, scale: float = 1.0, seed: int | None = None) -> None:
        self.conn = conn
        self.fake = Faker()
        if seed is not None:
            Faker.seed(seed)
            random.seed(seed)
            self.fake.seed_instance(seed)
        self.counts = {name: max(1, int(count * scale)) for name, count in BASE_COUNTS.items()}
        self.ids = SeedIds()
        self._used_domains: set[str] = set()
        self._used_tags: set[str] = set()
        self._used_projects: set[str] = set()
        self._used_provider_names: set[str] = set()
        self._used_cf_emails: set[str] = set()
        self._used_provider_emails: set[tuple[str, str]] = set()
        self._used_server_units: set[tuple[str, str]] = set()
        self._used_server_access: set[tuple[str, str, str]] = set()
        self._used_person_key_access: set[tuple[str, str]] = set()
        self._used_exchange_rates: set[tuple[str, str, str]] = set()
        self._used_tag_assignments: set[tuple[str, str, str]] = set()
        self._used_server_projects: set[tuple[str, str]] = set()
        self._used_project_people: set[tuple[str, str]] = set()
        self._used_project_domains: set[tuple[str, str]] = set()
        self._used_project_dns_records: set[tuple[str, str]] = set()

    def run(self) -> dict[str, int]:
        self._seed_providers()
        self._seed_provider_accounts()
        self._seed_cloudflare_accounts()
        self._seed_linode_accounts()
        self._seed_arvan_accounts()
        self._seed_projects()
        self._seed_people()
        self._seed_person_keys()
        self._seed_person_key_access()
        self._seed_websites()
        self._seed_website_accounts()
        self._seed_servers()
        self._seed_domains()
        self._seed_dns_records()
        self._seed_domain_activities()
        self._seed_domain_invoices()
        self._seed_server_projects()
        self._seed_project_people()
        self._seed_project_domains()
        self._seed_project_dns_records()
        self._seed_server_access()
        self._seed_server_services()
        self._seed_server_service_accounts()
        self._seed_server_systemd_units()
        self._seed_server_invoices()
        self._seed_exchange_rates()
        self._seed_server_activities()
        self._seed_tags()
        backfill_project_colors(self.conn)
        self._seed_tag_assignments()
        self.conn.commit()
        return {name: len(getattr(self.ids, name)) for name in BASE_COUNTS}

    def _now(self) -> str:
        return datetime.utcnow().strftime("%Y-%m-%d %H:%M:%S")

    def _date(self, start: date | None = None, end: date | None = None) -> str:
        return self.fake.date_between(start_date=start or date(2020, 1, 1), end_date=end or date.today()).isoformat()

    def _insert(self, table: str, sql: str, params: tuple[Any, ...]) -> str:
        import re

        match = re.search(
            r"INSERT INTO \w+\s*\(([^)]+)\)\s*VALUES\s*\(([^)]+)\)",
            sql,
            re.IGNORECASE | re.DOTALL,
        )
        if match is None:
            raise ValueError(f"unsupported insert SQL for {table}")
        columns = match.group(1).strip()
        placeholders = match.group(2).strip()
        return insert_with_entity_id(self.conn, table, columns, placeholders, params)

    def _unique_domain(self) -> str:
        while True:
            name = self.fake.domain_name()
            if name not in self._used_domains:
                self._used_domains.add(name)
                return name

    def _unique_tag(self) -> str:
        while True:
            name = self.fake.word().lower()
            if name not in self._used_tags:
                self._used_tags.add(name)
                return name

    def _unique_project(self) -> str:
        while True:
            name = self.fake.catch_phrase()
            if name not in self._used_projects:
                self._used_projects.add(name)
                return name

    def _seed_providers(self) -> None:
        now = self._now()
        for i in range(self.counts["providers"]):
            if i < len(KNOWN_PROVIDERS):
                name, website, api = KNOWN_PROVIDERS[i]
            else:
                name = self.fake.unique.company()
                website = self.fake.url()
                api = f"https://api.{self.fake.domain_name()}/v1"
            if name in self._used_provider_names:
                name = f"{name} {i + 1}"
            self._used_provider_names.add(name)
            row_id = self._insert(
                "providers",
                """
                INSERT INTO providers (name, website, api_base_url, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (name, website, api, now, now),
            )
            self.ids.providers.append(row_id)

    def _seed_provider_accounts(self) -> None:
        now = self._now()
        for _ in range(self.counts["provider_accounts"]):
            provider_id = random.choice(self.ids.providers)
            while True:
                email = self.fake.unique.company_email()
                key = (provider_id, email)
                if key not in self._used_provider_emails:
                    self._used_provider_emails.add(key)
                    break
            row_id = self._insert(
                "provider_accounts",
                """
                INSERT INTO provider_accounts
                    (provider_id, account_email, account_name, api_key, api_secret,
                     totp_secret, totp_enabled, is_active, notes, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    provider_id,
                    email,
                    self.fake.name(),
                    self.fake.sha256()[:32],
                    self.fake.sha256(),
                    self.fake.sha256()[:16] if random.random() < 0.3 else None,
                    int(random.random() < 0.25),
                    int(random.random() < 0.9),
                    self.fake.sentence(nb_words=6) if random.random() < 0.4 else None,
                    now,
                    now,
                ),
            )
            self.ids.provider_accounts.append(row_id)

    def _seed_cloudflare_accounts(self) -> None:
        now = self._now()
        for _ in range(self.counts["cloudflare_accounts"]):
            while True:
                email = self.fake.unique.email()
                if email not in self._used_cf_emails:
                    self._used_cf_emails.add(email)
                    break
            row_id = self._insert(
                "cloudflare_accounts",
                """
                INSERT INTO cloudflare_accounts
                    (account_email, api_token, api_key, account_id, is_active, notes, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    email,
                    self.fake.sha256()[:40],
                    self.fake.sha256()[:32] if random.random() < 0.5 else None,
                    self.fake.hexify(text="^^^^^^^^^^^^^^^^"),
                    int(random.random() < 0.95),
                    self.fake.sentence(nb_words=5) if random.random() < 0.3 else None,
                    now,
                    now,
                ),
            )
            self.ids.cloudflare_accounts.append(row_id)

    def _seed_linode_accounts(self) -> None:
        now = self._now()
        for _ in range(self.counts["linode_accounts"]):
            while True:
                email = self.fake.unique.email()
                if email not in self._used_cf_emails:
                    self._used_cf_emails.add(email)
                    break
            row_id = self._insert(
                "linode_accounts",
                """
                INSERT INTO linode_accounts
                    (account_email, api_token, account_username, linode_user_id, is_active, notes, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    email,
                    self.fake.sha256()[:64],
                    self.fake.user_name(),
                    str(random.randint(1_000_000, 9_999_999)),
                    int(random.random() < 0.95),
                    self.fake.sentence(nb_words=5) if random.random() < 0.3 else None,
                    now,
                    now,
                ),
            )
            self.ids.linode_accounts.append(row_id)

    def _seed_arvan_accounts(self) -> None:
        now = self._now()
        for _ in range(self.counts["arvan_accounts"]):
            while True:
                email = self.fake.unique.email()
                if email not in self._used_cf_emails:
                    self._used_cf_emails.add(email)
                    break
            row_id = self._insert(
                "arvan_accounts",
                """
                INSERT INTO arvan_accounts
                    (account_email, api_key, account_name, is_active, notes, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    email,
                    f"apikey {self.fake.sha256()[:48]}",
                    self.fake.company(),
                    int(random.random() < 0.95),
                    self.fake.sentence(nb_words=5) if random.random() < 0.3 else None,
                    now,
                    now,
                ),
            )
            self.ids.arvan_accounts.append(row_id)

    def _seed_projects(self) -> None:
        now = self._now()
        for _ in range(self.counts["projects"]):
            start = self._date()
            row_id = self._insert(
                "projects",
                """
                INSERT INTO projects
                    (name, description, status, color, start_date, end_date, notes, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    self._unique_project(),
                    self.fake.paragraph(nb_sentences=2),
                    random.choice(PROJECT_STATUSES),
                    random_project_color(),
                    start,
                    self._date(date.fromisoformat(start), date.today()) if random.random() < 0.2 else None,
                    self.fake.sentence() if random.random() < 0.35 else None,
                    now,
                    now,
                ),
            )
            self.ids.projects.append(row_id)

    def _seed_people(self) -> None:
        now = self._now()
        person_emojis = ["👤", "🧑‍💻", "👩‍💼", "🧑‍🔧", "🧑‍⚕️", "🧑‍🎓", "🧑‍🔬", "⭐"]
        person_icons = [
            "user",
            "user-circle",
            "briefcase",
            "code",
            "heart",
            "star",
            "crown",
            "robot",
            "mood-smile",
            "school",
            "stethoscope",
            "tool",
        ]
        for _ in range(self.counts["people"]):
            emoji = random.choice(person_emojis) if random.random() < 0.35 else None
            icon = (
                None
                if emoji
                else random.choice(person_icons) if random.random() < 0.4 else None
            )
            row_id = self._insert(
                "people",
                """
                INSERT INTO people (full_name, emoji, icon, email, phone, role, notes, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    self.fake.name(),
                    emoji,
                    icon,
                    self.fake.unique.email(),
                    self.fake.phone_number() if random.random() < 0.8 else None,
                    random.choice(PERSON_ROLES) if random.random() < 0.7 else None,
                    self.fake.sentence() if random.random() < 0.25 else None,
                    now,
                    now,
                ),
            )
            self.ids.people.append(row_id)

    def _seed_person_keys(self) -> None:
        now = self._now()
        for _ in range(self.counts["person_keys"]):
            row_id = self._insert(
                "person_keys",
                """
                INSERT INTO person_keys
                    (person_id, key_name, key_type, key_value, fingerprint, is_active,
                     expires_at, notes, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    random.choice(self.ids.people),
                    f"{self.fake.word()}-{self.fake.word()}",
                    random.choice(KEY_TYPES),
                    self.fake.sha256() if random.random() < 0.6 else None,
                    self.fake.sha256()[:40] if random.random() < 0.7 else None,
                    int(random.random() < 0.85),
                    self._date(date.today(), date.today() + timedelta(days=730)) if random.random() < 0.2 else None,
                    self.fake.sentence() if random.random() < 0.2 else None,
                    now,
                    now,
                ),
            )
            self.ids.person_keys.append(row_id)

    def _seed_person_key_access(self) -> None:
        now = self._now()
        key_owners: dict[str, str] = {}
        for key_id in self.ids.person_keys:
            row = self.conn.execute(
                "SELECT person_id FROM person_keys WHERE id = ?",
                (key_id,),
            ).fetchone()
            if row:
                key_owners[key_id] = row[0]

        attempts = 0
        while (
            len(self.ids.person_key_access) < self.counts["person_key_access"]
            and attempts < self.counts["person_key_access"] * 10
        ):
            attempts += 1
            key_id = random.choice(self.ids.person_keys)
            owner_id = key_owners.get(key_id)
            if not owner_id:
                continue
            candidates = [person_id for person_id in self.ids.people if person_id != owner_id]
            if not candidates:
                continue
            person_id = random.choice(candidates)
            pair = (key_id, person_id)
            if pair in self._used_person_key_access:
                continue
            self._used_person_key_access.add(pair)
            row_id = self._insert(
                "person_key_access",
                """
                INSERT INTO person_key_access
                    (key_id, person_id, access_role, granted_at, notes, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    key_id,
                    person_id,
                    "use",
                    self._date(),
                    self.fake.sentence() if random.random() < 0.2 else None,
                    now,
                    now,
                ),
            )
            self.ids.person_key_access.append(row_id)

    def _seed_websites(self) -> None:
        now = self._now()
        for _ in range(self.counts["websites"]):
            site_type = random.choice(SITE_TYPES)
            name = self.fake.company()
            row_id = self._insert(
                "websites",
                """
                INSERT INTO websites
                    (name, site_type, url, is_cloudflare, api_base_url, notes, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    name,
                    site_type,
                    self.fake.url(),
                    int(site_type == "cloudflare" or random.random() < 0.15),
                    f"https://api.{self.fake.domain_name()}/v1" if random.random() < 0.5 else None,
                    self.fake.sentence() if random.random() < 0.3 else None,
                    now,
                    now,
                ),
            )
            self.ids.websites.append(row_id)

    def _seed_website_accounts(self) -> None:
        now = self._now()
        for _ in range(self.counts["website_accounts"]):
            row_id = self._insert(
                "website_accounts",
                """
                INSERT INTO website_accounts
                    (website_id, account_name, username, password_hash, api_key, api_secret,
                     totp_secret, role, is_active, notes, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    random.choice(self.ids.websites),
                    f"{self.fake.word()}-account",
                    self.fake.user_name(),
                    self.fake.sha256() if random.random() < 0.7 else None,
                    self.fake.sha256()[:32] if random.random() < 0.4 else None,
                    self.fake.sha256() if random.random() < 0.3 else None,
                    self.fake.sha256()[:16] if random.random() < 0.2 else None,
                    random.choice(["admin", "billing", "support", "api"]) if random.random() < 0.6 else None,
                    int(random.random() < 0.9),
                    self.fake.sentence() if random.random() < 0.25 else None,
                    now,
                    now,
                ),
            )
            self.ids.website_accounts.append(row_id)

    def _seed_servers(self) -> None:
        now = self._now()
        for i in range(self.counts["servers"]):
            lat, lon = self.fake.latitude(), self.fake.longitude()
            purchase = self._date()
            row_id = self._insert(
                "servers",
                """
                INSERT INTO servers
                    (provider_account_id, name, hostname, ipv4, ipv6, region, country_code,
                     latitude, longitude, server_type, cpu_cores, ram_gb, storage_gb, bandwidth_gb,
                     os_name, os_version, init_system, ssh_user, ssh_port, ssh_key_path,
                     ssh_password_hash, purchase_date, renewal_date, billing_period, monthly_cost,
                     currency, status, tags, notes, last_backup_at, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    random.choice(self.ids.provider_accounts) if random.random() < 0.9 else None,
                    f"{self.fake.word()}-{i + 1}",
                    f"{self.fake.domain_word()}.internal",
                    self.fake.ipv4(),
                    self.fake.ipv6() if random.random() < 0.4 else None,
                    self.fake.city(),
                    self.fake.country_code(),
                    float(lat),
                    float(lon),
                    random.choice(SERVER_TYPES),
                    random.choice([1, 2, 4, 8, 16]),
                    random.choice([2, 4, 8, 16, 32, 64]),
                    random.choice([40, 80, 160, 320, 500]),
                    random.choice([1000, 2000, 5000, 10000]),
                    random.choice(OS_NAMES),
                    f"{random.randint(20, 24)}.04" if random.random() < 0.7 else str(random.randint(10, 13)),
                    "systemd",
                    random.choice(["root", "deploy", "admin"]),
                    random.choice([22, 2222, 2200]),
                    f"/home/{self.fake.user_name()}/.ssh/id_ed25519" if random.random() < 0.6 else None,
                    self.fake.sha256() if random.random() < 0.1 else None,
                    purchase,
                    self._date(date.fromisoformat(purchase), date.today() + timedelta(days=365)),
                    random.choice(BILLING_PERIODS),
                    round(random.uniform(4.0, 120.0), 2),
                    random.choice(CURRENCIES),
                    random.choice(SERVER_STATUSES),
                    ",".join(self.fake.words(nb=random.randint(1, 3))) if random.random() < 0.4 else None,
                    self.fake.sentence() if random.random() < 0.3 else None,
                    self._date() if random.random() < 0.5 else None,
                    now,
                    now,
                ),
            )
            self.ids.servers.append(row_id)

    def _seed_domains(self) -> None:
        now = self._now()
        for _ in range(self.counts["domains"]):
            purchase = self._date()
            row_id = self._insert(
                "domains",
                """
                INSERT INTO domains
                    (name, owner_person_id, purchased_for_person_id, purchased_from_website_id,
                     managed_by_website_id, registrar, registrar_account, registrar_provider_account_id,
                     purchase_date, purchase_price, purchase_currency, renewal_price, renewal_currency,
                     expiry_date, auto_renew, registration_years, nameservers, cloudflare_account_id,
                     cloudflare_zone_id, dns_provider, whois_privacy, status, notes, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    self._unique_domain(),
                    random.choice(self.ids.people) if random.random() < 0.8 else None,
                    random.choice(self.ids.people) if random.random() < 0.6 else None,
                    random.choice(self.ids.websites) if random.random() < 0.7 else None,
                    random.choice(self.ids.websites) if random.random() < 0.5 else None,
                    self.fake.company(),
                    self.fake.user_name() if random.random() < 0.5 else None,
                    random.choice(self.ids.provider_accounts) if random.random() < 0.4 else None,
                    purchase,
                    round(random.uniform(8.0, 45.0), 2) if random.random() < 0.8 else None,
                    random.choice(CURRENCIES),
                    round(random.uniform(10.0, 50.0), 2) if random.random() < 0.7 else None,
                    random.choice(CURRENCIES),
                    self._date(date.today(), date.today() + timedelta(days=730)),
                    int(random.random() < 0.8),
                    random.choice([1, 2, 3, 5]),
                    ",".join([f"ns{i}.{self.fake.domain_name()}" for i in range(1, 3)]) if random.random() < 0.6 else None,
                    random.choice(self.ids.cloudflare_accounts) if random.random() < 0.5 else None,
                    self.fake.hexify(text="^^^^^^^^^^^^^^^^") if random.random() < 0.4 else None,
                    random.choice(["Cloudflare", "Route53", "Registrar", "Custom"]),
                    int(random.random() < 0.85),
                    random.choice(SERVER_STATUSES),
                    self.fake.sentence() if random.random() < 0.25 else None,
                    now,
                    now,
                ),
            )
            self.ids.domains.append(row_id)

    def _seed_dns_records(self) -> None:
        now = self._now()
        for _ in range(self.counts["dns_records"]):
            record_type = random.choice(DNS_TYPES)
            host = random.choice(["@", "www", "api", "mail", self.fake.domain_word()])
            domain_id = random.choice(self.ids.domains)
            domain_name = self.conn.execute(
                "SELECT name FROM domains WHERE id = ?", (domain_id,)
            ).fetchone()[0]
            full_hostname = domain_name if host == "@" else f"{host}.{domain_name}"
            if record_type == "A":
                value = self.fake.ipv4()
            elif record_type == "AAAA":
                value = self.fake.ipv6()
            elif record_type == "MX":
                value = f"mail.{domain_name}"
            elif record_type == "CNAME":
                value = f"{self.fake.domain_word()}.{domain_name}"
            else:
                value = self.fake.text(max_nb_chars=80).replace("\n", " ")
            row_id = self._insert(
                "dns_records",
                """
                INSERT INTO dns_records
                    (domain_id, server_id, record_type, host, full_hostname, value, ttl,
                     priority, proxied, notes, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    domain_id,
                    random.choice(self.ids.servers) if random.random() < 0.5 else None,
                    record_type,
                    host,
                    full_hostname,
                    value,
                    random.choice([300, 600, 3600, 7200]),
                    random.randint(1, 20) if record_type == "MX" else None,
                    int(random.random() < 0.35),
                    self.fake.sentence() if random.random() < 0.15 else None,
                    now,
                    now,
                ),
            )
            self.ids.dns_records.append(row_id)

    def _seed_domain_activities(self) -> None:
        now = self._now()
        for _ in range(self.counts["domain_activities"]):
            row_id = self._insert(
                "domain_activities",
                """
                INSERT INTO domain_activities
                    (domain_id, action_type, description, metadata, performed_by, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    random.choice(self.ids.domains),
                    random.choice(DOMAIN_ACTIONS),
                    self.fake.sentence(),
                    json.dumps({"source": self.fake.word(), "ip": self.fake.ipv4()}),
                    random.choice(["me", self.fake.user_name()]),
                    now,
                    now,
                ),
            )
            self.ids.domain_activities.append(row_id)

    def _seed_domain_invoices(self) -> None:
        now = self._now()
        for _ in range(self.counts["domain_invoices"]):
            status = random.choice(INVOICE_STATUSES)
            period_start = self._date()
            period_end = self._date(date.fromisoformat(period_start), date.today())
            due = self._date(date.fromisoformat(period_end), date.today() + timedelta(days=30))
            row_id = self._insert(
                "domain_invoices",
                """
                INSERT INTO domain_invoices
                    (domain_id, period_start, period_end, amount, currency, due_date, paid_date,
                     status, description, invoice_number, invoice_url, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    random.choice(self.ids.domains),
                    period_start,
                    period_end,
                    round(random.uniform(8.0, 60.0), 2),
                    random.choice(CURRENCIES),
                    due,
                    self._date() if status == "paid" else None,
                    status,
                    self.fake.sentence(),
                    f"INV-{self.fake.random_number(digits=8, fix_len=True)}",
                    self.fake.url() if random.random() < 0.5 else None,
                    now,
                    now,
                ),
            )
            self.ids.domain_invoices.append(row_id)

    def _seed_server_projects(self) -> None:
        now = self._now()
        attempts = 0
        while len(self.ids.server_projects) < self.counts["server_projects"] and attempts < self.counts["server_projects"] * 10:
            attempts += 1
            server_id = random.choice(self.ids.servers)
            project_id = random.choice(self.ids.projects)
            key = (server_id, project_id)
            if key in self._used_server_projects:
                continue
            self._used_server_projects.add(key)
            self.conn.execute(
                """
                INSERT INTO server_projects
                    (server_id, project_id, role, assigned_at, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    server_id,
                    project_id,
                    random.choice(["production", "staging", "development", "backup"]),
                    self._date(),
                    now,
                    now,
                ),
            )
            self.ids.server_projects.append(server_id)

    def _seed_project_people(self) -> None:
        now = self._now()
        attempts = 0
        while len(self.ids.project_people) < self.counts["project_people"] and attempts < self.counts["project_people"] * 10:
            attempts += 1
            project_id = random.choice(self.ids.projects)
            person_id = random.choice(self.ids.people)
            key = (project_id, person_id)
            if key in self._used_project_people:
                continue
            self._used_project_people.add(key)
            self.conn.execute(
                """
                INSERT INTO project_people
                    (project_id, person_id, role, notes, assigned_at, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    project_id,
                    person_id,
                    random.choice(["lead", "contributor", "reviewer", "stakeholder"]),
                    self.fake.sentence() if random.random() < 0.3 else None,
                    self._date(),
                    now,
                    now,
                ),
            )
            self.ids.project_people.append(project_id)

    def _seed_project_domains(self) -> None:
        now = self._now()
        attempts = 0
        while len(self.ids.project_domains) < self.counts["project_domains"] and attempts < self.counts["project_domains"] * 10:
            attempts += 1
            project_id = random.choice(self.ids.projects)
            domain_id = random.choice(self.ids.domains)
            key = (project_id, domain_id)
            if key in self._used_project_domains:
                continue
            self._used_project_domains.add(key)
            self.conn.execute(
                """
                INSERT INTO project_domains
                    (project_id, domain_id, role, assigned_at, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    project_id,
                    domain_id,
                    random.choice(["primary", "staging", "redirect", "alias"]),
                    self._date(),
                    now,
                    now,
                ),
            )
            self.ids.project_domains.append(project_id)

    def _seed_project_dns_records(self) -> None:
        now = self._now()
        attempts = 0
        while len(self.ids.project_dns_records) < self.counts["project_dns_records"] and attempts < self.counts["project_dns_records"] * 10:
            attempts += 1
            project_id = random.choice(self.ids.projects)
            dns_record_id = random.choice(self.ids.dns_records)
            key = (project_id, dns_record_id)
            if key in self._used_project_dns_records:
                continue
            self._used_project_dns_records.add(key)
            self.conn.execute(
                """
                INSERT INTO project_dns_records
                    (project_id, dns_record_id, role, assigned_at, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    project_id,
                    dns_record_id,
                    random.choice(["web", "api", "mail", "cdn", "internal"]),
                    self._date(),
                    now,
                    now,
                ),
            )
            self.ids.project_dns_records.append(project_id)

    def _seed_server_access(self) -> None:
        now = self._now()
        attempts = 0
        while len(self.ids.server_access) < self.counts["server_access"] and attempts < self.counts["server_access"] * 10:
            attempts += 1
            server_id = random.choice(self.ids.servers)
            person_id = random.choice(self.ids.people)
            method = random.choice(ACCESS_METHODS)
            key = (server_id, person_id, method)
            if key in self._used_server_access:
                continue
            self._used_server_access.add(key)
            row_id = self._insert(
                "server_access",
                """
                INSERT INTO server_access
                    (server_id, person_id, key_id, username, password_hash, access_method,
                     access_type, granted_at, expires_at, notes, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    server_id,
                    person_id,
                    random.choice(self.ids.person_keys) if random.random() < 0.6 else None,
                    self.fake.user_name(),
                    self.fake.sha256() if method == "password" else None,
                    method,
                    random.choice(["sudo", "read_only", "deploy"]) if random.random() < 0.5 else None,
                    self._date(),
                    self._date(date.today(), date.today() + timedelta(days=365)) if random.random() < 0.15 else None,
                    self.fake.sentence() if random.random() < 0.2 else None,
                    now,
                    now,
                ),
            )
            self.ids.server_access.append(row_id)

    def _seed_server_services(self) -> None:
        now = self._now()
        for _ in range(self.counts["server_services"]):
            service_name, port_start, port_end, is_web = random.choice(SERVICES)
            row_id = self._insert(
                "server_services",
                """
                INSERT INTO server_services
                    (server_id, service_name, version, port_start, port_end, web_ui_url,
                     is_web, is_running, notes, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    random.choice(self.ids.servers),
                    service_name,
                    f"{random.randint(1, 3)}.{random.randint(0, 9)}.{random.randint(0, 20)}" if random.random() < 0.7 else None,
                    port_start,
                    port_end,
                    self.fake.url() if is_web and random.random() < 0.6 else None,
                    int(is_web),
                    int(random.random() < 0.85),
                    self.fake.sentence() if random.random() < 0.2 else None,
                    now,
                    now,
                ),
            )
            self.ids.server_services.append(row_id)

    def _seed_server_service_accounts(self) -> None:
        now = self._now()
        for _ in range(self.counts["server_service_accounts"]):
            row_id = self._insert(
                "server_service_accounts",
                """
                INSERT INTO server_service_accounts
                    (server_service_id, account_name, username, password_hash, totp_secret,
                     access_url, role_in_service, is_active, expires_at, notes, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    random.choice(self.ids.server_services),
                    f"{self.fake.word()}-svc",
                    self.fake.user_name(),
                    self.fake.sha256() if random.random() < 0.6 else None,
                    self.fake.sha256()[:16] if random.random() < 0.15 else None,
                    self.fake.url() if random.random() < 0.4 else None,
                    random.choice(["admin", "app", "readonly"]) if random.random() < 0.6 else None,
                    int(random.random() < 0.9),
                    self._date(date.today(), date.today() + timedelta(days=365)) if random.random() < 0.1 else None,
                    self.fake.sentence() if random.random() < 0.2 else None,
                    now,
                    now,
                ),
            )
            self.ids.server_service_accounts.append(row_id)

    def _seed_server_systemd_units(self) -> None:
        now = self._now()
        attempts = 0
        while (
            len(self.ids.server_systemd_units) < self.counts["server_systemd_units"]
            and attempts < self.counts["server_systemd_units"] * 10
        ):
            attempts += 1
            server_id = random.choice(self.ids.servers)
            unit_name = random.choice(SYSTEMD_UNITS)
            key = (server_id, unit_name)
            if key in self._used_server_units:
                continue
            self._used_server_units.add(key)
            row_id = self._insert(
                "server_systemd_units",
                """
                INSERT INTO server_systemd_units
                    (server_id, unit_name, unit_type, is_enabled, is_active, description, notes, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    server_id,
                    unit_name,
                    unit_name.split(".")[-1] if "." in unit_name else "service",
                    int(random.random() < 0.7),
                    int(random.random() < 0.75),
                    self.fake.sentence() if random.random() < 0.5 else None,
                    self.fake.sentence() if random.random() < 0.2 else None,
                    now,
                    now,
                ),
            )
            self.ids.server_systemd_units.append(row_id)

    def _seed_server_invoices(self) -> None:
        now = self._now()
        for _ in range(self.counts["server_invoices"]):
            status = random.choice(INVOICE_STATUSES)
            period_start = self._date()
            period_end = self._date(date.fromisoformat(period_start), date.today())
            row_id = self._insert(
                "server_invoices",
                """
                INSERT INTO server_invoices
                    (server_id, period_start, period_end, amount, currency, due_date, paid_date,
                     status, description, invoice_number, invoice_url, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    random.choice(self.ids.servers),
                    period_start,
                    period_end,
                    round(random.uniform(4.0, 200.0), 2),
                    random.choice(CURRENCIES),
                    self._date(),
                    self._date() if status == "paid" else None,
                    status,
                    self.fake.sentence(),
                    f"SINV-{self.fake.random_number(digits=8, fix_len=True)}",
                    self.fake.url() if random.random() < 0.4 else None,
                    now,
                    now,
                ),
            )
            self.ids.server_invoices.append(row_id)

    def _seed_exchange_rates(self) -> None:
        now = self._now()
        attempts = 0
        while len(self.ids.exchange_rates) < self.counts["exchange_rates"] and attempts < self.counts["exchange_rates"] * 20:
            attempts += 1
            from_currency = random.choice(CURRENCIES)
            to_currency = random.choice([c for c in CURRENCIES if c != from_currency])
            rate_date = self._date()
            key = (from_currency, to_currency, rate_date)
            if key in self._used_exchange_rates:
                continue
            self._used_exchange_rates.add(key)
            row_id = self._insert(
                "exchange_rates",
                """
                INSERT INTO exchange_rates
                    (from_currency, to_currency, rate, rate_date, source, notes, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    from_currency,
                    to_currency,
                    round(random.uniform(0.5, 4.5), 4),
                    rate_date,
                    random.choice(["ECB", "xe.com", "manual", "openexchangerates"]),
                    self.fake.sentence() if random.random() < 0.2 else None,
                    now,
                    now,
                ),
            )
            self.ids.exchange_rates.append(row_id)

    def _seed_server_activities(self) -> None:
        now = self._now()
        for _ in range(self.counts["server_activities"]):
            row_id = self._insert(
                "server_activities",
                """
                INSERT INTO server_activities
                    (server_id, action_type, description, metadata, performed_by,
                     ip_address, user_agent, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    random.choice(self.ids.servers),
                    random.choice(SERVER_ACTIONS),
                    self.fake.sentence(),
                    json.dumps({"duration_ms": random.randint(50, 5000)}),
                    random.choice(["me", self.fake.user_name()]),
                    self.fake.ipv4(),
                    self.fake.user_agent(),
                    now,
                    now,
                ),
            )
            self.ids.server_activities.append(row_id)

    def _seed_tags(self) -> None:
        now = self._now()
        for _ in range(self.counts["tags"]):
            row_id = self._insert(
                "tags",
                """
                INSERT INTO tags (name, color, description, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (
                    self._unique_tag(),
                    random_tag_color(),
                    self.fake.sentence() if random.random() < 0.5 else None,
                    now,
                    now,
                ),
            )
            self.ids.tags.append(row_id)

    def _taggable_pool(self) -> list[tuple[str, int]]:
        pools: list[tuple[str, list[int]]] = [
            ("providers", self.ids.providers),
            ("provider_accounts", self.ids.provider_accounts),
            ("cloudflare_accounts", self.ids.cloudflare_accounts),
            ("linode_accounts", self.ids.linode_accounts),
            ("arvan_accounts", self.ids.arvan_accounts),
            ("projects", self.ids.projects),
            ("people", self.ids.people),
            ("person_keys", self.ids.person_keys),
            ("person_key_access", self.ids.person_key_access),
            ("websites", self.ids.websites),
            ("website_accounts", self.ids.website_accounts),
            ("servers", self.ids.servers),
            ("domains", self.ids.domains),
            ("dns_records", self.ids.dns_records),
            ("domain_activities", self.ids.domain_activities),
            ("domain_invoices", self.ids.domain_invoices),
            ("server_access", self.ids.server_access),
            ("server_services", self.ids.server_services),
            ("server_service_accounts", self.ids.server_service_accounts),
            ("server_systemd_units", self.ids.server_systemd_units),
            ("server_invoices", self.ids.server_invoices),
            ("exchange_rates", self.ids.exchange_rates),
            ("server_activities", self.ids.server_activities),
        ]
        return [(tag_type, random.choice(ids)) for tag_type, ids in pools if ids]

    def _seed_tag_assignments(self) -> None:
        now = self._now()
        pool = self._taggable_pool()
        attempts = 0
        while (
            len(self.ids.tag_assignments) < self.counts["tag_assignments"]
            and attempts < self.counts["tag_assignments"] * 20
            and pool
        ):
            attempts += 1
            tag_id = random.choice(self.ids.tags)
            tag_type, taggable_id = random.choice(pool)
            key = (tag_id, tag_type, taggable_id)
            if key in self._used_tag_assignments:
                continue
            self._used_tag_assignments.add(key)
            row_id = self._insert(
                "tag_assignments",
                """
                INSERT INTO tag_assignments
                    (tag_id, taggable_type, taggable_id, assigned_by, notes, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    tag_id,
                    tag_type,
                    taggable_id,
                    random.choice(["me", self.fake.user_name()]),
                    self.fake.sentence() if random.random() < 0.15 else None,
                    now,
                    now,
                ),
            )
            self.ids.tag_assignments.append(row_id)