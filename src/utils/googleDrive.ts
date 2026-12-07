export type DriveCategoryFilter = 'all' | 'services' | 'songs' | 'media';

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  iconLink?: string;
  parents?: string[];
}

export class DriveUnauthorizedError extends Error {
  constructor(message = 'Google Drive session expired. Please sign in again.') {
    super(message);
    this.name = 'DriveUnauthorizedError';
  }
}

export function escapeDriveQuery(raw: string): string {
  return raw.replace(/\\/g, '\\\\').replace(/'/g, "\\'").trim();
}

export function categorizeDriveFile(
  file: Pick<DriveFileItem, 'name' | 'mimeType'>
): 'folder' | 'service' | 'song' | 'media' | 'other' {
  if (file.mimeType === 'application/vnd.google-apps.folder') return 'folder';
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.priestpresent.json') || lower.endsWith('.json') || file.mimeType === 'application/json') {
    return 'service';
  }
  if (
    lower.endsWith('.cho') ||
    lower.endsWith('.chordpro') ||
    lower.endsWith('.chopro') ||
    lower.endsWith('.usr') ||
    lower.endsWith('.xml') ||
    lower.endsWith('.txt') ||
    file.mimeType === 'application/vnd.google-apps.document'
  ) {
    return 'song';
  }
  if (
    file.mimeType.startsWith('image/') ||
    file.mimeType.startsWith('video/') ||
    lower.endsWith('.png') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.webp') ||
    lower.endsWith('.gif') ||
    lower.endsWith('.mp4') ||
    lower.endsWith('.webm')
  ) {
    return 'media';
  }
  return 'other';
}

export function buildDriveListQuery(
  filter: DriveCategoryFilter,
  searchQuery: string,
  folderId?: string | null
): string {
  const clauses: string[] = ['trashed = false'];
  if (folderId) {
    clauses.push(`'${escapeDriveQuery(folderId)}' in parents`);
  }
  if (searchQuery.trim()) {
    clauses.push(`name contains '${escapeDriveQuery(searchQuery)}'`);
  }
  if (filter === 'services') {
    clauses.push(`(mimeType = 'application/json' or name contains '.json')`);
  } else if (filter === 'songs') {
    clauses.push(
      `(mimeType = 'text/plain' or mimeType = 'application/xml' or mimeType = 'text/xml' or mimeType = 'application/vnd.google-apps.document' or name contains '.cho' or name contains '.chordpro' or name contains '.txt' or name contains '.xml' or name contains '.usr')`
    );
  } else if (filter === 'media') {
    clauses.push(
      `(mimeType contains 'image/' or mimeType contains 'video/')`
    );
  }
  return clauses.join(' and ');
}

async function assertDriveOk(res: Response): Promise<Response> {
  if (res.status === 401) {
    throw new DriveUnauthorizedError();
  }
  if (!res.ok) {
    let detail = `Google Drive error (${res.status})`;
    try {
      const errJson = (await res.json()) as { error?: { message?: string } };
      if (errJson.error?.message) detail = errJson.error.message;
    } catch {
      // ignore parse failure
    }
    throw new Error(detail);
  }
  return res;
}

export async function listDriveFiles(
  accessToken: string,
  options: {
    filter?: DriveCategoryFilter;
    searchQuery?: string;
    folderId?: string | null;
    pageSize?: number;
  } = {}
): Promise<DriveFileItem[]> {
  const q = buildDriveListQuery(
    options.filter ?? 'all',
    options.searchQuery ?? '',
    options.folderId
  );
  const url = new URL('https://www.googleapis.com/drive/v3/files');
  url.searchParams.set('q', q);
  url.searchParams.set('orderBy', 'modifiedTime desc');
  url.searchParams.set('pageSize', String(options.pageSize ?? 30));
  url.searchParams.set(
    'fields',
    'files(id,name,mimeType,size,modifiedTime,webViewLink,iconLink,parents)'
  );
  url.searchParams.set('supportsAllDrives', 'true');
  url.searchParams.set('includeItemsFromAllDrives', 'true');

  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  await assertDriveOk(res);
  const data = (await res.json()) as { files?: DriveFileItem[] };
  return data.files ?? [];
}

export async function ensurePriestPresentFolder(
  accessToken: string
): Promise<DriveFileItem> {
  const q = `name = 'PriestPresent Services' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const url = new URL('https://www.googleapis.com/drive/v3/files');
  url.searchParams.set('q', q);
  url.searchParams.set('pageSize', '1');
  url.searchParams.set('fields', 'files(id,name,mimeType,modifiedTime)');

  const findRes = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  await assertDriveOk(findRes);
  const found = (await findRes.json()) as { files?: DriveFileItem[] };
  if (found.files && found.files.length > 0) {
    return found.files[0];
  }

  const createRes = await fetch('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: 'PriestPresent Services',
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  await assertDriveOk(createRes);
  return (await createRes.json()) as DriveFileItem;
}

export async function downloadDriveTextFile(
  accessToken: string,
  file: Pick<DriveFileItem, 'id' | 'mimeType'>
): Promise<string> {
  const isGoogleDoc = file.mimeType === 'application/vnd.google-apps.document';
  const endpoint = isGoogleDoc
    ? `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=text%2Fplain`
    : `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`;

  const res = await fetch(endpoint, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  await assertDriveOk(res);
  return res.text();
}

export async function downloadDriveMediaBlob(
  accessToken: string,
  fileId: string
): Promise<Blob> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  await assertDriveOk(res);
  return res.blob();
}

export function buildMultipartBody(
  metadata: Record<string, unknown>,
  content: string,
  contentType: string,
  boundary: string
): string {
  return (
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${contentType}; charset=UTF-8\r\n\r\n` +
    `${content}\r\n` +
    `--${boundary}--`
  );
}

export async function uploadJsonToDrive(
  accessToken: string,
  options: {
    fileName: string;
    jsonData: unknown;
    folderId?: string;
    existingFileId?: string;
  }
): Promise<DriveFileItem> {
  const boundary = `priestpresent_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;
  const metadata: Record<string, unknown> = {
    name: options.fileName,
    mimeType: 'application/json',
  };
  if (!options.existingFileId && options.folderId) {
    metadata.parents = [options.folderId];
  }

  const body = buildMultipartBody(
    metadata,
    JSON.stringify(options.jsonData, null, 2),
    'application/json',
    boundary
  );

  const url = options.existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(
        options.existingFileId
      )}?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink`;

  const res = await fetch(url, {
    method: options.existingFileId ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });
  await assertDriveOk(res);
  return (await res.json()) as DriveFileItem;
}

export async function trashDriveFile(
  accessToken: string,
  fileId: string
): Promise<void> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ trashed: true }),
    }
  );
  await assertDriveOk(res);
}
