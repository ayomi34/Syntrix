import type { Metadata } from "next";
import Link from "next/link";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = {
  title: "Dataset API",
  description:
    "Programmatic access to the SYNTRIX dataset catalogue: endpoints, authentication, rate limits and response shapes.",
};

export const dynamic = "force-dynamic";

const BASE_URL = "https://syntrix-beta.vercel.app";

type Endpoint = {
  method: string;
  path: string;
  summary: string;
  detail: string;
  query?: { name: string; description: string }[];
};

const ENDPOINTS: Endpoint[] = [
  {
    method: "GET",
    path: "/api/v1/datasets",
    summary: "List published datasets",
    detail:
      "Returns the published, public catalogue. Supports free text search over the title, description and source, and filtering by category, tag and format.",
    query: [
      { name: "q", description: "Free text search term." },
      { name: "category", description: "Category key, e.g. economy_finance." },
      { name: "tag", description: "A single tag attached to the dataset." },
      { name: "format", description: "CSV, JSON, XLSX and so on." },
      { name: "order", description: "newest, updated or downloads." },
      { name: "page", description: "Page number, starting at 1." },
      { name: "limit", description: "Rows per page, 1 to 100." },
    ],
  },
  {
    method: "GET",
    path: "/api/v1/datasets/{id}",
    summary: "Read one dataset",
    detail:
      "The full metadata record: description, source, licence, methodology, data quality, coverage, columns, tags, contributors and version history.",
  },
  {
    method: "GET",
    path: "/api/v1/datasets/{id}/download",
    summary: "Download the dataset",
    detail:
      "Streams the dataset as CSV, JSON, XLSX or ZIP. A catalogue entry has no file on SYNTRIX and answers with the publisher's own location instead.",
    query: [
      { name: "format", description: "csv (default), json, xlsx or zip." },
    ],
  },
  {
    method: "GET",
    path: "/api/v1/datasets/{id}/versions",
    summary: "Read the version history",
    detail:
      "Every published version of the dataset with its size, row count and the note that accompanied it. Add ?version=3 for one version.",
  },
  {
    method: "GET",
    path: "/api/v1/me",
    summary: "Read the key and its usage",
    detail:
      "The key's identity, the requests it has made, its error count and its average response time.",
  },
];

function EndpointCard({ endpoint }: { endpoint: Endpoint }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={endpoint.method === "GET" ? "info" : "default"}>{endpoint.method}</Badge>
        <code className="font-mono text-sm text-slate-900">{endpoint.path}</code>
      </div>
      <h3 className="mt-3 text-base font-semibold text-slate-900">{endpoint.summary}</h3>
      <p className="mt-1.5 text-sm leading-6 text-slate-600">{endpoint.detail}</p>
      {endpoint.query ? (
        <dl className="mt-4 space-y-2 border-t border-slate-100 pt-3">
          {endpoint.query.map((parameter) => (
            <div key={parameter.name} className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
              <dt className="shrink-0 font-mono text-xs text-slate-700 sm:w-32">{parameter.name}</dt>
              <dd className="text-xs leading-5 text-slate-500">{parameter.description}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </section>
  );
}

export default function ApiDocsPage() {
  return (
    <>
      <PageHeader
        title="SYNTRIX dataset API"
        description="Read and download published SYNTRIX datasets from your own applications, notebooks and pipelines."
      />

      <Container className="py-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_280px]">
          <div className="space-y-6">
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
              <h2 className="text-base font-semibold text-slate-900">Authentication</h2>
              <p className="mt-1.5 text-sm leading-6 text-slate-600">
                Every endpoint needs a key, sent as a bearer token. Keys are
                created in your account settings and shown once. SYNTRIX stores
                only a SHA 256 hash of the key, so it cannot be recovered. A
                lost key must be replaced.
              </p>
              <pre className="mt-4 overflow-x-auto rounded-lg bg-slate-900 px-4 py-3 font-mono text-xs text-emerald-200">
{`curl ${BASE_URL}/api/v1/datasets \\
  -H "Authorization: Bearer sk_live_..." \\
  -H "Accept: application/json"`}
              </pre>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
              <h2 className="text-base font-semibold text-slate-900">Endpoints</h2>
              <div className="mt-4 space-y-4">
                {ENDPOINTS.map((endpoint) => (
                  <EndpointCard key={endpoint.path} endpoint={endpoint} />
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
              <h2 className="text-base font-semibold text-slate-900">Response shape</h2>
              <p className="mt-1.5 text-sm leading-6 text-slate-600">
                A successful response carries <code className="font-mono text-xs">ok: true</code>,
                the payload under <code className="font-mono text-xs">data</code> and paging
                information under <code className="font-mono text-xs">meta</code>. A failure
                carries <code className="font-mono text-xs">ok: false</code> and an{" "}
                <code className="font-mono text-xs">error</code> object with a code and a
                message.
              </p>
              <pre className="mt-4 overflow-x-auto rounded-lg bg-slate-900 px-4 py-3 font-mono text-xs text-emerald-200">
{`{
  "ok": true,
  "data": [ { "id": "...", "title": "..." } ],
  "meta": { "page": 1, "limit": 20, "returned": 20, "total": 28 }
}`}
              </pre>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
              <h2 className="text-base font-semibold text-slate-900">Limits</h2>
              <dl className="mt-3 space-y-3 text-sm leading-6 text-slate-600">
                <div>
                  <dt className="font-medium text-slate-900">120 requests per minute</dt>
                  <dd>
                    Per key. Exceeding it returns <code className="font-mono text-xs">429</code>{" "}
                    with a <code className="font-mono text-xs">Retry-After</code> header.
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-900">10,000 requests per day</dt>
                  <dd>Per key, counted in UTC and reported by the usage endpoint.</dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-900">Published material only</dt>
                  <dd>
                    The API returns datasets that are approved and public. A key also
                    reaches its owner&apos;s own unpublished datasets, and nothing else.
                  </dd>
                </div>
              </dl>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
              <h2 className="text-base font-semibold text-slate-900">Errors</h2>
              <ul className="mt-3 space-y-2 text-sm leading-6 text-slate-600">
                <li>
                  <code className="font-mono text-xs">401</code>: the key is missing,
                  unknown, expired or revoked.
                </li>
                <li>
                  <code className="font-mono text-xs">403</code>: the key does not carry
                  the scope the endpoint needs.
                </li>
                <li>
                  <code className="font-mono text-xs">404</code>: no such dataset, or it is
                  not published.
                </li>
                <li>
                  <code className="font-mono text-xs">429</code>: the rate limit or the daily
                  quota was reached.
                </li>
              </ul>
            </section>
          </div>

          <aside className="space-y-4 lg:sticky lg:top-[4.5rem] lg:self-start">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
              <h2 className="text-sm font-semibold text-slate-900">Get a key</h2>
              <p className="mt-1.5 text-sm leading-6 text-slate-600">
                Create a key in your account settings. It is shown once.
              </p>
              <Link
                href="/dashboard/settings/api"
                className="mt-3 inline-flex items-center rounded-md bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700"
              >
                API key settings
              </Link>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
              <h2 className="text-sm font-semibold text-slate-900">The catalogue</h2>
              <p className="mt-1.5 text-sm leading-6 text-slate-600">
                Browse the same datasets in the browser, with previews and
                documentation.
              </p>
              <Link
                href="/datasets"
                className="mt-3 inline-flex items-center rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
              >
                Dataset repository
              </Link>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-card">
              <h2 className="text-sm font-semibold text-slate-900">Playground</h2>
              <p className="mt-1.5 text-sm leading-6 text-slate-600">
                Open a dataset, inspect it and export a cleaned copy without
                writing any code.
              </p>
              <Link
                href="/playground"
                className="mt-3 inline-flex items-center rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
              >
                Dataset Playground
              </Link>
            </div>
          </aside>
        </div>
      </Container>
    </>
  );
}
