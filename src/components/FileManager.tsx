import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Folder, Upload, Plus, ChevronRight, Home, Loader2, Download,
  AlertCircle, X, CheckCircle2, FolderOpen, Globe, ArrowLeft,
  Lock, LogOut, Star, Search, Share2, BarChart2, Key, ShieldCheck,
  Trash2, LayoutGrid, List, ArrowUpDown, Shield, Menu, Pencil
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import type { User } from 'firebase/auth';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  getFileUrl,
  uploadFileToDrive,
  createFolderInDb,
  renameFileDoc,
  deleteFileDoc,
  fetchAdminFiles,
  fetchAdminStats,
} from '../api';
import {
  type FileItem,
  type Toast,
  type SpaceMode,
  type Category,
  getFileIcon,
  isPhoto,
  isVideo,
  isPdf,
  isOfficeDoc,
  isTextOrCode,
  isDocument,
  isArchive,
  formatSize,
} from '../types';
import { ThemeToggleButton } from './Navbar';
import { Footer } from './Footer';
import { LightboxModal, ShareModal } from './Modals';

const ADMIN_EMAIL = (import.meta.env.VITE_ADMIN_EMAIL || '').toLowerCase();

export function FileManager({
  onBack,
  authUser,
  onLogout,
  onOpenAuth,
}: {
  onBack: () => void;
  authUser: User | null;
  onLogout: () => void;
  onOpenAuth: () => void;
}) {
  const [spaceMode, setSpaceMode] = useState<SpaceMode>('public');
  const [currentPath, setCurrentPath] = useState('');
  const [items, setItems] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<Category>('all');
  const [starredPaths, setStarredPaths] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('zupshare_starred_paths') || '[]'); } catch { return []; }
  });

  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isFolderModalOpen, setIsFolderModalOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [sharingItem, setSharingItem] = useState<FileItem | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadFileName, setUploadFileName] = useState('');
  const [isServerWaking, setIsServerWaking] = useState(false);
  const [isAdminMode, setIsAdminMode] = useState(false);
  const [adminSpaceFilter, setAdminSpaceFilter] = useState<'all' | 'public' | 'private'>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [sortBy, setSortBy] = useState<'newest' | 'name' | 'size'>('newest');
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [driveStats, setDriveStats] = useState<{ used: number; limit: number; totalFiles: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isAdmin = useMemo(() => {
    if (!authUser?.email || !ADMIN_EMAIL) return false;
    return authUser.email.toLowerCase() === ADMIN_EMAIL;
  }, [authUser]);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  useEffect(() => {
    localStorage.setItem('zupshare_starred_paths', JSON.stringify(starredPaths));
  }, [starredPaths]);

  const toggleStar = useCallback((path: string) => {
    setStarredPaths((prev) => (prev.includes(path) ? prev.filter((p) => p !== path) : [...prev, path]));
  }, []);

  const isStarred = useCallback((path: string) => starredPaths.includes(path), [starredPaths]);

  const effectivePath = useMemo(() => {
    if (spaceMode === 'private') {
      if (!authUser) return '';
      return currentPath ? `private/${authUser.uid}/${currentPath}` : `private/${authUser.uid}`;
    }
    return currentPath;
  }, [spaceMode, authUser, currentPath]);

  const addToast = useCallback((type: 'success' | 'error', message: string) => {
    const id = Date.now().toString();
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4000);
  }, []);

  const fetchFiles = useCallback(async (path: string) => {
    setLoading(true);
    try {
      if (isAdmin && isAdminMode) {
        const rawFiles = await fetchAdminFiles();
        const normalized: FileItem[] = rawFiles.map((f: any) => ({
          ...f,
          createdAtSeconds: f.createdAt?._seconds || f.createdAt?.seconds || 0,
        }));
        setItems(normalized);
        setSelectedIds([]);
        try {
          const stats = await fetchAdminStats();
          if (stats?.storageQuota) {
            setDriveStats({
              used: Number(stats.storageQuota.usage || 0),
              limit: Number(stats.storageQuota.limit || 15 * 1024 * 1024 * 1024),
              totalFiles: stats.totalFiles || 0,
            });
          }
        } catch {
          // Ignore Drive quota error
        }
        return;
      }

      const constraints = [
        where('space', '==', spaceMode),
        where('folderPath', '==', path),
      ];
      if (spaceMode === 'private' && authUser) {
        constraints.push(where('ownerUid', '==', authUser.uid));
      }

      const q = query(collection(db, 'files'), ...constraints);
      const snapshot = await getDocs(q);

      const folders: FileItem[] = [];
      const files: FileItem[] = [];

      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        const entry: FileItem = {
          id: docSnap.id,
          name: data.name,
          fullPath: data.fullPath,
          folderPath: data.folderPath,
          isFolder: Boolean(data.isFolder),
          size: data.size,
          space: data.space,
          ownerUid: data.ownerUid,
          ownerEmail: data.ownerEmail,
          createdAtSeconds: data.createdAt?.seconds || 0,
        };
        if (entry.isFolder) folders.push(entry);
        else files.push(entry);
      });

      setItems([...folders, ...files]);
    } catch (err: any) {
      addToast('error', err.message || 'Failed to load files.');
    } finally {
      setLoading(false);
    }
  }, [addToast, spaceMode, authUser, isAdmin, isAdminMode]);

  useEffect(() => {
    if (spaceMode === 'private' && !authUser && !isAdminMode) {
      setItems([]);
      setLoading(false);
      return;
    }
    fetchFiles(effectivePath);
  }, [effectivePath, fetchFiles, spaceMode, authUser, isAdminMode]);

  const storageAnalytics = useMemo(() => {
    let totalBytes = 0;
    let photosBytes = 0;
    let videosBytes = 0;
    let docsBytes = 0;
    let archivesBytes = 0;
    let fileCount = 0;

    items.forEach((item) => {
      if (!item.isFolder && item.size) {
        fileCount++;
        totalBytes += item.size;
        if (isPhoto(item.name)) photosBytes += item.size;
        else if (isVideo(item.name)) videosBytes += item.size;
        else if (isDocument(item.name)) docsBytes += item.size;
        else if (isArchive(item.name)) archivesBytes += item.size;
      }
    });

    return {
      totalBytes,
      fileCount,
      photosPct: totalBytes > 0 ? (photosBytes / totalBytes) * 100 : 0,
      videosPct: totalBytes > 0 ? (videosBytes / totalBytes) * 100 : 0,
      docsPct: totalBytes > 0 ? (docsBytes / totalBytes) * 100 : 0,
      archivesPct: totalBytes > 0 ? (archivesBytes / totalBytes) * 100 : 0,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    const filtered = items.filter((item) => {
      if (isAdminMode && adminSpaceFilter !== 'all' && item.space !== adminSpaceFilter) return false;
      if (!item.name.toLowerCase().includes(searchQuery.toLowerCase())) return false;
      if (activeCategory === 'all') return true;
      if (activeCategory === 'starred') return isStarred(item.fullPath);
      if (item.isFolder) return false;
      if (activeCategory === 'photos') return isPhoto(item.name);
      if (activeCategory === 'videos') return isVideo(item.name);
      if (activeCategory === 'documents') return isDocument(item.name);
      if (activeCategory === 'archives') return isArchive(item.name);
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (a.isFolder !== b.isFolder) return a.isFolder ? -1 : 1;
      if (sortBy === 'newest') return (b.createdAtSeconds || 0) - (a.createdAtSeconds || 0);
      if (sortBy === 'size') return (b.size || 0) - (a.size || 0);
      return a.name.localeCompare(b.name);
    });
  }, [items, searchQuery, activeCategory, isStarred, sortBy, isAdminMode, adminSpaceFilter]);

  const uploadFiles = useCallback(async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const MAX_SIZE = 5 * 1024 * 1024;
    const validFiles = files.filter((f) => {
      if (f.size > MAX_SIZE) {
        addToast('error', `"${f.name}" exceeds 5MB limit`);
        return false;
      }
      return true;
    });
    if (validFiles.length === 0) return;

    setIsUploadModalOpen(false);
    setIsServerWaking(false);
    const wakeTimer = setTimeout(() => setIsServerWaking(true), 3500);

    try {
      const totalFiles = validFiles.length;
      const progresses = new Array(totalFiles).fill(0);
      setUploadFileName(totalFiles > 1 ? `Uploading ${totalFiles} files...` : validFiles[0].name);
      setUploadProgress(0);

      const updateOverallProgress = () => {
        const sum = progresses.reduce((a, b) => a + b, 0);
        setUploadProgress(sum / totalFiles);
      };

      const CONCURRENCY = 3;
      let cursor = 0;
      const worker = async () => {
        while (cursor < totalFiles) {
          const idx = cursor++;
          await uploadFileToDrive(validFiles[idx], effectivePath, spaceMode, (pct) => {
            progresses[idx] = pct;
            updateOverallProgress();
          });
          progresses[idx] = 100;
          updateOverallProgress();
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(CONCURRENCY, totalFiles) }, () => worker())
      );

      setUploadProgress(null);
      setUploadFileName('');
      fetchFiles(effectivePath);
      addToast('success', totalFiles > 1 ? `${totalFiles} files uploaded` : `"${validFiles[0].name}" uploaded`);
    } catch (err: any) {
      addToast('error', err.message || 'Upload failed');
      setUploadProgress(null);
      setUploadFileName('');
    } finally {
      clearTimeout(wakeTimer);
      setIsServerWaking(false);
    }
  }, [effectivePath, spaceMode, fetchFiles, addToast]);

  const handleDownload = async (item: FileItem) => {
    try {
      addToast('success', `Downloading "${item.name}"...`);
      const token = item.space === 'private' && auth.currentUser ? await auth.currentUser.getIdToken() : null;
      const url = getFileUrl(item.id, true, token);
      const res = await fetch(url);
      if (!res.ok) throw new Error('Failed to fetch file');
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = item.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
    } catch (err: any) {
      addToast('error', err.message || 'Failed to download file');
    }
  };

  const handleRename = async (item: FileItem) => {
    const newName = window.prompt(`Rename "${item.name}" to:`, item.name);
    if (!newName || !newName.trim() || newName.trim() === item.name) return;
    try {
      await renameFileDoc(item.id, newName.trim());
      addToast('success', `Renamed to "${newName.trim()}"`);
      fetchFiles(effectivePath);
    } catch (err: any) {
      addToast('error', err.message || 'Failed to rename');
    }
  };

  const handleDelete = async (item: FileItem) => {
    if (!window.confirm(`Delete "${item.name}"?`)) return;
    try {
      await deleteFileDoc(item.id);
      addToast('success', `"${item.name}" deleted`);
      fetchFiles(effectivePath);
    } catch (err: any) {
      addToast('error', err.message || 'Failed to delete file');
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Delete ${selectedIds.length} selected item(s)?`)) return;
    let deletedCount = 0;
    for (const id of selectedIds) {
      try {
        await deleteFileDoc(id);
        deletedCount++;
      } catch {
        // continue
      }
    }
    setSelectedIds([]);
    addToast('success', `Deleted ${deletedCount} item(s)`);
    fetchFiles(effectivePath);
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    try {
      await createFolderInDb(newFolderName.trim(), effectivePath, spaceMode);
      setIsFolderModalOpen(false);
      setNewFolderName('');
      addToast('success', `Folder "${newFolderName}" created`);
      fetchFiles(effectivePath);
    } catch (err: any) {
      addToast('error', err.message || 'Failed to create folder');
    }
  };

  useEffect(() => {
    const fileId = new URLSearchParams(window.location.search).get('file');
    if (!fileId || items.length === 0) return;
    const idx = items.findIndex((f) => f.id === fileId);
    if (idx !== -1) {
      setLightboxIndex(idx);
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [items]);

  const pathParts = currentPath.split('/').filter(Boolean);

  return (
    <div
      className="min-h-screen flex flex-col"
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingOver(false);
        if (e.dataTransfer.files.length > 0) uploadFiles(e.dataTransfer.files);
      }}
      onDragOver={(e) => { e.preventDefault(); setIsDraggingOver(true); }}
      onDragLeave={() => setIsDraggingOver(false)}
    >
      {/* Drag Overlay */}
      <AnimatePresence>
        {isDraggingOver && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-sky-500/15 backdrop-blur-sm border-4 border-dashed border-sky-500 flex items-center justify-center pointer-events-none"
          >
            <div className="glass-panel px-8 py-6 rounded-3xl text-center">
              <Upload size={44} className="text-sky-500 mx-auto mb-2 animate-bounce" />
              <p className="text-lg font-bold text-[var(--text-primary)]">Drop files to upload</p>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                To {spaceMode === 'private' ? 'Private Safe Space' : 'Public Hub'} (max 5 MB each)
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toasts */}
      <div className="fixed bottom-5 right-5 z-[200] flex flex-col gap-2 items-end pointer-events-none">
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 40 }}
              className={`flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-xl pointer-events-auto text-xs font-semibold text-white ${
                toast.type === 'success' ? 'bg-emerald-600' : 'bg-rose-600'
              }`}
            >
              {toast.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
              {toast.message}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Upload Progress */}
      <AnimatePresence>
        {uploadProgress !== null && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            className="fixed bottom-0 left-0 right-0 z-50 glass-panel border-t border-[var(--border-glass)] p-4"
          >
            <div className="max-w-5xl mx-auto flex items-center gap-4">
              <Loader2 className="animate-spin text-sky-500 shrink-0" size={18} />
              <div className="flex-1 min-w-0">
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="font-semibold text-[var(--text-primary)] truncate">
                    {uploadFileName}
                    {isServerWaking && <span className="ml-2 text-amber-500 font-normal">(Waking storage server ~30s...)</span>}
                  </span>
                  <span className="text-[var(--text-secondary)] shrink-0 ml-2">{Math.round(uploadProgress)}%</span>
                </div>
                <div className="w-full bg-[var(--surface-input)] rounded-full h-1.5 overflow-hidden">
                  <div className="bg-sky-500 h-full rounded-full transition-all" style={{ width: `${uploadProgress}%` }} />
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col max-w-6xl mx-auto w-full px-4 sm:px-6 py-5 gap-4">
        {/* Top Header */}
        <div className="glass-panel p-4 sm:px-6 rounded-3xl flex flex-col md:flex-row justify-between items-stretch md:items-center gap-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button onClick={onBack} title="Back to home" className="p-2 rounded-xl glass-card text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0">
                <ArrowLeft size={17} />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="text-lg font-bold font-jakarta text-[var(--text-primary)]">ZupShare</h1>
                  {spaceMode === 'private' && (
                    <span className="px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-500 border border-violet-500/25 text-[10px] font-semibold flex items-center gap-1">
                      <Lock size={10} /> Safe Space
                    </span>
                  )}
                </div>
                <p className="text-xs text-[var(--text-secondary)] truncate">
                  {isAdminMode
                    ? 'Admin Super-Power · All Users'
                    : spaceMode === 'public'
                    ? 'Public Hub · No login required'
                    : `Private Drive (${authUser?.email || 'Locked'})`}
                </p>
              </div>
            </div>

            <div className="flex md:hidden items-center gap-2 shrink-0">
              <button onClick={() => setIsUploadModalOpen(true)} className="btn-primary flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold shadow-sm">
                <Upload size={14} />
              </button>
              <button
                onClick={() => setIsMobileNavOpen((v) => !v)}
                className="p-2 rounded-xl glass-card text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                aria-label="Toggle workspace menu"
              >
                {isMobileNavOpen ? <X size={17} /> : <Menu size={17} />}
              </button>
            </div>
          </div>

          {/* Mobile Collapsible Navigation Drawer */}
          {isMobileNavOpen && (
            <div className="flex md:hidden flex-col gap-3 pt-3 border-t border-[var(--border-subtle)]">
              <div className="grid grid-cols-2 bg-[var(--surface-input)] border border-[var(--border-subtle)] rounded-xl p-1 text-xs">
                <button
                  onClick={() => { setSpaceMode('public'); setCurrentPath(''); setIsMobileNavOpen(false); }}
                  className={`py-2 rounded-lg font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                    spaceMode === 'public' ? 'btn-primary shadow-sm' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  <Globe size={13} /> Public Hub
                </button>
                <button
                  onClick={() => {
                    setIsMobileNavOpen(false);
                    if (!authUser) { onOpenAuth(); return; }
                    setSpaceMode('private');
                    setCurrentPath('');
                  }}
                  className={`py-2 rounded-lg font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                    spaceMode === 'private' ? 'bg-violet-600 text-white shadow-sm' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  <Lock size={13} /> Safe Space
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => { setIsFolderModalOpen(true); setIsMobileNavOpen(false); }}
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl glass-card text-xs font-semibold text-[var(--text-primary)]"
                >
                  <Plus size={14} /> New Folder
                </button>

                {authUser ? (
                  <button
                    onClick={() => { setIsMobileNavOpen(false); onLogout(); }}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl glass-card text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    <LogOut size={13} /> Logout
                  </button>
                ) : (
                  <button
                    onClick={() => { setIsMobileNavOpen(false); onOpenAuth(); }}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl glass-card text-xs font-semibold text-violet-500"
                  >
                    <Key size={13} /> Sign In
                  </button>
                )}

                <ThemeToggleButton showLabel />

                {isAdmin && (
                  <button
                    onClick={() => { setIsAdminMode((v) => !v); setIsMobileNavOpen(false); }}
                    className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border text-xs font-semibold transition-colors ${
                      isAdminMode
                        ? 'bg-amber-500/20 text-amber-500 border-amber-500/40'
                        : 'glass-card text-[var(--text-secondary)]'
                    }`}
                  >
                    <ShieldCheck size={14} /> {isAdminMode ? 'Admin ON' : 'Admin Mode'}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Desktop Navigation Bar */}
          <div className="hidden md:flex items-center gap-2 flex-wrap justify-end">
            {/* Space Switcher */}
            <div className="flex bg-[var(--surface-input)] border border-[var(--border-subtle)] rounded-xl p-1 text-xs">
              <button
                onClick={() => { setSpaceMode('public'); setCurrentPath(''); }}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors flex items-center gap-1.5 ${
                  spaceMode === 'public' ? 'btn-primary shadow-sm' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Globe size={13} /> Public
              </button>
              <button
                onClick={() => {
                  if (!authUser) { onOpenAuth(); return; }
                  setSpaceMode('private');
                  setCurrentPath('');
                }}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors flex items-center gap-1.5 ${
                  spaceMode === 'private' ? 'bg-violet-600 text-white shadow-sm' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Lock size={13} /> Safe Space
              </button>
            </div>

            <div className="flex items-center gap-2">
              <ThemeToggleButton />

              {isAdmin && (
                <button
                  onClick={() => setIsAdminMode((v) => !v)}
                  className={`flex items-center gap-1 px-2.5 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                    isAdminMode
                      ? 'bg-amber-500/20 text-amber-500 border-amber-500/40'
                      : 'glass-card text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <ShieldCheck size={14} /> <span>{isAdminMode ? 'Admin ON' : 'Admin'}</span>
                </button>
              )}

              {authUser ? (
                <button onClick={onLogout} className="flex items-center gap-1 px-2.5 py-2 rounded-xl glass-card text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
                  <LogOut size={13} /> <span>Logout</span>
                </button>
              ) : (
                <button onClick={onOpenAuth} className="flex items-center gap-1 px-2.5 py-2 rounded-xl glass-card text-xs font-semibold text-violet-500">
                  <Key size={13} /> <span>Sign In</span>
                </button>
              )}

              <button onClick={() => setIsFolderModalOpen(true)} className="flex items-center gap-1 px-3 py-2 rounded-xl glass-card text-xs font-medium text-[var(--text-primary)]">
                <Plus size={14} /> <span>Folder</span>
              </button>

              <button onClick={() => setIsUploadModalOpen(true)} className="btn-primary flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold shadow-sm">
                <Upload size={14} /> <span>Upload</span>
              </button>
            </div>
          </div>
        </div>

        {/* Storage & Admin Bar */}
        <div className="glass-panel p-4 rounded-2xl">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <BarChart2 size={14} className="text-sky-500" />
              {isAdminMode ? '15 GB Google Drive Quota' : `Storage (${spaceMode === 'private' ? 'Safe Space' : 'Current Folder'})`}
            </span>
            <span className="font-mono text-[var(--text-secondary)]">
              {isAdminMode && driveStats
                ? `${formatSize(driveStats.used)} / ${formatSize(driveStats.limit)} · ${driveStats.totalFiles} files`
                : `${formatSize(storageAnalytics.totalBytes)} · ${storageAnalytics.fileCount} files`}
            </span>
          </div>

          <div className="h-2 w-full bg-[var(--surface-input)] rounded-full overflow-hidden flex">
            {isAdminMode && driveStats ? (
              <div
                style={{ width: `${Math.min(100, (driveStats.used / driveStats.limit) * 100)}%` }}
                className="bg-amber-500 h-full transition-all"
              />
            ) : (
              <>
                {storageAnalytics.photosPct > 0 && <div style={{ width: `${storageAnalytics.photosPct}%` }} className="bg-pink-500 h-full" />}
                {storageAnalytics.videosPct > 0 && <div style={{ width: `${storageAnalytics.videosPct}%` }} className="bg-purple-500 h-full" />}
                {storageAnalytics.docsPct > 0 && <div style={{ width: `${storageAnalytics.docsPct}%` }} className="bg-sky-500 h-full" />}
                {storageAnalytics.archivesPct > 0 && <div style={{ width: `${storageAnalytics.archivesPct}%` }} className="bg-orange-500 h-full" />}
              </>
            )}
          </div>

          {spaceMode === 'private' && authUser && !isAdminMode && (
            <div className="mt-3 px-3 py-2 rounded-xl bg-violet-500/10 border border-violet-500/20 text-[11px] text-violet-600 dark:text-violet-300 flex items-center gap-2">
              <Shield size={13} className="shrink-0" />
              <span>On a shared college PC? Remember to click <strong>Logout</strong> before leaving.</span>
            </div>
          )}

          {isAdminMode && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[var(--border-subtle)]">
              <div className="flex items-center gap-1.5 text-xs">
                {(['all', 'public', 'private'] as const).map((sp) => (
                  <button
                    key={sp}
                    onClick={() => setAdminSpaceFilter(sp)}
                    className={`px-2.5 py-1 rounded-lg capitalize font-semibold transition-colors ${
                      adminSpaceFilter === sp ? 'bg-amber-500/25 text-amber-500 border border-amber-500/40' : 'glass-card text-[var(--text-secondary)]'
                    }`}
                  >
                    {sp}
                  </button>
                ))}
              </div>
              {selectedIds.length > 0 && (
                <button
                  onClick={handleBulkDelete}
                  className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-500 border border-rose-500/30 text-xs font-semibold"
                >
                  <Trash2 size={12} /> Delete Selected ({selectedIds.length})
                </button>
              )}
            </div>
          )}
        </div>

        {/* Search, Filter, Sort & View Toolbar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-72">
            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search practicals..."
              className="w-full glass-card rounded-xl pl-9 pr-8 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-sky-500"
            />
            {searchQuery && (
              <button onClick={() => setSearchQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]">
                <X size={13} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar w-full sm:w-auto text-xs shrink-0">
            {(['all', 'photos', 'videos', 'documents', 'archives', 'starred'] as Category[]).map((cat) => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-3 py-1.5 rounded-xl font-medium capitalize transition-colors whitespace-nowrap flex items-center gap-1 ${
                  activeCategory === cat ? 'btn-primary shadow-sm' : 'glass-card text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {cat === 'starred' && <Star size={11} className="fill-amber-400 text-amber-400" />}
                {cat}
              </button>
            ))}

            <button
              onClick={() => setSortBy((s) => (s === 'newest' ? 'name' : s === 'name' ? 'size' : 'newest'))}
              className="px-2.5 py-1.5 rounded-xl glass-card text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1 whitespace-nowrap"
              title="Sort order"
            >
              <ArrowUpDown size={12} /> <span className="capitalize">{sortBy}</span>
            </button>

            <div className="flex glass-card rounded-xl p-0.5 shrink-0">
              <button
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-lg ${viewMode === 'grid' ? 'btn-primary' : 'text-[var(--text-secondary)]'}`}
                title="Grid view"
              >
                <LayoutGrid size={13} />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded-lg ${viewMode === 'list' ? 'btn-primary' : 'text-[var(--text-secondary)]'}`}
                title="List view"
              >
                <List size={13} />
              </button>
            </div>
          </div>
        </div>

        {/* File Explorer */}
        <div className="glass-panel rounded-3xl overflow-hidden flex flex-col flex-1 min-h-[460px]">
          <div className="border-b border-[var(--border-subtle)] px-5 py-3 flex items-center gap-1.5 overflow-x-auto whitespace-nowrap text-xs">
            <button
              onClick={() => setCurrentPath('')}
              className={`flex items-center gap-1.5 px-2 py-1 rounded-lg ${currentPath === '' ? 'font-semibold text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}`}
            >
              <Home size={14} />
              <span>{spaceMode === 'private' ? 'Safe Space Root' : 'Public Root'}</span>
            </button>
            {pathParts.map((part, idx) => (
              <div key={idx} className="flex items-center gap-1">
                <ChevronRight size={13} className="text-[var(--text-muted)]" />
                <button
                  onClick={() => setCurrentPath(pathParts.slice(0, idx + 1).join('/'))}
                  className={`px-2 py-1 rounded-lg ${idx === pathParts.length - 1 ? 'font-semibold text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}`}
                >
                  {part}
                </button>
              </div>
            ))}
            <span className="ml-auto text-[var(--text-muted)] pl-4">
              {!loading && `${filteredItems.length} item${filteredItems.length !== 1 ? 's' : ''}`}
            </span>
          </div>

          <div className="flex-1 p-5">
            {spaceMode === 'private' && !authUser && !isAdminMode ? (
              <div className="h-full flex flex-col items-center justify-center min-h-[340px] gap-4 text-center">
                <div className="p-5 rounded-3xl bg-violet-500/15 text-violet-500">
                  <Lock size={40} />
                </div>
                <div>
                  <p className="font-bold text-[var(--text-primary)] text-lg">Safe Space Locked</p>
                  <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-xs">
                    Sign in to access your private practicals. Nobody else can view your files.
                  </p>
                </div>
                <button onClick={onOpenAuth} className="px-6 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-semibold text-xs shadow-md">
                  Sign In / Create Account
                </button>
              </div>
            ) : loading ? (
              <div className="flex items-center justify-center p-16 text-[var(--text-secondary)] gap-2">
                <Loader2 className="animate-spin text-sky-500" size={20} />
                <span className="text-xs">Loading files...</span>
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-16 text-center">
                <FolderOpen size={44} className="text-[var(--text-muted)] mb-3" />
                <p className="font-semibold text-sm text-[var(--text-primary)]">No files found</p>
                <p className="text-xs text-[var(--text-secondary)] mt-1">Drop a file here or click Upload to get started</p>
              </div>
            ) : (
              <div className={viewMode === 'grid' ? 'grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3' : 'flex flex-col gap-2'}>
                {filteredItems.map((item) => {
                  const fileType = item.isFolder ? null : getFileIcon(item.name);
                  const starred = isStarred(item.fullPath);
                  const isSelected = selectedIds.includes(item.id);
                  const canPreview = !item.isFolder && (isPhoto(item.name) || isVideo(item.name) || isPdf(item.name) || isOfficeDoc(item.name) || isTextOrCode(item.name));

                  const onOpenItem = () => {
                    if (item.isFolder) {
                      setCurrentPath(item.fullPath.replace(`private/${authUser?.uid}/`, ''));
                    } else if (canPreview) {
                      const idx = items.findIndex((f) => f.fullPath === item.fullPath);
                      if (idx !== -1) setLightboxIndex(idx);
                    } else {
                      handleDownload(item);
                    }
                  };

                  if (viewMode === 'list') {
                    return (
                      <div
                        key={item.id}
                        onClick={onOpenItem}
                        className={`glass-card rounded-2xl px-4 py-2.5 cursor-pointer flex items-center gap-3 ${
                          isSelected ? 'border-amber-500/60 bg-amber-500/10' : ''
                        }`}
                      >
                        {isAdminMode && (
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onClick={(e) => e.stopPropagation()}
                            onChange={() => toggleSelect(item.id)}
                            className="accent-amber-500 shrink-0"
                          />
                        )}
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${item.isFolder ? 'bg-sky-500/15 text-sky-500' : `${fileType!.bg} ${fileType!.color}`}`}>
                          {item.isFolder ? <Folder size={16} /> : (() => { const Icon = fileType!.Icon; return <Icon size={16} />; })()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-xs text-[var(--text-primary)] truncate">{item.name}</p>
                          {isAdminMode && (
                            <p className="text-[10px] text-[var(--text-muted)] truncate">{item.space} · {item.ownerEmail || item.ownerUid}</p>
                          )}
                        </div>
                        <span className="text-[11px] font-mono text-[var(--text-muted)] hidden sm:inline">
                          {item.isFolder ? 'Folder' : formatSize(item.size)}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {!item.isFolder && (
                            <>
                              <button onClick={(e) => { e.stopPropagation(); toggleStar(item.fullPath); }} className={`p-1.5 rounded-lg ${starred ? 'text-amber-500' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
                                <Star size={13} fill={starred ? 'currentColor' : 'none'} />
                              </button>
                              <button onClick={(e) => { e.stopPropagation(); setSharingItem(item); }} className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
                                <Share2 size={13} />
                              </button>
                              <button onClick={(e) => { e.stopPropagation(); handleDownload(item); }} className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
                                <Download size={13} />
                              </button>
                            </>
                          )}
                          {(isAdmin || (authUser && item.ownerUid === authUser.uid)) && (
                            <>
                              <button onClick={(e) => { e.stopPropagation(); handleRename(item); }} className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)]" title="Rename">
                                <Pencil size={13} />
                              </button>
                              <button onClick={(e) => { e.stopPropagation(); handleDelete(item); }} className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/15" title="Delete">
                                <Trash2 size={13} />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={item.id}
                      onClick={onOpenItem}
                      className={`glass-card rounded-2xl p-4 cursor-pointer group flex flex-col gap-3 relative ${
                        isSelected ? 'border-amber-500/60 bg-amber-500/10' : ''
                      }`}
                    >
                      {isAdminMode && (
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => toggleSelect(item.id)}
                          className="absolute top-2.5 left-2.5 z-10 accent-amber-500"
                        />
                      )}

                      <div className="absolute top-2.5 right-2.5 flex gap-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                        {!item.isFolder && (
                          <>
                            <button onClick={(e) => { e.stopPropagation(); handleDownload(item); }} className="p-1.5 rounded-lg glass-panel text-[var(--text-secondary)] hover:text-[var(--text-primary)]" title="Download">
                              <Download size={12} />
                            </button>
                            <button onClick={(e) => { e.stopPropagation(); toggleStar(item.fullPath); }} className={`p-1.5 rounded-lg glass-panel ${starred ? 'text-amber-500' : 'text-[var(--text-secondary)]'}`} title="Star">
                              <Star size={12} fill={starred ? 'currentColor' : 'none'} />
                            </button>
                            <button onClick={(e) => { e.stopPropagation(); setSharingItem(item); }} className="p-1.5 rounded-lg glass-panel text-[var(--text-secondary)]" title="Share / QR">
                              <Share2 size={12} />
                            </button>
                          </>
                        )}
                        {(isAdmin || (authUser && item.ownerUid === authUser.uid)) && (
                          <>
                            <button onClick={(e) => { e.stopPropagation(); handleRename(item); }} className="p-1.5 rounded-lg glass-panel text-[var(--text-secondary)] hover:text-[var(--text-primary)]" title="Rename">
                              <Pencil size={12} />
                            </button>
                            <button onClick={(e) => { e.stopPropagation(); handleDelete(item); }} className="p-1.5 rounded-lg bg-rose-500/20 text-rose-500" title="Delete">
                              <Trash2 size={12} />
                            </button>
                          </>
                        )}
                      </div>

                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${item.isFolder ? 'bg-sky-500/15 text-sky-500' : `${fileType!.bg} ${fileType!.color}`}`}>
                        {item.isFolder ? <Folder size={20} /> : (() => { const Icon = fileType!.Icon; return <Icon size={20} />; })()}
                      </div>

                      <div className="min-w-0">
                        <p className="font-semibold text-xs text-[var(--text-primary)] line-clamp-2 break-all" title={item.name}>
                          {item.name}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)] mt-1">
                          {item.isFolder ? 'Folder' : formatSize(item.size)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <Footer />

      {lightboxIndex !== null && (
        <LightboxModal
          items={items}
          currentIndex={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onNavigate={(idx) => setLightboxIndex(idx)}
          onDownload={handleDownload}
          onShare={(item) => setSharingItem(item)}
          isStarred={isStarred}
          onToggleStar={toggleStar}
        />
      )}

      {sharingItem && <ShareModal item={sharingItem} onClose={() => setSharingItem(null)} addToast={addToast} />}

      {isFolderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/60 backdrop-blur-sm" onClick={(e) => e.target === e.currentTarget && setIsFolderModalOpen(false)}>
          <div className="glass-panel w-full max-w-sm p-6 rounded-3xl relative">
            <button onClick={() => setIsFolderModalOpen(false)} className="absolute top-4 right-4 text-[var(--text-secondary)]"><X size={18} /></button>
            <h3 className="text-base font-bold text-[var(--text-primary)] mb-4">New Folder</h3>
            <form onSubmit={handleCreateFolder}>
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="e.g. OS_Lab_Practicals"
                className="w-full bg-[var(--surface-input)] border border-[var(--border-glass)] rounded-xl px-4 py-3 text-sm text-[var(--text-primary)] outline-none focus:border-sky-500"
                autoFocus
              />
              <div className="mt-4 flex justify-end gap-2">
                <button type="button" onClick={() => setIsFolderModalOpen(false)} className="px-4 py-2 text-xs font-medium text-[var(--text-secondary)]">Cancel</button>
                <button type="submit" disabled={!newFolderName.trim()} className="btn-primary px-5 py-2 rounded-xl font-semibold text-xs">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isUploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/60 backdrop-blur-sm" onClick={(e) => e.target === e.currentTarget && setIsUploadModalOpen(false)}>
          <div className="glass-panel w-full max-w-md p-6 rounded-3xl relative">
            <button onClick={() => setIsUploadModalOpen(false)} className="absolute top-4 right-4 text-[var(--text-secondary)]"><X size={18} /></button>
            <h3 className="text-base font-bold text-[var(--text-primary)] mb-1">Upload Practicals</h3>
            <p className="text-xs text-[var(--text-secondary)] mb-5">
              To: {spaceMode === 'private' ? 'Private Safe Space' : 'Public Hub'} (max 5 MB per file)
            </p>
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-[var(--border-glass)] hover:border-sky-500 rounded-2xl p-10 text-center cursor-pointer flex flex-col items-center gap-3 glass-card"
            >
              <Upload size={28} className="text-sky-500" />
              <p className="font-semibold text-sm text-[var(--text-primary)]">Click or drop files here</p>
              <p className="text-xs text-[var(--text-muted)]">Supports multiple files at once</p>
            </div>
            <input
              type="file"
              multiple
              ref={fileInputRef}
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) uploadFiles(e.target.files);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
