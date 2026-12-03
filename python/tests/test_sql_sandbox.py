"""
Tests for the read-only SQL sandbox.

Run with:  python3 -m unittest discover -s python/tests -v
Standard library only — the same module the evaluation service imports.
"""

import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "evaluation-service"))

from sql_sandbox import SqlSandboxError, run_sql  # noqa: E402

COLUMNS = ["state", "year", "income"]
ROWS = [
    ["Lagos", 2021, 120.5],
    ["Oyo", 2021, 90.2],
    ["Lagos", 2022, 135.0],
    ["Oyo", 2022, 95.0],
]


class SqlSandboxTests(unittest.TestCase):
    def test_group_by_aggregation(self) -> None:
        result = run_sql(COLUMNS, ROWS, "select state, avg(income) as avg_income from dataset group by state order by state")
        self.assertTrue(result["ok"])
        self.assertEqual(result["columns"], ["state", "avg_income"])
        self.assertEqual(result["rows"], [["Lagos", 127.75], ["Oyo", 92.6]])

    def test_row_limit_sets_truncated(self) -> None:
        result = run_sql(COLUMNS, ROWS, "select * from dataset", max_rows=2)
        self.assertEqual(result["row_count"], 2)
        self.assertTrue(result["truncated"])

    def test_with_clause_is_allowed(self) -> None:
        result = run_sql(COLUMNS, ROWS, "with t as (select * from dataset) select count(*) from t")
        self.assertEqual(result["rows"], [[4]])

    def test_writes_are_rejected(self) -> None:
        for statement in (
            "delete from dataset",
            "update dataset set income = 0",
            "drop table dataset",
            "insert into dataset values ('x', 1, 2)",
        ):
            with self.assertRaises(SqlSandboxError):
                run_sql(COLUMNS, ROWS, statement)

    def test_pragma_and_attach_are_rejected(self) -> None:
        for statement in (
            "pragma table_info(dataset)",
            "attach database '/tmp/other.db' as other",
        ):
            with self.assertRaises(SqlSandboxError):
                run_sql(COLUMNS, ROWS, statement)

    def test_multiple_statements_are_rejected(self) -> None:
        with self.assertRaises(SqlSandboxError):
            run_sql(COLUMNS, ROWS, "select 1; select 2")

    def test_unknown_column_returns_error_not_crash(self) -> None:
        with self.assertRaises(SqlSandboxError):
            run_sql(COLUMNS, ROWS, "select missing_column from dataset")

    def test_too_many_rows_rejected(self) -> None:
        with self.assertRaises(SqlSandboxError):
            run_sql(["a"], [["x"]] * 20_001, "select * from dataset")


if __name__ == "__main__":
    unittest.main()
