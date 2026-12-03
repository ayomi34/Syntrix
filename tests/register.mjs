/**
 * Registers the `@/` alias loader for the test runner.
 *
 * Used through `node --import ./tests/register.mjs --test tests/`.
 */
import { register } from "node:module";
import { pathToFileURL } from "node:url";

register("./alias-loader.mjs", pathToFileURL(`${import.meta.dirname}/`));
