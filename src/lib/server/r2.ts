import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export function getR2Config() {
  const accountId = (process.env.R2_ACCOUNT_ID || process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const bucketName = (process.env.R2_BUCKET_NAME || '').trim();
  const endpoint =
    (process.env.R2_ENDPOINT || '').trim() ||
    (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : '');
  const publicUrl = (process.env.R2_PUBLIC_URL || '').trim().replace(/\/+$/, '');

  return { accountId, accessKeyId, secretAccessKey, bucketName, endpoint, publicUrl };
}

export function isR2Configured(): boolean {
  const cfg = getR2Config();
  return Boolean(cfg.endpoint && cfg.accessKeyId && cfg.secretAccessKey && cfg.bucketName);
}

const globalForR2 = globalThis as typeof globalThis & {
  __noappmusicR2Client?: S3Client;
  __noappmusicR2Key?: string;
};

function getR2Client(): S3Client {
  const cfg = getR2Config();
  if (!cfg.endpoint || !cfg.accessKeyId || !cfg.secretAccessKey || !cfg.bucketName) {
    throw new Error(
      'Cloudflare R2 is not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_BUCKET_NAME in .env.'
    );
  }
  const cacheKey = `${cfg.endpoint}|${cfg.accessKeyId}|${cfg.bucketName}`;
  if (!globalForR2.__noappmusicR2Client || globalForR2.__noappmusicR2Key !== cacheKey) {
    globalForR2.__noappmusicR2Client = new S3Client({
      region: 'auto',
      endpoint: cfg.endpoint,
      credentials: {
        accessKeyId: cfg.accessKeyId,
        secretAccessKey: cfg.secretAccessKey
      }
    });
    globalForR2.__noappmusicR2Key = cacheKey;
  }
  return globalForR2.__noappmusicR2Client;
}

const MIME_TO_EXT: Record<string, string> = {
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/flac': 'flac',
  'audio/x-flac': 'flac',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/ogg': 'ogg',
  'audio/opus': 'opus',
  'audio/aac': 'aac',
  'audio/webm': 'webm'
};

export function extFromMimeOrName(mimeType: string, fileName = ''): string {
  const fromMime = MIME_TO_EXT[mimeType.toLowerCase()];
  if (fromMime) return fromMime;
  const match = /\.([a-zA-Z0-9]{2,5})$/.exec(fileName);
  if (match) return match[1].toLowerCase();
  return 'mp3';
}

export async function uploadToR2(
  key: string,
  body: Buffer | Uint8Array,
  contentType: string
): Promise<void> {
  const client = getR2Client();
  const { bucketName } = getR2Config();
  await client.send(
    new PutObjectCommand({
      Bucket: bucketName,
      Key: key,
      Body: body,
      ContentType: contentType || 'audio/mpeg'
    })
  );
}

export async function getR2ObjectResponse(
  key: string,
  rangeHeader: string | null,
  fallbackMime = 'audio/mpeg'
): Promise<Response> {
  const client = getR2Client();
  const { bucketName } = getR2Config();
  const output = await client.send(
    new GetObjectCommand({
      Bucket: bucketName,
      Key: key,
      Range: rangeHeader || undefined
    })
  );

  const headers = new Headers();
  headers.set('Content-Type', output.ContentType || fallbackMime);
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Cache-Control', 'private, max-age=3600');
  if (typeof output.ContentLength === 'number') {
    headers.set('Content-Length', String(output.ContentLength));
  }
  if (output.ContentRange) {
    headers.set('Content-Range', output.ContentRange);
  }

  const webStream = output.Body?.transformToWebStream();
  return new Response(webStream || null, {
    status: output.ContentRange ? 206 : 200,
    headers
  });
}

export async function getR2SignedStreamUrl(key: string, expiresInSec = 3600): Promise<string> {
  const cfg = getR2Config();
  if (cfg.publicUrl) return `${cfg.publicUrl}/${key}`;
  const client = getR2Client();
  return getSignedUrl(
    client,
    new GetObjectCommand({ Bucket: cfg.bucketName, Key: key }),
    { expiresIn: expiresInSec }
  );
}

export async function deleteFromR2(key: string): Promise<void> {
  const client = getR2Client();
  const { bucketName } = getR2Config();
  await client.send(new DeleteObjectCommand({ Bucket: bucketName, Key: key }));
}

export function r2NotConfiguredResponse(): Response {
  return Response.json(
    {
      ok: false,
      code: 'R2_NOT_CONFIGURED',
      error:
        'Cloudflare R2 credentials are missing. Add R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_BUCKET_NAME to your .env.'
    },
    { status: 503 }
  );
}
