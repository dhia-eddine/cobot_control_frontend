// Lets Node run the TypeScript in src directly: strips the types and resolves "@/..." and imports without extension.
import { register } from "node:module";

register("data:text/javascript," + encodeURIComponent(`
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
const src = ${JSON.stringify(new URL("../src/", import.meta.url).href)};
export async function resolve(specifier, context, next) {
  const local = specifier.startsWith("@/") ? src + specifier.slice(2) : /^\\.\\.?\\//.test(specifier) ? specifier : null;
  if (local) {
    const base = new URL(local, context.parentURL);
    for (const end of ["", ".ts", ".tsx", "/index.ts"]) {
      const url = new URL(base.href + end);
      if (/\\.\\w+$/.test(url.pathname) && existsSync(fileURLToPath(url))) return next(url.href, context);
    }
  }
  return next(specifier, context);
}`));
