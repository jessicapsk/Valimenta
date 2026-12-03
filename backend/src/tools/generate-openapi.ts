import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildApp } from '../app.js';

const currentDir = dirname(fileURLToPath(import.meta.url));
const outputPath = resolve(currentDir, '../../../docs/openapi.json');

async function generateOpenApiDocument(): Promise<void> {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL =
    process.env.DATABASE_URL ??
    'postgresql://valimenta:valimenta_dev_pass@localhost:5432/valimenta_db?schema=public';
  process.env.JWT_SECRET = process.env.JWT_SECRET ?? 'openapi-generation-secret-min-16-chars';

  const app = await buildApp();
  await app.ready();

  try {
    const document = app.swagger();
    await mkdir(dirname(outputPath), { recursive: true });
    await writeFile(outputPath, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
    process.stdout.write(`Documento OpenAPI gerado em ${outputPath}\n`);
  } finally {
    await app.close();
  }
}

generateOpenApiDocument().catch((error: unknown) => {
  process.stderr.write(`Falha ao gerar o documento OpenAPI: ${String(error)}\n`);
  process.exitCode = 1;
});
