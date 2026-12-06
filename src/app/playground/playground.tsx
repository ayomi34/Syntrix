"use client";

import * as React from "react";
import {
  BarChart3,
  Download,
  FileUp,
  Loader2,
  RefreshCw,
  Sparkles,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  BarChart,
  BoxPlotChart,
  HeatmapChart,
  HistogramChart,
  LineChart,
  PieChart,
  ScatterChart,
} from "@/components/charts/charts";
import {
  boxPlotSummary,
  coerceTypes,
  correlationMatrix,
  fillMissing,
  filterRows,
  histogram,
  parseCsv,
  profileTable,
  removeColumn,
  removeDuplicateRows,
  sortRows,
  toNumber,
  type ColumnProfile,
  type DataTable,
} from "@/lib/analysis";
import { buildStoredZip, tableToXlsx } from "@/lib/zip";

type DatasetOption = {
  id: string;
  title: string;
  slug: string;
  source_name: string;
  file_format: string | null;
  row_count: number | null;
};

const encoder = new TextEncoder();

function downloadBlob(bytes: Uint8Array, filename: string, mediaType: string) {
  const blob = new Blob([bytes as unknown as BlobPart], { type: mediaType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function tableToCsv(table: DataTable): string {
  const escape = (value: unknown) => {
    const text = value === null || value === undefined ? "" : String(value);
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = [table.headers.map(escape).join(",")];
  for (const row of table.rows) {
    lines.push(table.headers.map((header) => escape(row[header])).join(","));
  }
  return `${lines.join("\r\n")}\r\n`;
}

/**
 * The Dataset Playground.
 *
 * A working surface over real data: open a published dataset or a local
 * file, profile its columns, clean it, chart it and export the result.
 *
 * The numbers shown here are computed by `src/lib/analysis.ts` from the rows
 * themselves — nothing is estimated, sampled from a model or invented.
 */
export function Playground({
  datasets,
  initialDatasetId,
}: {
  datasets: DatasetOption[];
  initialDatasetId?: string;
}) {
  const [selectedId, setSelectedId] = React.useState(
    initialDatasetId ?? datasets[0]?.id ?? ""
  );
  const [table, setTable] = React.useState<DataTable | null>(null);
  const [sourceLabel, setSourceLabel] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [filterText, setFilterText] = React.useState("");
  const [sortColumn, setSortColumn] = React.useState("");
  const [sortDirection, setSortDirection] = React.useState<"asc" | "desc">("asc");
  const [chartColumn, setChartColumn] = React.useState("");
  const [groupColumn, setGroupColumn] = React.useState("");
  const [scatterX, setScatterX] = React.useState("");
  const [scatterY, setScatterY] = React.useState("");
  const [fillColumn, setFillColumn] = React.useState("");
  const [fillValue, setFillValue] = React.useState("");
  const fileInput = React.useRef<HTMLInputElement | null>(null);

  const profile = React.useMemo(() => (table ? profileTable(table) : null), [table]);

  const numericColumns = React.useMemo(
    () => profile?.columns.filter((column) => column.kind === "number" || column.kind === "integer") ?? [],
    [profile]
  );
  const categoricalColumns = React.useMemo(
    () => profile?.columns.filter((column) => column.kind !== "number" && column.kind !== "integer") ?? [],
    [profile]
  );

  React.useEffect(() => {
    if (!chartColumn && numericColumns.length > 0) setChartColumn(numericColumns[0].name);
    if (!groupColumn && categoricalColumns.length > 0) setGroupColumn(categoricalColumns[0].name);
    if (scatterX && !numericColumns.some((c) => c.name === scatterX)) {
      setScatterX(numericColumns[0]?.name ?? "");
    }
    if (scatterY && !numericColumns.some((c) => c.name === scatterY)) {
      setScatterY(numericColumns[1]?.name ?? numericColumns[0]?.name ?? "");
    }
  }, [numericColumns, categoricalColumns, chartColumn, groupColumn, scatterX, scatterY]);

  const loadDataset = React.useCallback(async (id: string) => {
    if (!id) return;
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/playground/dataset?id=${encodeURIComponent(id)}`);
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(payload?.message ?? "The dataset could not be opened.");
      }
      if (payload.kind === "catalogue_entry") {
        setTable(null);
        setNotice(payload.message);
        setSourceLabel(payload.title ?? null);
        return;
      }
      setTable({ headers: payload.headers ?? [], rows: payload.rows ?? [] });
      setSourceLabel(payload.title ?? null);
      if (payload.truncated) {
        setNotice(
          `Showing the first ${payload.rows?.length ?? 0} of ${payload.totalRows ?? 0} rows.`
        );
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The dataset could not be opened.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (selectedId) void loadDataset(selectedId);
    // Only on the first dataset of the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(null);
    setNotice(null);
    if (!/\.(csv|json|txt)$/i.test(file.name)) {
      setError("The Playground opens CSV and JSON files. Other formats can be downloaded from the dataset page.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? "");
      try {
        if (/\.json$/i.test(file.name)) {
          const parsed = JSON.parse(text);
          const records = Array.isArray(parsed) ? parsed : [parsed];
          const headers = [...new Set(records.flatMap((r) => Object.keys(r ?? {})))];
          setTable({
            headers,
            rows: records.map((record) => {
              const row: Record<string, string | number | boolean | null> = {};
              for (const header of headers) {
                const value = record?.[header];
                row[header] =
                  value === null || value === undefined
                    ? null
                    : typeof value === "object"
                      ? JSON.stringify(value)
                      : (value as string | number | boolean);
              }
              return row;
            }),
          });
        } else {
          setTable(parseCsv(text));
        }
        setSourceLabel(file.name);
      } catch {
        setError("That file could not be parsed as CSV or JSON.");
      }
    };
    reader.readAsText(file);
  }

  // ─── Derived views ────────────────────────────────────────────────────

  const visibleRows = React.useMemo(() => {
    if (!table) return [];
    let rows = table.rows;
    if (filterText.trim()) {
      const needle = filterText.trim().toLowerCase();
      rows = filterRows({ headers: table.headers, rows }, (row) =>
        table.headers.some((header) =>
          String(row[header] ?? "").toLowerCase().includes(needle)
        )
      ).rows;
    }
    if (sortColumn) {
      rows = sortRows({ headers: table.headers, rows }, sortColumn, sortDirection).rows;
    }
    return rows;
  }, [table, filterText, sortColumn, sortDirection]);

  const histogramBins = React.useMemo(() => {
    if (!table || !chartColumn) return [];
    const values = table.rows
      .map((row) => toNumber(row[chartColumn] ?? null))
      .filter((value): value is number => value !== null);
    return histogram(values, 12);
  }, [table, chartColumn]);

  const categoryCounts = React.useMemo(() => {
    if (!table || !groupColumn) return [];
    const counts = new Map<string, number>();
    for (const row of table.rows) {
      const key = String(row[groupColumn] ?? "");
      if (key === "") continue;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 12);
  }, [table, groupColumn]);

  const scatterPoints = React.useMemo(() => {
    if (!table || !scatterX || !scatterY) return [];
    const points: { x: number; y: number }[] = [];
    for (const row of table.rows) {
      const x = toNumber(row[scatterX] ?? null);
      const y = toNumber(row[scatterY] ?? null);
      if (x !== null && y !== null) points.push({ x, y });
    }
    return points;
  }, [table, scatterX, scatterY]);

  const boxGroups = React.useMemo(() => {
    if (!table || !chartColumn || !groupColumn) return [];
    const buckets = new Map<string, number[]>();
    for (const row of table.rows) {
      const value = toNumber(row[chartColumn] ?? null);
      if (value === null) continue;
      const key = String(row[groupColumn] ?? "");
      if (key === "") continue;
      const list = buckets.get(key) ?? [];
      list.push(value);
      buckets.set(key, list);
    }
    return [...buckets.entries()]
      .map(([label, values]) => {
        const summary = boxPlotSummary(values);
        return summary ? { label, ...summary } : null;
      })
      .filter((group): group is NonNullable<typeof group> => group !== null)
      .slice(0, 8);
  }, [table, chartColumn, groupColumn]);

  const correlation = React.useMemo(() => {
    if (!table) return null;
    const columns = numericColumns.slice(0, 10).map((column) => column.name);
    if (columns.length < 2) return null;
    return correlationMatrix(table, columns);
  }, [table, numericColumns]);

  // ─── Cleaning ─────────────────────────────────────────────────────────

  function apply(operation: (current: DataTable) => DataTable, message: string) {
    if (!table) return;
    const next = operation(table);
    setTable(next);
    setNotice(message);
  }

  function exportAs(format: "csv" | "json" | "xlsx" | "zip") {
    if (!table) return;
    const stem = (sourceLabel ?? "dataset").replace(/[^a-zA-Z0-9._-]/g, "_");
    if (format === "csv") {
      downloadBlob(encoder.encode(tableToCsv(table)), `${stem}.csv`, "text/csv;charset=utf-8");
      return;
    }
    if (format === "json") {
      downloadBlob(
        encoder.encode(`${JSON.stringify(table.rows, null, 2)}\n`),
        `${stem}.json`,
        "application/json;charset=utf-8"
      );
      return;
    }
    if (format === "xlsx") {
      downloadBlob(
        tableToXlsx(table),
        `${stem}.xlsx`,
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );
      return;
    }
    const parts = [
      { name: "data.csv", data: encoder.encode(tableToCsv(table)) },
      { name: "data.json", data: encoder.encode(`${JSON.stringify(table.rows, null, 2)}\n`) },
    ];
    downloadBlob(buildStoredZip(parts), `${stem}.zip`, "application/zip");
  }

  const columnProfile = (column: ColumnProfile) => (
    <tr key={column.name} className="border-b border-slate-100 last:border-0">
      <td className="px-3 py-2 text-sm font-medium text-slate-900">{column.name}</td>
      <td className="px-3 py-2 text-sm text-slate-600">{column.kind}</td>
      <td className="px-3 py-2 text-right text-sm text-slate-600">
        {column.count.toLocaleString()}
      </td>
      <td className="px-3 py-2 text-right text-sm text-slate-600">
        {column.missing.toLocaleString()}
      </td>
      <td className="px-3 py-2 text-right text-sm text-slate-600">
        {column.unique.toLocaleString()}
      </td>
      <td className="px-3 py-2 text-right text-sm text-slate-600">
        {column.numeric ? column.numeric.min.toLocaleString() : "None"}
      </td>
      <td className="px-3 py-2 text-right text-sm text-slate-600">
        {column.numeric ? column.numeric.max.toLocaleString() : "None"}
      </td>
      <td className="px-3 py-2 text-right text-sm text-slate-600">
        {column.numeric ? column.numeric.mean.toLocaleString(undefined, { maximumFractionDigits: 3 }) : "None"}
      </td>
      <td className="px-3 py-2 text-right text-sm text-slate-600">
        {column.numeric ? column.numeric.median.toLocaleString(undefined, { maximumFractionDigits: 3 }) : "None"}
      </td>
    </tr>
  );

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <div className="space-y-1.5">
            <label htmlFor="playground-dataset" className="block text-sm font-medium text-slate-700">
              Dataset
            </label>
            <Select
              id="playground-dataset"
              value={selectedId}
              onChange={(event) => {
                setSelectedId(event.target.value);
                void loadDataset(event.target.value);
              }}
            >
              {datasets.length === 0 ? (
                <option value="">No published dataset is available</option>
              ) : null}
              {datasets.map((dataset) => (
                <option key={dataset.id} value={dataset.id}>
                  {dataset.title} · {dataset.source_name}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              onClick={() => void loadDataset(selectedId)}
              disabled={loading || !selectedId}
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              Reload
            </Button>
            <Button variant="outline" onClick={() => fileInput.current?.click()}>
              <FileUp className="h-4 w-4" />
              Open a local file
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept=".csv,.json,.txt"
              className="hidden"
              onChange={handleFile}
            />
          </div>
        </div>

        {error ? (
          <p role="alert" className="mt-3 rounded-md border-l-4 border-rose-500 bg-rose-50 px-3 py-2 text-sm text-rose-800">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p className="mt-3 rounded-md border-l-4 border-emerald-500 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
            {notice}
          </p>
        ) : null}
      </section>

      {table && profile ? (
        <>
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: "Rows", value: profile.rowCount.toLocaleString() },
              { label: "Columns", value: profile.columnCount.toLocaleString() },
              {
                label: "Duplicate rows",
                value: profile.duplicateRows.toLocaleString(),
              },
              {
                label: "Missing cells",
                value: profile.columns
                  .reduce((sum, column) => sum + column.missing, 0)
                  .toLocaleString(),
              },
            ].map((stat) => (
              <div key={stat.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-card">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                  {stat.label}
                </p>
                <p className="mt-1 text-xl font-semibold text-slate-900">{stat.value}</p>
              </div>
            ))}
          </section>

          <Tabs defaultValue="profile">
            <TabsList>
              <TabsTrigger value="profile">Profile</TabsTrigger>
              <TabsTrigger value="charts">Charts</TabsTrigger>
              <TabsTrigger value="clean">Clean</TabsTrigger>
              <TabsTrigger value="data">Data</TabsTrigger>
            </TabsList>

            <TabsContent value="profile" className="mt-4">
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-card">
                <table className="min-w-full text-left">
                  <thead className="border-b border-slate-200 bg-slate-50">
                    <tr>
                      {["Column", "Type", "Values", "Missing", "Unique", "Min", "Max", "Mean", "Median"].map(
                        (heading) => (
                          <th
                            key={heading}
                            className="px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500"
                          >
                            {heading}
                          </th>
                        )
                      )}
                    </tr>
                  </thead>
                  <tbody>{profile.columns.map(columnProfile)}</tbody>
                </table>
              </div>
              <p className="mt-3 text-xs leading-5 text-slate-500">
                These statistics are calculated from the rows loaded above. The mean
                and median use the numeric values found in each column; text columns
                show the number of distinct values instead.
              </p>
            </TabsContent>

            <TabsContent value="charts" className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label htmlFor="chart-column" className="block text-sm font-medium text-slate-700">
                    Numeric column
                  </label>
                  <Select
                    id="chart-column"
                    value={chartColumn}
                    onChange={(event) => setChartColumn(event.target.value)}
                  >
                    {numericColumns.length === 0 ? (
                      <option value="">No numeric column</option>
                    ) : null}
                    {numericColumns.map((column) => (
                      <option key={column.name} value={column.name}>
                        {column.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="group-column" className="block text-sm font-medium text-slate-700">
                    Category column
                  </label>
                  <Select
                    id="group-column"
                    value={groupColumn}
                    onChange={(event) => setGroupColumn(event.target.value)}
                  >
                    {categoricalColumns.length === 0 ? (
                      <option value="">No category column</option>
                    ) : null}
                    {categoricalColumns.map((column) => (
                      <option key={column.name} value={column.name}>
                        {column.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="scatter-x" className="block text-sm font-medium text-slate-700">
                    Scatter: X against Y
                  </label>
                  <div className="flex gap-2">
                    <Select
                      id="scatter-x"
                      value={scatterX}
                      onChange={(event) => setScatterX(event.target.value)}
                    >
                      {numericColumns.map((column) => (
                        <option key={column.name} value={column.name}>
                          {column.name}
                        </option>
                      ))}
                    </Select>
                    <Select
                      aria-label="Y column"
                      value={scatterY}
                      onChange={(event) => setScatterY(event.target.value)}
                    >
                      {numericColumns.map((column) => (
                        <option key={column.name} value={column.name}>
                          {column.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <HistogramChart
                  title={`Distribution of ${chartColumn}`}
                  subtitle={`${histogramBins.reduce((sum, bin) => sum + bin.count, 0).toLocaleString()} values in 12 bins`}
                  bins={histogramBins}
                  xLabel={chartColumn}
                />
                <BarChart
                  title={`Records by ${groupColumn}`}
                  subtitle="Count of rows in each category"
                  data={categoryCounts}
                />
                {categoryCounts.length > 0 ? (
                  <PieChart
                    title={`Share by ${groupColumn}`}
                    subtitle="Each slice is a category's share of the rows"
                    data={categoryCounts}
                  />
                ) : null}
                <ScatterChart
                  title={`${scatterY} against ${scatterX}`}
                  subtitle={`${scatterPoints.length.toLocaleString()} paired values`}
                  points={scatterPoints}
                  xLabel={scatterX}
                  yLabel={scatterY}
                />
                {boxGroups.length > 0 ? (
                  <BoxPlotChart
                    title={`${chartColumn} by ${groupColumn}`}
                    subtitle="Median, quartiles and outliers"
                    groups={boxGroups}
                  />
                ) : null}
                {correlation ? (
                  <div className="lg:col-span-2">
                    <HeatmapChart
                      title="Correlation between numeric columns"
                      subtitle="Pearson correlation, computed from the loaded rows"
                      columns={correlation.columns}
                      matrix={correlation.matrix}
                    />
                  </div>
                ) : null}
              </div>
            </TabsContent>

            <TabsContent value="clean" className="mt-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:p-5">
                <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                  <Wrench className="h-4 w-4 text-emerald-600" />
                  Clean the data
                </h3>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  Each action runs on the rows loaded into the browser and is applied
                  to the export below. Nothing is written back to the published
                  dataset.
                </p>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <label htmlFor="drop-column" className="block text-sm font-medium text-slate-700">
                      Remove a column
                    </label>
                    <div className="flex gap-2">
                      <Select
                        id="drop-column"
                        value=""
                        onChange={(event) => {
                          if (!event.target.value) return;
                          const name = event.target.value;
                          apply(
                            (current) => removeColumn(current, name),
                            `Removed the column “${name}”.`
                          );
                        }}
                      >
                        <option value="">Choose a column</option>
                        {table.headers.map((header) => (
                          <option key={header} value={header}>
                            {header}
                          </option>
                        ))}
                      </Select>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <label htmlFor="fill-column" className="block text-sm font-medium text-slate-700">
                      Fill missing values in a column
                    </label>
                    <div className="flex gap-2">
                      <Select
                        id="fill-column"
                        value={fillColumn}
                        onChange={(event) => setFillColumn(event.target.value)}
                      >
                        <option value="">Choose a column</option>
                        {table.headers.map((header) => (
                          <option key={header} value={header}>
                            {header}
                          </option>
                        ))}
                      </Select>
                      <Input
                        aria-label="Replacement value"
                        placeholder="Value"
                        className="max-w-[120px]"
                        id="fill-value"
                        value={fillValue}
                        onChange={(event) => setFillValue(event.target.value)}
                      />
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        if (!fillColumn) {
                          setError("Choose the column whose missing values should be filled.");
                          return;
                        }
                        setError(null);
                        const replacement =
                          fillValue.trim() === ""
                            ? "Unknown"
                            : toNumber(fillValue.trim()) ?? fillValue.trim();
                        apply(
                          (current) => fillMissing(current, fillColumn, replacement),
                          `Filled missing values in “${fillColumn}”.`
                        );
                      }}
                    >
                      Fill missing
                    </Button>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      apply(
                        (current) => removeDuplicateRows(current),
                        "Removed the duplicate rows."
                      )
                    }
                  >
                    Remove duplicate rows
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      apply(
                        (current) => coerceTypes(current),
                        "Converted numeric text to numbers and trimmed whitespace."
                      )
                    }
                  >
                    Fix data types
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setTable(null);
                      setNotice(null);
                      setSourceLabel(null);
                    }}
                  >
                    Start again
                  </Button>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="data" className="mt-4 space-y-4">
              <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-card">
                <div className="min-w-[200px] flex-1 space-y-1.5">
                  <label htmlFor="filter-rows" className="block text-sm font-medium text-slate-700">
                    Filter rows
                  </label>
                  <Input
                    id="filter-rows"
                    value={filterText}
                    placeholder="Type to match any cell"
                    onChange={(event) => setFilterText(event.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="sort-column" className="block text-sm font-medium text-slate-700">
                    Sort by
                  </label>
                  <Select
                    id="sort-column"
                    value={sortColumn}
                    onChange={(event) => setSortColumn(event.target.value)}
                  >
                    <option value="">Original order</option>
                    {table.headers.map((header) => (
                      <option key={header} value={header}>
                        {header}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="sort-direction" className="block text-sm font-medium text-slate-700">
                    Direction
                  </label>
                  <Select
                    id="sort-direction"
                    value={sortDirection}
                    onChange={(event) =>
                      setSortDirection(event.target.value as "asc" | "desc")
                    }
                  >
                    <option value="asc">Ascending</option>
                    <option value="desc">Descending</option>
                  </Select>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(["csv", "xlsx", "json", "zip"] as const).map((format) => (
                    <Button
                      key={format}
                      size="sm"
                      variant="outline"
                      onClick={() => exportAs(format)}
                    >
                      <Download className="h-3.5 w-3.5" />
                      {format.toUpperCase()}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-card">
                <table className="min-w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50">
                    <tr>
                      {table.headers.map((header) => (
                        <th
                          key={header}
                          className="whitespace-nowrap px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500"
                        >
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRows.slice(0, 200).map((row, index) => (
                      <tr key={index} className="border-b border-slate-100 last:border-0">
                        {table.headers.map((header) => (
                          <td
                            key={header}
                            className="max-w-[240px] truncate px-3 py-2 text-slate-700"
                          >
                            {row[header] === null || row[header] === undefined
                              ? "None"
                              : String(row[header])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-slate-500">
                {visibleRows.length.toLocaleString()} of {table.rows.length.toLocaleString()}{" "}
                rows match. The table shows the first 200.
              </p>
            </TabsContent>
          </Tabs>
        </>
      ) : loading ? (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600 shadow-card">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          Loading the dataset…
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-card">
          <BarChart3 className="mx-auto h-8 w-8 text-emerald-600" />
          <p className="mt-3 text-sm leading-6 text-slate-600">
            {datasets.length === 0
              ? "No published dataset with a file is available yet. Open a local CSV or JSON file to start."
              : "Choose a dataset above, or open a local CSV or JSON file, to begin."}
          </p>
          <p className="mt-1 flex items-center justify-center gap-1.5 text-xs text-slate-500">
            <Sparkles className="h-3.5 w-3.5" />
            Statistics here are computed from the real rows.
          </p>
        </div>
      )}
    </div>
  );
}
