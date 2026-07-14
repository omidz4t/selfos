#!/usr/bin/env python3
"""Seed SelfOS SQLite database with bulk fake data (Faker)."""

from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from lib.db import clear_all, connect, ensure_schema, parse_database_url
from lib.seeder import BASE_COUNTS, Seeder


def main() -> int:
    parser = argparse.ArgumentParser(description="Seed SelfOS database with Faker-generated data.")
    parser.add_argument(
        "--database",
        default=os.environ.get("DATABASE_URL", "sqlite:selfos.db"),
        help="SQLite DATABASE_URL (default: sqlite:selfos.db or $DATABASE_URL)",
    )
    parser.add_argument(
        "--scale",
        type=float,
        default=1.0,
        help="Multiply default row counts (default: 1.0)",
    )
    parser.add_argument(
        "--seed",
        type=int,
        default=None,
        help="Random seed for reproducible data",
    )
    parser.add_argument(
        "--fresh",
        action="store_true",
        help="Delete existing rows before seeding",
    )
    parser.add_argument(
        "--backfill-project-colors",
        action="store_true",
        help="Assign random pastel colors to projects missing color",
    )
    args = parser.parse_args()

    if args.scale <= 0:
        print("error: --scale must be positive", file=sys.stderr)
        return 1

    db_path = parse_database_url(args.database)
    print(f"database: {db_path}")

    conn = connect(db_path)
    try:
        ensure_schema(conn)
        if args.backfill_project_colors:
            from lib.project_colors import backfill_project_colors

            count = backfill_project_colors(conn)
            print(f"backfilled {count} project color(s)")
            return 0

        if args.fresh:
            print("clearing existing data...")
            clear_all(conn)

        print(f"seeding (scale={args.scale}, seed={args.seed})...")
        counts = Seeder(conn, scale=args.scale, seed=args.seed).run()

        from lib.test_ssh_server import TEST_SERVER_NAME, ensure_test_ssh_server

        test_server_id = ensure_test_ssh_server(conn)
        conn.commit()

        total = sum(counts.values())
        print(f"done — inserted {total} rows:")
        for name in BASE_COUNTS:
            print(f"  {name:24} {counts[name]:>5}")
        print(f"  {'test_ssh_server':24} {TEST_SERVER_NAME} ({test_server_id})")
    finally:
        conn.close()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())