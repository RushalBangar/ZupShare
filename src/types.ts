import {
  File as FileIcon,
  Image,
  FileText,
  Film,
  Music,
  Archive,
  Code,
} from 'lucide-react';

export type SpaceMode = 'public' | 'private';
export type Category = 'all' | 'photos' | 'videos' | 'documents' | 'archives' | 'starred';
export type View = 'landing' | 'app';

export type FileItem = {
  id: string;
  name: string;
  fullPath: string;
  folderPath?: string;
  isFolder: boolean;
  size?: number;
  space?: SpaceMode;
  ownerUid?: string;
  ownerEmail?: string | null;
  createdAtSeconds?: number;
};

export type Toast = {
  id: string;
  type: 'success' | 'error';
  message: string;
};

export function isPhoto(name: string) {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return ['jpg', 'jpeg', 'png', 'gif', 'svg', 'webp', 'avif'].includes(ext);
}

export function isVideo(name: string) {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return ['mp4', 'mov', 'avi', 'mkv', 'webm'].includes(ext);
}

export function isAudio(name: string) {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return ['mp3', 'wav', 'flac', 'ogg', 'm4a'].includes(ext);
}

export function isArchive(name: string) {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return ['zip', 'tar', 'gz', 'rar', '7z'].includes(ext);
}

export function isDocument(name: string) {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return ['pdf', 'doc', 'docx', 'txt', 'md', 'ppt', 'pptx', 'xls', 'xlsx'].includes(ext);
}

export function isCode(name: string) {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return ['js', 'ts', 'tsx', 'jsx', 'py', 'java', 'cpp', 'c', 'h', 'go', 'rs', 'html', 'css', 'json', 'sql', 'sh'].includes(ext);
}

export function isPdf(name: string) {
  return (name.split('.').pop()?.toLowerCase() || '') === 'pdf';
}

export function isOfficeDoc(name: string) {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return ['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'rtf'].includes(ext);
}

export function isTextOrCode(name: string) {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return isCode(name) || ['txt', 'md', 'csv', 'xml', 'yaml', 'yml', 'log'].includes(ext);
}

export function getFileIcon(name: string) {
  if (isPhoto(name)) return { Icon: Image, color: 'text-pink-500', bg: 'bg-pink-500/15', category: 'photos' };
  if (isVideo(name)) return { Icon: Film, color: 'text-purple-500', bg: 'bg-purple-500/15', category: 'videos' };
  if (isAudio(name)) return { Icon: Music, color: 'text-amber-500', bg: 'bg-amber-500/15', category: 'audio' };
  if (isArchive(name)) return { Icon: Archive, color: 'text-orange-500', bg: 'bg-orange-500/15', category: 'archives' };
  if (isCode(name)) return { Icon: Code, color: 'text-emerald-500', bg: 'bg-emerald-500/15', category: 'code' };
  if (isDocument(name)) return { Icon: FileText, color: 'text-sky-500', bg: 'bg-sky-500/15', category: 'documents' };
  return { Icon: FileIcon, color: 'text-slate-400', bg: 'bg-slate-500/15', category: 'other' };
}

export function formatSize(bytes?: number) {
  if (bytes === undefined || bytes === null) return '';
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}
