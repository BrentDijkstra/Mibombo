export class DriveAuthError extends Error {
  constructor(message = 'Je Google Drive-koppeling is verlopen. Probeer het opnieuw.') {
    super(message);
    this.name = 'DriveAuthError';
  }
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(1).replace('.', ',')} GB`;
  if (mb >= 10) return `${Math.round(mb)} MB`;
  return `${mb.toFixed(1).replace('.', ',')} MB`;
}

export function formatDurationSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Safely extracts duration and a compact JPEG poster thumbnail straight from a local video file.
 * Always resolves gracefully even if the browser cannot decode a specific codec (e.g. HEVC).
 */
export async function captureVideoMeta(
  file: File,
): Promise<{ thumbnailUrl: string; durationLabel: string }> {
  return new Promise((resolve) => {
    let settled = false;
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';

    const finish = (thumbnailUrl: string, durationSeconds: number) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.pause();
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(objectUrl);
      resolve({
        thumbnailUrl,
        durationLabel: formatDurationSeconds(durationSeconds),
      });
    };

    const timer = window.setTimeout(() => finish('', video.duration || 0), 5000);

    video.onerror = () => finish('', 0);

    video.onloadedmetadata = () => {
      const dur = Number.isFinite(video.duration) ? video.duration : 0;
      const targetTime = dur > 1 ? Math.min(1.5, dur * 0.1) : 0;
      try {
        video.currentTime = targetTime;
      } catch {
        finish('', dur);
      }
    };

    video.onseeked = () => {
      const dur = Number.isFinite(video.duration) ? video.duration : 0;
      try {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        if (!vw || !vh) {
          finish('', dur);
          return;
        }
        const maxW = 480;
        const scale = Math.min(1, maxW / vw);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(vw * scale));
        canvas.height = Math.max(1, Math.round(vh * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish('', dur);
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        let dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        if (dataUrl.length > 90_000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.55);
        }
        canvas.width = 1;
        canvas.height = 1;
        finish(dataUrl.length <= 120_000 ? dataUrl : '', dur);
      } catch {
        finish('', dur);
      }
    };

    video.src = objectUrl;
  });
}

async function getOrCreateAppFolder(accessToken: string): Promise<string> {
  const query = encodeURIComponent(
    "mimeType='application/vnd.google-apps.folder' and name='Mibombo Connect' and trashed=false",
  );
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)&pageSize=1`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );

  if (searchRes.status === 401) throw new DriveAuthError();
  if (searchRes.ok) {
    const json = (await searchRes.json()) as { files?: Array<{ id: string }> };
    if (json.files?.[0]?.id) {
      return json.files[0].id;
    }
  }

  const createRes = await fetch('https://www.googleapis.com/drive/v3/files?fields=id', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: 'Mibombo Connect',
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });

  if (createRes.status === 401) throw new DriveAuthError();
  if (!createRes.ok) {
    throw new Error('Kon de Mibombo Connect-map in Google Drive niet aanmaken.');
  }
  const created = (await createRes.json()) as { id: string };
  return created.id;
}

async function shareFileAnyoneReader(accessToken: string, fileId: string): Promise<void> {
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}/permissions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      role: 'reader',
      type: 'anyone',
    }),
  });
  if (res.status === 401) throw new DriveAuthError();
  if (!res.ok) {
    throw new Error(
      'Het filmpje staat in je Google Drive, maar kon niet automatisch worden gedeeld met de groep. Zet het bestand in Drive op "Iedereen met de link kan bekijken".',
    );
  }
}

export interface UploadedDriveVideo {
  fileId: string;
  viewUrl: string;
  embedUrl: string;
}

/**
 * Direct resumable browser-to-Google-Drive video upload.
 * Handles short clips and long 15+ min HD videos (hundreds of MB to multi-GB) with live progress.
 */
export async function uploadVideoToGoogleDrive(params: {
  file: File;
  accessToken: string;
  onProgress?: (percent: number, loadedBytes: number, totalBytes: number) => void;
  signal?: AbortSignal;
}): Promise<UploadedDriveVideo> {
  const { file, accessToken, onProgress, signal } = params;
  const folderId = await getOrCreateAppFolder(accessToken);

  const mimeType = file.type || 'video/mp4';
  const safeName = file.name?.trim() || `mibombo-video-${Date.now()}.mp4`;

  // 1) Start resumable upload session
  const initRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': mimeType,
        'X-Upload-Content-Length': String(file.size),
      },
      body: JSON.stringify({
        name: safeName,
        parents: [folderId],
      }),
      signal,
    },
  );

  if (initRes.status === 401) throw new DriveAuthError();
  if (!initRes.ok) {
    const errText = await initRes.text().catch(() => '');
    throw new Error(
      errText.includes('storageQuotaExceeded')
        ? 'Je Google Drive-opslag (15 GB gratis) zit vol. Maak eerst wat ruimte vrij in Drive.'
        : 'Kon het uploaden naar Google Drive niet starten. Probeer het opnieuw.',
    );
  }

  const uploadUrl = initRes.headers.get('Location');
  if (!uploadUrl) {
    throw new Error('Google Drive gaf geen uploadadres terug.');
  }

  // 2) Stream the file directly with real XHR upload progress (handles multi-GB files)
  const uploadedFileId = await new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader('Content-Type', mimeType);

    const onAbort = () => {
      xhr.abort();
      reject(new DOMException('Upload geannuleerd.', 'AbortError'));
    };

    if (signal) {
      if (signal.aborted) {
        onAbort();
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && onProgress) {
        const pct = Math.min(99, Math.round((ev.loaded / ev.total) * 100));
        onProgress(pct, ev.loaded, ev.total);
      }
    };

    xhr.onload = () => {
      signal?.removeEventListener('abort', onAbort);
      if (xhr.status === 401) {
        reject(new DriveAuthError());
        return;
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const data = JSON.parse(xhr.responseText) as { id?: string };
          if (!data.id) {
            reject(new Error('Google Drive gaf geen bestands-ID terug.'));
            return;
          }
          onProgress?.(100, file.size, file.size);
          resolve(data.id);
        } catch {
          reject(new Error('Kon het antwoord van Google Drive niet lezen.'));
        }
      } else {
        reject(
          new Error(
            xhr.responseText?.includes('storageQuotaExceeded')
              ? 'Je Google Drive-opslag (15 GB gratis) zit vol.'
              : `Uploaden mislukt (code ${xhr.status}). Controleer je verbinding en probeer opnieuw.`,
          ),
        );
      }
    };

    xhr.onerror = () => {
      signal?.removeEventListener('abort', onAbort);
      reject(new Error('Verbinding onderbroken tijdens het uploaden. Probeer het opnieuw.'));
    };

    xhr.send(file);
  });

  // 3) Share only this uploaded file as "anyone with link can view" so all group members can watch inline
  await shareFileAnyoneReader(accessToken, uploadedFileId);

  return {
    fileId: uploadedFileId,
    viewUrl: `https://drive.google.com/file/d/${uploadedFileId}/view`,
    embedUrl: `https://drive.google.com/file/d/${uploadedFileId}/preview`,
  };
}
