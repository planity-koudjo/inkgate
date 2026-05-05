import { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import type { Readable } from 'node:stream';
import { DEFAULT_ACCESS_TYPE, DEFAULT_MIN_TIER } from './access';
import type { AccessType } from './access';

function getClient(): S3Client {
    return new S3Client({
        region: 'auto',
        endpoint: process.env.R2_ENDPOINT ?? '',
        credentials: {
            accessKeyId: process.env.R2_ACCESS_KEY_ID ?? '',
            secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? '',
        },
    });
}

const BUCKET = () => process.env.R2_BUCKET_NAME ?? 'platform-files';

export interface FileMetadata {
    minTier: string;
    accessType: AccessType;
    description: string;
    originalName: string;
}

export async function uploadToR2(
    fileId: string,
    buffer: Buffer,
    metadata: FileMetadata,
): Promise<void> {
    const client = getClient();
    await client.send(new PutObjectCommand({
        Bucket: BUCKET(),
        Key: `downloads/${fileId}.pdf`,
        Body: buffer,
        ContentType: 'application/pdf',
        Metadata: {
            'min-tier': metadata.minTier,
            'access-type': metadata.accessType,
            'description': metadata.description,
            'original-name': metadata.originalName,
        },
    }));
}

export async function getFileMetadata(fileId: string): Promise<FileMetadata | null> {
    const client = getClient();
    try {
        const res = await client.send(new HeadObjectCommand({
            Bucket: BUCKET(),
            Key: `downloads/${fileId}.pdf`,
        }));
        const m = res.Metadata ?? {};
        return {
            minTier: m['min-tier'] ?? DEFAULT_MIN_TIER,
            accessType: (m['access-type'] ?? DEFAULT_ACCESS_TYPE) as AccessType,
            description: m['description'] ?? '',
            originalName: m['original-name'] ?? `${fileId}.pdf`,
        };
    } catch (err: unknown) {
        // 404 = object does not exist → return null (caller shows 404)
        // Any other status (403, 5xx, network) → re-throw so caller returns 503
        const status = (err as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
        if (status === 404) return null;
        throw err;
    }
}

function toBuffer(chunk: unknown): Buffer {
    if (Buffer.isBuffer(chunk)) return chunk;
    if (typeof chunk === 'string') return Buffer.from(chunk, 'binary');
    return Buffer.from(chunk as Uint8Array);
}

export async function streamFromR2(fileId: string): Promise<Uint8Array> {
    const client = getClient();
    const res = await client.send(new GetObjectCommand({
        Bucket: BUCKET(),
        Key: `downloads/${fileId}.pdf`,
    }));

    const stream = res.Body as Readable;
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
        chunks.push(toBuffer(chunk));
    }
    return Buffer.concat(chunks);
}
