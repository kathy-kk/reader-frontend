// src/lambda/staticSiteHandler.ts
//
// Serves the built frontend (frontend/dist, copied alongside this handler at
// bundle time — see FrontendHostingStack's afterBundling hook) directly out
// of the Lambda's own deployment package. Stands in for S3 + CloudFront:
// API Gateway's default execute-api domain is TLS-terminated by AWS already,
// which is all getUserMedia (camera access) actually needs — a secure
// context, not a CDN.
import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const PUBLIC_DIR = join(__dirname, 'public');

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

const BINARY_EXTENSIONS = new Set(['.png', '.ico', '.woff', '.woff2', '.jpg', '.jpeg']);

export const handler = async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
  const requestPath = event.rawPath === '/' ? '/index.html' : event.rawPath;
  const resolvedPath = normalize(join(PUBLIC_DIR, requestPath));

  // Reject path traversal, and fall back to index.html for anything that
  // doesn't exist on disk — client-side routes and hard refreshes both need
  // to resolve to the SPA shell.
  const filePath = resolvedPath.startsWith(PUBLIC_DIR) && existsSync(resolvedPath) && !isDirectory(resolvedPath)
    ? resolvedPath
    : join(PUBLIC_DIR, 'index.html');

  const ext = extname(filePath);
  const contentType = CONTENT_TYPES[ext] ?? 'application/octet-stream';
  const isBinary = BINARY_EXTENSIONS.has(ext);
  const fileBuffer = readFileSync(filePath);

  return {
    statusCode: 200,
    headers: {
      'Content-Type': contentType,
      // index.html must always be revalidated (it references hashed asset
      // filenames); everything else is content-hashed by Vite, so it's safe
      // to cache indefinitely.
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
    },
    body: isBinary ? fileBuffer.toString('base64') : fileBuffer.toString('utf-8'),
    isBase64Encoded: isBinary,
  };
};

function isDirectory(path: string): boolean {
  try {
    return require('node:fs').statSync(path).isDirectory();
  } catch {
    return false;
  }
}
