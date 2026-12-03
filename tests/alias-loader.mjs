/**
 * Resolves the project's `@/` path alias for the test runner.
 *
 * Next.js maps `@/*` to `src/*` through `tsconfig.json`, but Node's own
 * resolver does not read that file. This hook applies the same mapping so
 * the tests import exactly the modules the application imports, with no
 * duplicated copies.
 */
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve as resolvePath } from "node:path";

const projectRoot = resolvePath(dirname(fileURLToPath(import.meta.url)), "..");

const CANDIDATE_SUFFIXES = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"];

export function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    const base = resolvePath(projectRoot, "src", specifier.slice(2));

    for (const suffix of CANDIDATE_SUFFIXES) {
      const candidate = `${base}${suffix}`;
      if (existsSync(candidate)) {
        return nextResolve(pathToFileURL(candidate).href, context);
      }
    }
  }

  return nextResolve(specifier, context);
}
