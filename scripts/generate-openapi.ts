import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import prettier from 'prettier';

import { buildOpenApiDocument } from '../src/modules/docs/openapi/build-openapi.js';

const PROJECT_ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUTPUT_PATH = resolve(PROJECT_ROOT, 'docs/openapi.json');

function normalizePath(value: string): string {
  const segments = value.split('/').filter(Boolean);
  return `/${segments.join('/')}`;
}

async function generateOpenApiSpec(): Promise<void> {
  const baseUrl = process.env.BASE_URL ?? '/api';
  const apiVersion = process.env.API_VERSION ?? 'v1';
  const basePath = normalizePath(`${baseUrl}/${apiVersion}`);

  const document = buildOpenApiDocument({ basePath });
  const prettierConfig = (await prettier.resolveConfig(OUTPUT_PATH)) ?? {};
  const formattedDocument = await prettier.format(JSON.stringify(document), {
    ...prettierConfig,
    parser: 'json',
  });

  await mkdir(dirname(OUTPUT_PATH), { recursive: true });
  await writeFile(OUTPUT_PATH, formattedDocument, 'utf8');

  process.stdout.write(`OpenAPI spec written to ${OUTPUT_PATH}\n`);
}

generateOpenApiSpec().catch((error: unknown) => {
  process.stderr.write(`Failed to generate OpenAPI spec: ${String(error)}\n`);
  process.exitCode = 1;
});
