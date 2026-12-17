import { auth } from './firebase';

const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:10000').replace(/\/$/, '');

async function getIdToken(): Promise<string | null> {
  if (!auth.currentUser) return null;
  return auth.currentUser.getIdToken();
}

export function getFileUrl(docId: string, download = false, token?: string | null): string {
  const params = new URLSearchParams();
  if (download) params.set('download', '1');
  if (token) params.set('token', token);
  const qs = params.toString();
  return `${API_BASE}/api/files/${encodeURIComponent(docId)}/download${qs ? `?${qs}` : ''}`;
}

export function uploadFileToDrive(
  file: File,
  folderPath: string,
  space: 'public' | 'private',
  onProgress?: (percent: number) => void
): Promise<any> {
  return new Promise(async (resolve, reject) => {
    try {
      const token = await getIdToken();
      const formData = new FormData();
      formData.append('file', file);
      formData.append('folderPath', folderPath);
      formData.append('space', space);

      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${API_BASE}/api/files/upload`);
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }

      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && onProgress) {
          onProgress((e.loaded / e.total) * 100);
        }
      };

      xhr.onload = () => {
        try {
          const data = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(data);
          } else {
            reject(new Error(data.error || `Upload failed (${xhr.status})`));
          }
        } catch {
          reject(new Error(`Upload failed (${xhr.status})`));
        }
      };

      xhr.onerror = () => reject(new Error('Network error while uploading to server'));
      xhr.send(formData);
    } catch (err) {
      reject(err);
    }
  });
}

export async function createFolderInDb(name: string, folderPath: string, space: 'public' | 'private') {
  const token = await getIdToken();
  const res = await fetch(`${API_BASE}/api/folders`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ name, folderPath, space }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to create folder');
  return data;
}

export async function renameFileDoc(docId: string, name: string) {
  const token = await getIdToken();
  if (!token) throw new Error('Sign in required to rename items');
  const res = await fetch(`${API_BASE}/api/files/${encodeURIComponent(docId)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ name }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to rename');
  return data;
}

export async function deleteFileDoc(docId: string) {
  const token = await getIdToken();
  if (!token) throw new Error('Sign in required to delete files');
  const res = await fetch(`${API_BASE}/api/files/${encodeURIComponent(docId)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to delete file');
  return data;
}

export async function wakeUpServer(): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    const res = await fetch(`${API_BASE}/health`, { signal: controller.signal });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchFileText(docId: string, token?: string | null): Promise<string> {
  const url = getFileUrl(docId, false, token);
  const res = await fetch(url);
  if (!res.ok) throw new Error('Failed to load file preview');
  return res.text();
}

export async function fetchAdminFiles() {
  const token = await getIdToken();
  if (!token) throw new Error('Sign in required');
  const res = await fetch(`${API_BASE}/api/admin/files`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to fetch admin files');
  return data.files;
}

export async function fetchAdminStats() {
  const token = await getIdToken();
  if (!token) throw new Error('Sign in required');
  const res = await fetch(`${API_BASE}/api/admin/stats`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to fetch Drive stats');
  return data;
}
