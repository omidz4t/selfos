"""Shared app pastel palette (Tailwind 300 / shadcn chart hues)."""

from __future__ import annotations

import random
import sqlite3

# Keep in sync with frontend/src/lib/app-colors.ts
PROJECT_PASTEL_COLORS: tuple[str, ...] = (
    "#fda4af",  # rose-300
    "#f9a8d4",  # pink-300
    "#f0abfc",  # fuchsia-300
    "#d8b4fe",  # purple-300
    "#c4b5fd",  # violet-300
    "#a5b4fc",  # indigo-300
    "#93c5fd",  # blue-300
    "#7dd3fc",  # sky-300
    "#67e8f9",  # cyan-300
    "#5eead4",  # teal-300
    "#6ee7b7",  # emerald-300
    "#86efac",  # green-300
    "#bef264",  # lime-300
    "#fde047",  # yellow-300
    "#fcd34d",  # amber-300
    "#fdba74",  # orange-300
    "#fca5a5",  # red-300
    "#cbd5e1",  # slate-300
    "#d4d4d8",  # zinc-300
    "#d6d3d1",  # stone-300
)

DEFAULT_PROJECT_COLOR = PROJECT_PASTEL_COLORS[17]  # slate-300


def random_project_color() -> str:
    return random.choice(PROJECT_PASTEL_COLORS)


def random_tag_color() -> str:
    return random.choice(PROJECT_PASTEL_COLORS)


def backfill_project_colors(conn: sqlite3.Connection) -> int:
    rows = conn.execute(
        "SELECT id FROM projects WHERE color IS NULL OR trim(color) = ''"
    ).fetchall()
    for (project_id,) in rows:
        conn.execute(
            """
            UPDATE projects
            SET color = ?, updated_at = datetime('now')
            WHERE id = ?
            """,
            (random_project_color(), project_id),
        )
    if rows:
        conn.commit()
    return len(rows)