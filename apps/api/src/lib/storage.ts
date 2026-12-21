import { randomUUID } from 'node:crypto';
import {
  DeleteObjectCommand,
  HeadObjectCommand,
  NotFound,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { TRPCError } from '@trpc/server';
import { env } from '../env.js';

const MB = 1024 * 1024;

// Accepted creator media, by content type, once compressed on the phone (T-942 cost study).
export const MEDIA_LIMITS: Record<string, { ext: string; maxBytes: number }> = {
  'image/jpeg': { ext: 'jpg', maxBytes: 5 * MB },
  'image/png': { ext: 'png', maxBytes: 5 * MB },
  'image/webp': { ext: 'webp', maxBytes: 5 * MB },
  'image/heic': { ext: 'heic', maxBytes: 5 * MB },
  'video/mp4': { ext: 'mp4', maxBytes: 25 * MB },
  'video/quicktime': { ext: 'mov', maxBytes: 25 * MB },
};

const UPLOAD_URL_TTL_SECONDS = 600;

export function validateMedia(contentType: string, contentLength: number) {
  const limit = MEDIA_LIMITS[contentType];
  if (!limit) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Ce format de fichier n’est pas accepté.',
    });
  }
  if (!Number.isInteger(contentLength) || contentLength <= 0 || contentLength > limit.maxBytes) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `Le fichier doit faire au plus ${limit.maxBytes / MB} Mo.`,
    });
  }
  return limit;
}

export function buildMediaKey(userId: string, ext: string) {
  return `creators/${userId}/${randomUUID()}.${ext}`;
}

let client: { s3: S3Client; bucket: string; publicUrl: string } | undefined;

function storage() {
  if (client) return client;
  const { S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, MEDIA_PUBLIC_URL } = env;
  if (
    !S3_ENDPOINT ||
    !S3_BUCKET ||
    !S3_ACCESS_KEY_ID ||
    !S3_SECRET_ACCESS_KEY ||
    !MEDIA_PUBLIC_URL
  ) {
    throw new TRPCError({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Le stockage des médias n’est pas configuré (variables S3_* / MEDIA_PUBLIC_URL).',
    });
  }
  client = {
    s3: new S3Client({
      region: 'auto',
      endpoint: S3_ENDPOINT,
      forcePathStyle: true,
      credentials: { accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY },
      // The SDK's default CRC32 checksum would be signed for an empty body and break the upload.
      requestChecksumCalculation: 'WHEN_REQUIRED',
    }),
    bucket: S3_BUCKET,
    publicUrl: MEDIA_PUBLIC_URL.replace(/\/$/, ''),
  };
  return client;
}

/**
 * Signs a PUT the client sends straight to the bucket. Content type and length are signed
 * headers, so the bucket rejects any other type or size.
 */
export async function presignPut(userId: string, contentType: string, contentLength: number) {
  const { ext } = validateMedia(contentType, contentLength);
  const { s3, bucket, publicUrl } = storage();
  const key = buildMediaKey(userId, ext);
  const uploadUrl = await getSignedUrl(
    s3,
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      ContentType: contentType,
      ContentLength: contentLength,
    }),
    {
      expiresIn: UPLOAD_URL_TTL_SECONDS,
      signableHeaders: new Set(['content-type', 'content-length']),
    },
  );
  return { key, uploadUrl, publicUrl: `${publicUrl}/${key}` };
}

/** Public URL of an object, on the bucket's public domain. */
export function mediaUrl(key: string) {
  return `${storage().publicUrl}/${key}`;
}

/** Size in bytes of an uploaded object, or null when it is not there. */
export async function headObject(key: string) {
  const { s3, bucket } = storage();
  try {
    const head = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return head.ContentLength ?? null;
  } catch (err) {
    if (err instanceof NotFound) return null;
    throw err;
  }
}

export async function deleteObject(key: string) {
  const { s3, bucket } = storage();
  await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}
