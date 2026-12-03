"""
Read-only SQL execution for SYNTRIX AI Lab.

The web application sends a small copy of an uploaded dataset (column names and
rows) and one SELECT statement. This module loads the data into an in-memory
SQLite database, restricts the statement to reads with an authorizer, aborts
long queries with a progress handler and caps the rows returned.

Nothing here touches the SYNTRIX Postgres database: queries only ever see the
rows the caller supplied. Standard library only, so it can be tested directly.
"""

from __future__ import annotations

import re
import sqlite3
import time
from typing import Any, Sequence

MAX_COLUMNS = 200
MAX_ROWS = 20_000
DEFAULT_MAX_RESULT_ROWS = 200
TIMEOUT_SECONDS = 5.0

_ALLOWED_ACTIONS = {
    sqlite3.SQLITE_SELECT,
    sqlite3.SQLITE_READ,
    sqlite3.SQLITE_FUNCTION,
    sqlite3.SQLITE_RECURSIVE,
}

_READ_START = re.compile(r"^\s*(select|with)\b", re.IGNORECASE)
_FORBIDDEN = re.compile(
    r"\b(insert|update|delete|drop|alter|create|attach|detach|pragma|vacuum|reindex|analyze|replace|trigger)\b",
    re.IGNORECASE,
)


class SqlSandboxError(ValueError):
    """Raised for rejected or failing queries; the message is user-facing."""


def _quote(identifier: str) -> str:
    return '"' + identifier.replace('"', '""') + '"'


def _infer_type(values: Sequence[Any]) -> str:
    seen_int = seen_float = seen_text = False
    for value in values:
        if value is None:
            continue
        if isinstance(value, bool):
            seen_int = True
        elif isinstance(value, int):
            seen_int = True
        elif isinstance(value, float):
            seen_float = True
        else:
            seen_text = True
        if seen_text:
            return "TEXT"
    if seen_text:
        return "TEXT"
    if seen_float:
        return "REAL"
    if seen_int:
        return "INTEGER"
    return "TEXT"


def _authorizer(action: int, arg1: str | None, arg2: str | None, db: str | None, trigger: str | None) -> int:
    if action in _ALLOWED_ACTIONS:
        return sqlite3.SQLITE_OK
    return sqlite3.SQLITE_DENY


def run_sql(
    columns: Sequence[str],
    rows: Sequence[Sequence[Any]],
    sql: str,
    max_rows: int = DEFAULT_MAX_RESULT_ROWS,
    timeout_seconds: float = TIMEOUT_SECONDS,
) -> dict[str, Any]:
    """Execute one read-only statement over the supplied rows."""
    if not columns:
        raise SqlSandboxError("The dataset has no columns.")
    if len(columns) > MAX_COLUMNS:
        raise SqlSandboxError(f"Datasets are limited to {MAX_COLUMNS} columns for SQL execution.")
    if len(rows) > MAX_ROWS:
        raise SqlSandboxError(f"Datasets are limited to {MAX_ROWS} rows for SQL execution.")
    if not sql or len(sql) > 8_000:
        raise SqlSandboxError("Provide a query of at most 8,000 characters.")
    if not _READ_START.match(sql):
        raise SqlSandboxError("Only SELECT (or WITH … SELECT) queries are allowed.")
    if _FORBIDDEN.search(sql):
        raise SqlSandboxError("Only read-only SELECT queries are allowed in the sandbox.")
    if sql.count(";") > 1 or (";" in sql[:-1]):
        raise SqlSandboxError("Run one statement at a time.")

    max_rows = max(1, min(int(max_rows), 1_000))
    width = len(columns)
    connection = sqlite3.connect(":memory:", check_same_thread=False)
    started = time.perf_counter()

    def progress() -> int:
        return 1 if (time.perf_counter() - started) > timeout_seconds else 0

    try:
        definitions = []
        for index, column in enumerate(columns):
            values = [row[index] if index < len(row) else None for row in rows[:500]]
            definitions.append(f"{_quote(str(column))} {_infer_type(values)}")
        connection.execute(f"CREATE TABLE dataset ({', '.join(definitions)})")

        placeholders = ", ".join("?" for _ in range(width))
        payload = [
            tuple(
                (float(value) if isinstance(value, bool) else value)
                for value in (list(row) + [None] * width)[:width]
            )
            for row in rows
        ]
        if payload:
            connection.executemany(f"INSERT INTO dataset VALUES ({placeholders})", payload)

        # Lock the connection down only after the fixture is built: from here
        # on every statement the caller runs must be a read.
        connection.set_authorizer(_authorizer)
        connection.set_progress_handler(progress, 10_000)
        cursor = connection.execute(sql)
        result_columns = [description[0] for description in cursor.description or []]
        fetched = cursor.fetchmany(max_rows + 1)
        truncated = len(fetched) > max_rows
        fetched = fetched[:max_rows]

        duration_ms = int((time.perf_counter() - started) * 1000)
        return {
            "ok": True,
            "columns": result_columns,
            "rows": [list(row) for row in fetched],
            "row_count": len(fetched),
            "truncated": truncated,
            "duration_ms": duration_ms,
        }
    except sqlite3.DatabaseError as exc:
        message = str(exc)
        if "interrupted" in message.lower() or "not authorized" in message.lower():
            message = "The query took too long or attempted a forbidden operation."
        raise SqlSandboxError(message) from exc
    except SqlSandboxError:
        raise
    except Exception as exc:  # noqa: BLE001 - surface a clean message
        raise SqlSandboxError(f"{type(exc).__name__}: {exc}") from exc
    finally:
        connection.close()
