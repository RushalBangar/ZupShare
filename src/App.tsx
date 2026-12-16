import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { auth, db } from './firebase';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import { collection, query, where, getDocs } from 'firebase/firestore';
import {
  wakeUpServer,
  fetchFileText,
  getFileUrl,
  uploadFileToDrive,
  createFolderInDb,
  deleteFileDoc,
  fetchAdminFiles,
  fetchAdminStats,
} from './api';
import QRCode from 'qrcode';
import {
  Folder, File as FileIcon, Upload, Plus, ChevronRight, Home,
  Loader2, Download, AlertCircle, X, Image, FileText,
  Film, Music, Archive, Code, CheckCircle2, FolderOpen,
  Cloud, Shield, Zap, Globe, ArrowRight, ArrowLeft,
  Sparkles, Lock, LogOut, Star, Search, Share2, Copy, Check,
  BarChart2, Key, Eye, EyeOff, ShieldCheck, ChevronLeft, Trash2,
  LayoutGrid, List, ArrowUpDown, QrCode
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

type FileItem = {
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

type Toast = {
  id: string;
  type: 'success' | 'error';
  message: string;
};

type View = 'landing' | 'app';
type Category = 'all' | 'photos' | 'videos' | 'documents' | 'archives' | 'starred';
type SpaceMode = 'public' | 'private';

const ADMIN_EMAIL = (import.meta.env.VITE_ADMIN_EMAIL || '').toLowerCase();

function isPhoto(name: string) {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return ['jpg', 'jpeg', 'png', 'gif', 'svg', 'webp', 'avif'].includes(ext);
}

function isVideo(name: string) {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return ['mp4', 'mov', 'avi', 'mkv', 'webm'].includes(ext);
}

function isAudio(name: string) {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return ['mp3', 'wav', 'flac', 'ogg', 'm4a'].includes(ext);
}

function isArchive(name: string) {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return ['zip', 'tar', 'gz', 'rar', '7z'].includes(ext);
}

function isDocument(name: string) {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return ['pdf', 'doc', 'docx', 'txt', 'md', 'ppt', 'pptx', 'xls', 'xlsx'].includes(ext);
}

function isCode(name: string) {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return ['js', 'ts', 'tsx', 'jsx', 'py', 'java', 'cpp', 'c', 'h', 'go', 'rs', 'html', 'css', 'json', 'sql', 'sh'].includes(ext);
}

function isPdf(name: string) {
  return (name.split('.').pop()?.toLowerCase() || '') === 'pdf';
}

function isTextOrCode(name: string) {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return isCode(name) || ['txt', 'md', 'csv', 'xml', 'yaml', 'yml', 'log'].includes(ext);
}

function getFileIcon(name: string) {
  if (isPhoto(name)) return { Icon: Image, color: 'text-pink-400', bg: 'bg-pink-500/15', category: 'photos' };
  if (isVideo(name)) return { Icon: Film, color: 'text-purple-400', bg: 'bg-purple-500/15', category: 'videos' };
  if (isAudio(name)) return { Icon: Music, color: 'text-yellow-400', bg: 'bg-yellow-500/15', category: 'audio' };
  if (isArchive(name)) return { Icon: Archive, color: 'text-orange-400', bg: 'bg-orange-500/15', category: 'archives' };
  if (isCode(name)) return { Icon: Code, color: 'text-green-400', bg: 'bg-green-500/15', category: 'code' };
  if (isDocument(name)) return { Icon: FileText, color: 'text-blue-400', bg: 'bg-blue-500/15', category: 'documents' };
  return { Icon: FileIcon, color: 'text-slate-400', bg: 'bg-slate-500/15', category: 'other' };
}

function formatSize(bytes?: number) {
  if (bytes === undefined || bytes === null) return '';
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

// ─── Floating file-type icon for hero ───────────────────────────────────────
function FloatingIcon({
  icon: Icon, color, bg, style, delay = 0
}: {
  icon: React.ElementType; color: string; bg: string;
  style: React.CSSProperties; delay?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.5 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ delay, duration: 0.5, type: 'spring' }}
      className={`absolute w-12 h-12 rounded-2xl ${bg} border border-white/10 flex items-center justify-center shadow-xl backdrop-blur-sm pointer-events-none hidden lg:flex`}
      style={style}
    >
      <motion.div
        animate={{ y: [0, -8, 0], rotate: [0, 4, 0] }}
        transition={{ duration: 3 + delay, repeat: Infinity, ease: 'easeInOut', delay: delay * 0.5 }}
      >
        <Icon size={22} className={color} />
      </motion.div>
    </motion.div>
  );
}

// ─── Footer ─────────────────────────────────────────────────────────────────
function Footer() {
  return (
    <footer className="w-full border-t border-white/[0.06] bg-black/20 backdrop-blur-sm mt-auto">
      <div className="max-w-6xl mx-auto px-6 py-10 flex flex-col md:flex-row items-center md:items-start justify-between gap-8">
        <div className="flex flex-col items-center md:items-start gap-3 max-w-sm text-center md:text-left">
          <div className="flex items-center gap-2.5">
            <img src="/logo.png" alt="ZupShare Logo" className="w-7 h-7 rounded-lg shadow-sm" />
            <span className="font-semibold text-base tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-violet-400">
              ZupShare
            </span>
          </div>
          <p className="text-foreground/40 text-xs leading-relaxed">
            ZupShare is your free public & private cloud file sharing hub. Seamlessly upload, organize, and share files worldwide with zero friction.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-8 text-sm">
          <div className="flex flex-col items-center md:items-start gap-2">
            <span className="font-semibold text-foreground/80 text-xs tracking-wider uppercase">Platform</span>
            <a href="/" className="text-foreground/40 hover:text-foreground/80 transition-colors text-xs">Home</a>
            <a href="#features" className="text-foreground/40 hover:text-foreground/80 transition-colors text-xs">Features</a>
            <a href="#how-it-works" className="text-foreground/40 hover:text-foreground/80 transition-colors text-xs">How it Works</a>
          </div>
          <div className="flex flex-col items-center md:items-start gap-2">
            <span className="font-semibold text-foreground/80 text-xs tracking-wider uppercase">Connect</span>
            <a href="https://twitter.com/rushalbangar" target="_blank" rel="noopener noreferrer" className="text-foreground/40 hover:text-foreground/80 transition-colors text-xs">Twitter / X</a>
            <a href="https://github.com/rushalbangar" target="_blank" rel="noopener noreferrer" className="text-foreground/40 hover:text-foreground/80 transition-colors text-xs">GitHub</a>
            <a href="https://linkedin.com/in/rushalbangar" target="_blank" rel="noopener noreferrer" className="text-foreground/40 hover:text-foreground/80 transition-colors text-xs">LinkedIn</a>
          </div>

          <div className="flex flex-col items-center md:items-start gap-2">
            <span className="font-semibold text-foreground/80 text-xs tracking-wider uppercase">Legal</span>
            <a href="#" className="text-foreground/40 hover:text-foreground/80 transition-colors text-xs">Privacy Policy</a>
            <a href="#" className="text-foreground/40 hover:text-foreground/80 transition-colors text-xs">Terms of Service</a>
          </div>
        </div>
      </div>
      
      <div className="max-w-6xl mx-auto px-6 py-4 border-t border-white/[0.04] flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-4 text-center sm:text-left">
          <span className="text-foreground/25 text-xs">© 2026 ZupShare. All rights reserved.</span>
          <span className="hidden sm:block text-foreground/10 text-xs">•</span>
          <span className="text-foreground/40 text-xs">
            Created by <a href="https://twitter.com/rushalbangar" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">Rushal Bangar</a> with ❤️
          </span>
        </div>
        <div className="flex items-center gap-6 text-xs text-foreground/40">
          <a
            href="https://firebase.google.com"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-foreground/70 transition-colors flex items-center gap-1.5"
            aria-label="Powered by Firebase & Google Drive"
          >
            <Cloud size={12} />
            Powered by Firebase &amp; Google Drive
          </a>
        </div>
      </div>
    </footer>
  );
}

// ─── Share Link Modal ─────────────────────────────────────────────────────────
function ShareModal({ item, onClose, addToast }: { item: FileItem; onClose: () => void; addToast: (type: 'success' | 'error', msg: string) => void }) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');

  const publicUrl = useMemo(() => {
    return getFileUrl(item.id, false);
  }, [item.id]);

  const appShareUrl = useMemo(() => {
    return `${window.location.origin}/?file=${encodeURIComponent(item.id)}`;
  }, [item.id]);

  useEffect(() => {
    QRCode.toDataURL(appShareUrl, { width: 168, margin: 1 })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [appShareUrl]);

  const markdownSnippet = `![${item.name}](${publicUrl})`;

  const copyToClipboard = (text: string, isMd: boolean) => {
    navigator.clipboard.writeText(text);
    if (isMd) {
      setCopiedMarkdown(true);
      setTimeout(() => setCopiedMarkdown(false), 2000);
      addToast('success', 'Markdown snippet copied!');
    } else {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
      addToast('success', 'Public URL copied to clipboard!');
    }
  };

  const fileType = getFileIcon(item.name);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center px-4 bg-black/75 backdrop-blur-md" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9, y: 20 }}
        className="glass-panel w-full max-w-md p-6 rounded-2xl relative border border-white/10"
      >
        <button onClick={onClose} className="absolute top-4 right-4 p-1.5 rounded-lg hover:bg-white/10 text-foreground/50 hover:text-foreground transition-colors">
          <X size={18} />
        </button>

        <div className="flex items-center gap-3 mb-6">
          <div className={`p-3 rounded-xl ${fileType.bg} ${fileType.color}`}>
            <Share2 size={20} />
          </div>
          <div>
            <h3 className="text-base font-bold">Share File</h3>
            <p className="text-xs text-foreground/50 truncate max-w-[260px]">{item.name}</p>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-foreground/70 uppercase tracking-wider block mb-2">Direct Public Link</label>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={publicUrl}
                className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs font-mono text-foreground/80 outline-none select-all"
              />
              <button
                onClick={() => copyToClipboard(publicUrl, false)}
                className="px-3.5 py-2 rounded-xl bg-primary hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-all shadow-md"
              >
                {copiedLink ? <Check size={14} /> : <Copy size={14} />}
                {copiedLink ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          {isPhoto(item.name) && (
            <div>
              <label className="text-xs font-semibold text-foreground/70 uppercase tracking-wider block mb-2">Markdown Image Embed</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  value={markdownSnippet}
                  className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs font-mono text-foreground/80 outline-none select-all"
                />
                <button
                  onClick={() => copyToClipboard(markdownSnippet, true)}
                  className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1.5 transition-all border border-white/10"
                >
                  {copiedMarkdown ? <Check size={14} /> : <Copy size={14} />}
                  {copiedMarkdown ? 'Copied' : 'Embed'}
                </button>
              </div>
            </div>
          )}

          {qrDataUrl && (
            <div className="flex items-center gap-4 p-3.5 rounded-xl bg-white/5 border border-white/10">
              <img src={qrDataUrl} alt="QR Code" className="w-24 h-24 rounded-lg bg-white p-1 shrink-0" />
              <div className="min-w-0 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground/90">
                  <QrCode size={14} className="text-primary" /> Scan on Phone / Lab PC
                </div>
                <p className="text-[11px] text-foreground/50 leading-relaxed">
                  Scan this QR code to open the file directly in ZupShare without typing.
                </p>
                <button
                  onClick={() => copyToClipboard(appShareUrl, false)}
                  className="text-[11px] text-primary hover:underline font-medium"
                >
                  Copy ZupShare Page Link
                </button>
              </div>
            </div>
          )}

          <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-xs text-blue-300 flex items-start gap-2.5 leading-relaxed">
            <Globe size={16} className="shrink-0 mt-0.5" />
            <span>Anyone with this link can view or download this file directly without signing in.</span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

// ─── Photo & Media Lightbox Modal ───────────────────────────────────────────────
function LightboxModal({
  items,
  currentIndex,
  onClose,
  onNavigate,
  onDownload,
  onShare,
  isStarred,
  onToggleStar,
}: {
  items: FileItem[];
  currentIndex: number;
  onClose: () => void;
  onNavigate: (index: number) => void;
  onDownload: (item: FileItem) => void;
  onShare: (item: FileItem) => void;
  isStarred: (path: string) => boolean;
  onToggleStar: (path: string) => void;
}) {
  const currentItem = items[currentIndex];
  const [zoom, setZoom] = useState(1);

  const mediaItems = useMemo(
    () => items.filter(i => !i.isFolder && (isPhoto(i.name) || isVideo(i.name) || isPdf(i.name) || isTextOrCode(i.name))),
    [items]
  );
  const currentMediaIndex = useMemo(() => mediaItems.findIndex(i => i.fullPath === currentItem?.fullPath), [mediaItems, currentItem]);

  const [previewUrl, setPreviewUrl] = useState('');
  const [textContent, setTextContent] = useState<string | null>(null);
  const [loadingText, setLoadingText] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    let active = true;
    setTextContent(null);
    if (!currentItem) {
      setPreviewUrl('');
      return;
    }

    const load = async () => {
      const token = currentItem.space === 'private' && auth.currentUser
        ? await auth.currentUser.getIdToken()
        : null;
      if (!active) return;
      setPreviewUrl(getFileUrl(currentItem.id, false, token));

      if (isTextOrCode(currentItem.name)) {
        setLoadingText(true);
        try {
          const txt = await fetchFileText(currentItem.id, token);
          if (active) setTextContent(txt);
        } catch {
          if (active) setTextContent('// Unable to load preview. Click Download to view file.');
        } finally {
          if (active) setLoadingText(false);
        }
      }
    };

    load();
    return () => { active = false; };
  }, [currentItem]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && currentMediaIndex < mediaItems.length - 1) {
        const nextItem = mediaItems[currentMediaIndex + 1];
        const nextIdx = items.findIndex(i => i.fullPath === nextItem.fullPath);
        if (nextIdx !== -1) onNavigate(nextIdx);
      }
      if (e.key === 'ArrowLeft' && currentMediaIndex > 0) {
        const prevItem = mediaItems[currentMediaIndex - 1];
        const prevIdx = items.findIndex(i => i.fullPath === prevItem.fullPath);
        if (prevIdx !== -1) onNavigate(prevIdx);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentMediaIndex, mediaItems, items, onNavigate, onClose]);

  if (!currentItem) return null;

  const isImg = isPhoto(currentItem.name);
  const isVid = isVideo(currentItem.name);
  const isPdfDoc = isPdf(currentItem.name);
  const isCodeDoc = isTextOrCode(currentItem.name);

  const handleCopyCode = () => {
    if (!textContent) return;
    navigator.clipboard.writeText(textContent);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-[150] bg-black/95 backdrop-blur-xl flex flex-col justify-between overflow-hidden">
      {/* Top Navbar */}
      <div className="px-6 py-4 flex items-center justify-between border-b border-white/10 bg-black/40 z-10">
        <div className="flex items-center gap-3">
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-white/10 text-white/70 hover:text-white transition-colors">
            <ArrowLeft size={18} />
          </button>
          <div>
            <h3 className="font-semibold text-sm text-white truncate max-w-xs">{currentItem.name}</h3>
            {currentItem.size && <p className="text-xs text-white/50">{formatSize(currentItem.size)}</p>}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isImg && (
            <div className="flex items-center gap-1 bg-white/10 rounded-xl p-1 text-xs">
              <button onClick={() => setZoom(z => Math.max(0.5, z - 0.25))} className="px-2.5 py-1 hover:bg-white/10 rounded-lg text-white font-medium">-</button>
              <span className="px-2 text-white/70">{Math.round(zoom * 100)}%</span>
              <button onClick={() => setZoom(z => Math.min(3, z + 0.25))} className="px-2.5 py-1 hover:bg-white/10 rounded-lg text-white font-medium">+</button>
              <button onClick={() => setZoom(1)} className="px-2 py-1 hover:bg-white/10 rounded-lg text-white/70 text-[10px]">Reset</button>
            </div>
          )}

          <button
            onClick={() => onToggleStar(currentItem.fullPath)}
            className={`p-2.5 rounded-xl border transition-colors ${
              isStarred(currentItem.fullPath)
                ? 'bg-amber-500/20 border-amber-500/40 text-amber-400'
                : 'bg-white/5 border-white/10 text-white/70 hover:text-white'
            }`}
          >
            <Star size={16} fill={isStarred(currentItem.fullPath) ? 'currentColor' : 'none'} />
          </button>

          <button onClick={() => onShare(currentItem)} className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 hover:text-white transition-colors">
            <Share2 size={16} />
          </button>

          <button onClick={() => onDownload(currentItem)} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary hover:bg-blue-500 text-white text-xs font-semibold transition-all shadow-lg">
            <Download size={14} /> Download
          </button>

          <button onClick={onClose} className="p-2.5 rounded-xl hover:bg-white/10 text-white/70 hover:text-white transition-colors">
            <X size={20} />
          </button>
        </div>
      </div>

      {/* Main Preview */}
      <div className="flex-1 relative flex items-center justify-center p-4 select-none">
        {currentMediaIndex > 0 && (
          <button
            onClick={() => {
              const prevItem = mediaItems[currentMediaIndex - 1];
              const idx = items.findIndex(i => i.fullPath === prevItem.fullPath);
              if (idx !== -1) { setZoom(1); onNavigate(idx); }
            }}
            className="absolute left-6 z-20 p-3 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md text-white transition-colors"
          >
            <ChevronLeft size={24} />
          </button>
        )}

        {isImg ? (
          <motion.img
            key={currentItem.fullPath}
            src={previewUrl}
            alt={currentItem.name}
            style={{ transform: `scale(${zoom})` }}
            transition={{ type: 'spring', damping: 25 }}
            className="max-h-[82vh] max-w-[88vw] object-contain rounded-lg shadow-2xl transition-transform duration-200"
          />
        ) : isVid ? (
          <video src={previewUrl} controls autoPlay className="max-h-[82vh] max-w-[88vw] rounded-lg shadow-2xl" />
        ) : isPdfDoc ? (
          <iframe
            src={previewUrl}
            title={currentItem.name}
            className="w-[88vw] h-[82vh] rounded-xl border border-white/10 bg-white"
          />
        ) : isCodeDoc ? (
          <div className="w-[88vw] max-w-4xl h-[78vh] rounded-2xl bg-[#0d1117] border border-white/15 flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 py-2.5 border-b border-white/10 bg-white/[0.03] flex items-center justify-between">
              <span className="text-xs font-mono text-white/60">{currentItem.name}</span>
              <button
                onClick={handleCopyCode}
                disabled={loadingText || !textContent}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/20 hover:bg-primary/30 text-blue-300 border border-primary/30 text-xs font-semibold transition-colors"
              >
                {copiedCode ? <Check size={13} /> : <Copy size={13} />}
                {copiedCode ? 'Copied!' : 'Copy Code'}
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4">
              {loadingText ? (
                <div className="h-full flex items-center justify-center text-white/50 gap-2 text-xs">
                  <Loader2 className="animate-spin" size={16} /> Loading code preview...
                </div>
              ) : (
                <pre className="text-xs sm:text-sm font-mono text-slate-200 whitespace-pre-wrap break-words leading-relaxed select-text">
                  <code>{textContent}</code>
                </pre>
              )}
            </div>
          </div>
        ) : (
          <div className="text-center p-8 rounded-2xl bg-white/5 border border-white/10">
            <FileText size={64} className="text-white/40 mx-auto mb-4" />
            <p className="text-white font-medium text-lg">{currentItem.name}</p>
            <p className="text-white/50 text-sm mt-1">Preview not available for this file type</p>
          </div>
        )}

        {currentMediaIndex < mediaItems.length - 1 && (
          <button
            onClick={() => {
              const nextItem = mediaItems[currentMediaIndex + 1];
              const idx = items.findIndex(i => i.fullPath === nextItem.fullPath);
              if (idx !== -1) { setZoom(1); onNavigate(idx); }
            }}
            className="absolute right-6 z-20 p-3 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md text-white transition-colors"
          >
            <ChevronRight size={24} />
          </button>
        )}
      </div>

      {/* Bottom Counter */}
      <div className="py-3 text-center border-t border-white/10 bg-black/40 text-xs text-white/50">
        {currentMediaIndex + 1} of {mediaItems.length} media items
      </div>
    </div>
  );
}

// ─── Auth Modal (Sign In / Sign Up) ──────────────────────────────────────────
function AuthModal({
  isOpen,
  onClose,
  addToast,
  onAuthSuccess,
}: {
  isOpen: boolean;
  onClose: () => void;
  addToast: (type: 'success' | 'error', msg: string) => void;
  onAuthSuccess: (user: User) => void;
}) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;
    setLoading(true);

    try {
      if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        if (cred.user) {
          addToast('success', 'Account created successfully! You are now logged in.');
          onAuthSuccess(cred.user);
          onClose();
        }
      } else {
        const cred = await signInWithEmailAndPassword(auth, email, password);
        if (cred.user) {
          addToast('success', 'Welcome back! Signed into Private Safe Space.');
          onAuthSuccess(cred.user);
          onClose();
        }
      }
    } catch (err: any) {
      addToast('error', err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center px-4 bg-black/80 backdrop-blur-md" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9, y: 20 }}
        className="glass-panel w-full max-w-md p-7 rounded-3xl relative border border-white/10 shadow-2xl"
      >
        <button onClick={onClose} className="absolute top-5 right-5 p-1.5 rounded-lg hover:bg-white/10 text-foreground/50 hover:text-foreground transition-colors">
          <X size={18} />
        </button>

        <div className="flex items-center gap-3 mb-6">
          <div className="p-3 rounded-2xl bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-lg">
            <Lock size={20} />
          </div>
          <div>
            <h3 className="text-lg font-bold">Private Safe Space</h3>
            <p className="text-xs text-foreground/50">{mode === 'signin' ? 'Sign in to access your secured drive' : 'Create an account to get private storage'}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-foreground/70 uppercase tracking-wider block mb-1.5">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm outline-none focus:border-violet-500 focus:bg-white/[0.08] transition-all"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-foreground/70 uppercase tracking-wider block mb-1.5">Password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm outline-none focus:border-violet-500 focus:bg-white/[0.08] transition-all pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-foreground/40 hover:text-foreground/80 transition-colors"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-2 py-3.5 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 text-white font-bold text-sm shadow-xl shadow-purple-600/30 transition-all flex items-center justify-center gap-2"
          >
            {loading ? <Loader2 className="animate-spin" size={18} /> : (mode === 'signin' ? 'Sign In' : 'Create Account')}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-white/10 text-center text-xs text-foreground/50">
          {mode === 'signin' ? (
            <p>
              Don't have an account?{' '}
              <button onClick={() => setMode('signup')} className="text-violet-400 font-semibold hover:underline">
                Sign Up
              </button>
            </p>
          ) : (
            <p>
              Already have an account?{' '}
              <button onClick={() => setMode('signin')} className="text-violet-400 font-semibold hover:underline">
                Sign In
              </button>
            </p>
          )}
        </div>
      </motion.div>
    </div>
  );
}

// ─── CSS Animated Deep Space Background ──────────────────────────────────────
function DeepSpaceBackground() {
  return (
    <div className="fixed inset-0 -z-20 overflow-hidden pointer-events-none">
      {/* Base dark gradient */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#020a18] via-[#031427] to-[#050d1a]" />

      {/* Nebula blobs */}
      <div className="absolute top-[-15%] left-[-10%] w-[55%] h-[55%] rounded-full bg-[radial-gradient(circle,rgba(0,242,255,0.08)_0%,transparent_70%)] animate-[nebulaDrift_20s_ease-in-out_infinite]" />
      <div className="absolute bottom-[-20%] right-[-10%] w-[60%] h-[60%] rounded-full bg-[radial-gradient(circle,rgba(139,92,246,0.07)_0%,transparent_70%)] animate-[nebulaDrift_25s_ease-in-out_infinite_reverse]" />
      <div className="absolute top-[30%] right-[10%] w-[40%] h-[40%] rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.05)_0%,transparent_70%)] animate-[nebulaDrift_18s_ease-in-out_infinite_2s]" />

      {/* Starfield layers */}
      <div className="starfield-layer starfield-small" />
      <div className="starfield-layer starfield-medium" />
      <div className="starfield-layer starfield-large" />

      {/* Soft vignette overlay */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(2,10,24,0.85)_100%)]" />
    </div>
  );
}

// ─── Interactive Product Vault Visualizer for Hero Section ────────────────────
function HeroInteractiveVisual({ onGetStarted }: { onGetStarted: () => void }) {
  const [rotateX, setRotateX] = useState(0);
  const [rotateY, setRotateY] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [uploadPercent, setUploadPercent] = useState(74);

  // Simulate subtle live progress animation
  useEffect(() => {
    const interval = setInterval(() => {
      setUploadPercent((prev) => (prev >= 98 ? 65 : prev + 1));
    }, 400);
    return () => clearInterval(interval);
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    // Only apply 3D tilt on desktop screens (>768px)
    if (window.innerWidth < 768) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left - rect.width / 2;
    const y = e.clientY - rect.top - rect.height / 2;
    setRotateX(-y * 0.04);
    setRotateY(x * 0.04);
  };

  const handleMouseLeave = () => {
    setRotateX(0);
    setRotateY(0);
  };

  const handleCopyLink = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="w-full relative flex items-center justify-center py-2 sm:py-6 select-none"
      style={{ perspective: '1000px' }}
    >
      {/* Background Ambient Glow */}
      <div className="absolute w-60 sm:w-72 h-60 sm:h-72 bg-gradient-to-tr from-cyan-500/20 to-purple-500/20 rounded-full blur-[70px] sm:blur-[80px] pointer-events-none -z-10" />

      {/* Floating Badges (Desktop/Tablet) */}
      <motion.div
        animate={{ y: [0, -8, 0] }}
        transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -top-3 -left-3 z-30 hidden md:flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900/90 border border-cyan-500/30 text-cyan-300 text-xs font-semibold shadow-xl backdrop-blur-md"
      >
        <Zap size={14} className="text-cyan-400 fill-cyan-400/20" />
        <span>0 Logins on Lab PC</span>
      </motion.div>

      <motion.div
        animate={{ y: [0, 8, 0] }}
        transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut', delay: 0.5 }}
        className="absolute -bottom-4 -right-2 z-30 hidden md:flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900/90 border border-purple-500/30 text-purple-300 text-xs font-semibold shadow-xl backdrop-blur-md"
      >
        <QrCode size={14} className="text-purple-400" />
        <span>QR + Code Preview</span>
      </motion.div>

      {/* Main Glassmorphic Dashboard Card */}
      <motion.div
        style={{
          rotateX,
          rotateY,
          transformStyle: 'preserve-3d',
        }}
        transition={{ type: 'spring', stiffness: 200, damping: 20 }}
        onClick={onGetStarted}
        className="w-full max-w-md bg-slate-950/85 backdrop-blur-2xl rounded-2xl sm:rounded-3xl border border-cyan-500/25 p-4 sm:p-6 shadow-[0_0_50px_rgba(0,242,255,0.15)] cursor-pointer group hover:border-cyan-400/50 transition-colors"
      >
        {/* Top Window Header Bar */}
        <div className="flex items-center justify-between pb-3.5 mb-3.5 border-b border-white/10">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-cyan-400/80 shadow-[0_0_8px_rgba(0,242,255,0.6)]" />
            <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-purple-400/80" />
            <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-slate-600" />
            <span className="ml-1 sm:ml-2 text-[11px] sm:text-xs font-mono font-medium text-foreground/50">ZupShare Hub</span>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-[9px] sm:text-[10px] font-mono text-cyan-300 font-semibold uppercase tracking-wider flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-ping" />
            Public Hub
          </span>
        </div>

        {/* Live Upload Progress Widget */}
        <div className="p-3 sm:p-3.5 rounded-xl sm:rounded-2xl bg-cyan-500/5 border border-cyan-500/15 mb-3 sm:mb-4 relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2 sm:gap-2.5">
              <div className="p-1.5 sm:p-2 rounded-lg bg-cyan-500/20 text-cyan-300">
                <Code size={14} className="sm:w-4 sm:h-4" />
              </div>
              <div className="flex flex-col">
                <span className="text-[11px] sm:text-xs font-semibold text-white truncate max-w-[130px] xs:max-w-[160px] sm:max-w-[180px]">
                  os_lab_practical4.c
                </span>
                <span className="text-[9px] sm:text-[10px] text-foreground/50 font-mono">42 KB • Public Lab Hub</span>
              </div>
            </div>
            <span className="text-[11px] sm:text-xs font-mono font-bold text-cyan-400">{uploadPercent}%</span>
          </div>

          <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
            <motion.div
              className="h-full bg-gradient-to-r from-cyan-400 to-teal-400 rounded-full"
              style={{ width: `${uploadPercent}%` }}
              transition={{ ease: 'easeOut' }}
            />
          </div>
        </div>

        {/* Mock Files Stream */}
        <div className="space-y-2 mb-3.5 sm:mb-4">
          <div className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-foreground/40 px-1 mb-1 flex items-center justify-between">
            <span>Recent Lab Practicals</span>
            <span>Ready to Copy</span>
          </div>

          {[
            { id: 'f1', name: 'dbms_queries.sql', size: '18 KB', icon: Code, color: 'text-emerald-400', bg: 'bg-emerald-500/15' },
            { id: 'f2', name: 'cn_assignment.pdf', size: '480 KB', icon: FileText, color: 'text-blue-400', bg: 'bg-blue-500/15' },
            { id: 'f3', name: 'python_lab5.py', size: '12 KB', icon: Code, color: 'text-amber-400', bg: 'bg-amber-500/15' },
          ].map((file) => (
            <div
              key={file.id}
              className="flex items-center justify-between p-2 sm:p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/5 transition-colors group/item"
            >
              <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 pr-2">
                <div className={`p-1.5 sm:p-2 rounded-lg ${file.bg} ${file.color} shrink-0`}>
                  <file.icon size={14} className="sm:w-[15px] sm:h-[15px]" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-[11px] sm:text-xs font-medium text-foreground/90 group-hover/item:text-white transition-colors truncate">
                    {file.name}
                  </span>
                  <span className="text-[9px] sm:text-[10px] text-foreground/40">{file.size}</span>
                </div>
              </div>

              <button
                onClick={(e) => handleCopyLink(file.id, e)}
                className="px-2 sm:px-2.5 py-1 rounded-lg bg-white/5 hover:bg-cyan-500/20 border border-white/10 hover:border-cyan-500/40 text-[10px] sm:text-[11px] text-foreground/70 hover:text-cyan-300 font-medium transition-all flex items-center gap-1 shrink-0"
              >
                {copiedId === file.id ? <Check size={11} className="text-teal-400" /> : <Copy size={11} />}
                <span>{copiedId === file.id ? 'Copied' : 'Share'}</span>
              </button>
            </div>
          ))}
        </div>

        {/* Interactive Call to Action Bar */}
        <div className="p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-gradient-to-r from-cyan-500/15 to-blue-500/15 border border-cyan-500/30 flex items-center justify-between group-hover:border-cyan-400 transition-all">
          <div className="flex items-center gap-2 text-[11px] sm:text-xs font-semibold text-cyan-300">
            <Upload size={14} className="animate-bounce text-cyan-400 shrink-0" />
            <span className="truncate">Click to Launch Storage Drive</span>
          </div>
          <div className="p-1 sm:p-1.5 rounded-lg sm:rounded-xl bg-cyan-400 text-slate-950 group-hover:translate-x-1 transition-transform shrink-0">
            <ArrowRight size={13} className="sm:w-3.5 sm:h-3.5" />
          </div>
        </div>
      </motion.div>
    </div>
  );
}

// ─── Landing Page ────────────────────────────────────────────────────────────
function LandingPage({ onGetStarted, onOpenAuth }: { onGetStarted: () => void; onOpenAuth: () => void }) {
  const floatingIcons = [
    { icon: Image, color: 'text-pink-400', bg: 'bg-pink-500/15', style: { top: '15%', left: '4%' }, delay: 0.2 },
    { icon: Film, color: 'text-purple-400', bg: 'bg-purple-500/15', style: { top: '65%', left: '3%' }, delay: 0.5 },
    { icon: Music, color: 'text-yellow-400', bg: 'bg-yellow-500/15', style: { top: '35%', right: '4%' }, delay: 0.3 },
    { icon: Archive, color: 'text-orange-400', bg: 'bg-orange-500/15', style: { top: '75%', right: '5%' }, delay: 0.6 },
    { icon: Code, color: 'text-green-400', bg: 'bg-green-500/15', style: { top: '82%', left: '10%' }, delay: 0.4 },
    { icon: FileText, color: 'text-blue-400', bg: 'bg-blue-500/15', style: { top: '12%', right: '15%' }, delay: 0.7 },
  ];

  return (
    <div className="min-h-screen flex flex-col relative overflow-x-hidden">
      <DeepSpaceBackground />

      {/* ── Top Floating Curved Nav ── */}
      <motion.nav
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="fixed top-3 sm:top-4 left-1/2 -translate-x-1/2 w-[94%] sm:w-[92%] max-w-6xl rounded-2xl border border-white/10 bg-background/85 backdrop-blur-xl shadow-[0_0_30px_rgba(0,242,255,0.15)] z-50 px-3.5 sm:px-6 py-2.5 sm:py-3.5 flex justify-between items-center"
      >
        <div className="flex items-center gap-2.5 sm:gap-3">
          <img src="/logo.png" alt="ZupShare Logo" className="h-7 sm:h-8 w-7 sm:w-8 object-contain rounded-xl shadow-lg shadow-cyan-500/30" />
          <span className="font-bold text-base sm:text-lg tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 to-blue-400 font-jakarta">
            ZupShare
          </span>
        </div>

        <div className="hidden md:flex items-center gap-6 text-xs font-medium text-foreground/70">
          <a href="#features" className="hover:text-cyan-400 transition-colors px-3 py-1.5 rounded-lg hover:bg-white/5">Features</a>
          <a href="#how-it-works" className="hover:text-cyan-400 transition-colors px-3 py-1.5 rounded-lg hover:bg-white/5">How It Works</a>
          <a href="#security" className="hover:text-cyan-400 transition-colors px-3 py-1.5 rounded-lg hover:bg-white/5">Security</a>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <button
            onClick={onOpenAuth}
            className="flex items-center gap-1 text-cyan-300 hover:text-white font-semibold text-xs px-2.5 sm:px-3.5 py-2 hover:bg-white/5 rounded-xl transition-all"
          >
            <Lock size={12} className="text-cyan-400 shrink-0" />
            <span>Sign In</span>
          </button>
          <button
            onClick={onGetStarted}
            className="bg-gradient-to-r from-cyan-400 via-teal-400 to-blue-500 hover:from-cyan-300 hover:to-blue-400 text-slate-950 font-bold text-xs px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-xl glow-effect transition-all shadow-lg shrink-0"
          >
            Launch Drive
          </button>
        </div>
      </motion.nav>

      {/* ── 2-Column Hero Section ── */}
      <section className="relative flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 pt-28 sm:pt-36 pb-12 sm:pb-16 min-h-[80vh] sm:min-h-[85vh] flex items-center">
        {/* Floating file icons */}
        {floatingIcons.map((fi, i) => (
          <FloatingIcon key={i} {...fi} />
        ))}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 items-center w-full">
          {/* Left Column: Hero Copy */}
          <div className="lg:col-span-7 flex flex-col items-start text-left z-10">
            {/* Status Badge */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-1.5 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs font-semibold mb-4 sm:mb-6 shadow-[0_0_15px_rgba(0,242,255,0.2)] max-w-full overflow-hidden"
            >
              <span className="w-2 h-2 rounded-full bg-teal-400 animate-pulse shrink-0"></span>
              <Sparkles size={13} className="text-cyan-400 shrink-0" />
              <span className="text-cyan-300 font-mono text-[10px] sm:text-[11px] truncate">Built for College Lab PCs</span>
              <span className="text-foreground/30 hidden xs:inline">|</span>
              <span className="hidden xs:inline truncate">No WhatsApp / Gmail Login</span>
            </motion.div>

            {/* Headline */}
            <motion.h1
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2, duration: 0.6 }}
              className="text-3xl xs:text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tighter leading-[1.1] font-jakarta text-white drop-shadow-2xl"
            >
              Share Practicals.
              <br />
              <span className="text-gradient-cyan">Keep Your Logins Safe.</span>
            </motion.h1>

            {/* Subtitle */}
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.35, duration: 0.6 }}
              className="mt-4 sm:mt-6 text-sm sm:text-lg text-foreground/60 max-w-xl leading-relaxed font-body-lg"
            >
              Never sign into personal WhatsApp or Gmail on a shared college computer again. Drop lab code, PDFs, and notes in seconds—with an instant Public Hub and an isolated Private Safe Space.
            </motion.p>

            {/* CTAs */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5 }}
              className="mt-6 sm:mt-8 flex flex-col xs:flex-row items-stretch xs:items-center gap-3.5 w-full xs:w-auto"
            >
              <button
                onClick={onGetStarted}
                className="group relative flex items-center justify-center gap-3 px-6 sm:px-8 py-3.5 sm:py-4 rounded-2xl bg-gradient-to-r from-cyan-400 via-teal-400 to-blue-600 text-slate-950 font-bold text-sm sm:text-base shadow-2xl glow-effect hover:scale-105 transition-all duration-200"
              >
                <span>Open Public Hub</span>
                <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform duration-200" />
              </button>
              <button
                onClick={onOpenAuth}
                className="flex items-center justify-center gap-2.5 px-6 sm:px-7 py-3.5 sm:py-4 rounded-2xl border border-cyan-500/40 hover:bg-cyan-500/10 text-cyan-300 font-semibold text-sm sm:text-base transition-all duration-200"
              >
                <Lock size={18} className="text-cyan-400" />
                Private Safe Space
              </button>
            </motion.div>

            {/* Accurate Platform Highlights */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.7 }}
              className="mt-8 sm:mt-12 grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6 w-full pt-6 sm:pt-8 border-t border-white/10"
            >
              {[
                { val: '0 Logins', label: 'For Public Lab Hub' },
                { val: '5 MB', label: 'Max Per Practical' },
                { val: '2 Spaces', label: 'Public & Private' },
                { val: 'QR + Code', label: 'In-Browser Preview' },
              ].map((s, i) => (
                <div key={i} className="flex flex-col items-start">
                  <span className="text-lg sm:text-2xl font-extrabold text-white tracking-tight font-jakarta">{s.val}</span>
                  <span className="text-[10px] sm:text-xs text-foreground/40 mt-0.5">{s.label}</span>
                </div>
              ))}
            </motion.div>
          </div>

          {/* Right Column: Interactive Product Vault Visualizer */}
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.4, duration: 0.7 }}
            className="lg:col-span-5 relative flex justify-center items-center w-full"
          >
            <HeroInteractiveVisual onGetStarted={onGetStarted} />
          </motion.div>
        </div>
      </section>

      {/* ── Supported Practical Formats Strip ── */}
      <section className="py-5 px-6 border-y border-white/[0.06] bg-white/[0.02] backdrop-blur-sm">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-center gap-3 sm:gap-5 text-xs text-foreground/50">
          <span className="font-semibold text-foreground/70 uppercase tracking-wider text-[10px]">Instant Preview For:</span>
          {['.C / .CPP', '.PY', '.JAVA', '.SQL', '.PDF', '.HTML / .JS', '.ZIP', '.PNG / .JPG'].map((ext) => (
            <span
              key={ext}
              className="px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/[0.08] font-mono text-[11px] text-cyan-300/90"
            >
              {ext}
            </span>
          ))}
        </div>
      </section>

      {/* ── Bento Grid Features ── */}
      <section id="features" className="py-20 px-6 bg-white/[0.015]">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-14">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-300 text-xs font-medium mb-4">
              Built for Students
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight font-jakarta text-white">Everything You Need in the Lab</h2>
            <p className="mt-4 text-foreground/50 max-w-md mx-auto">Fast, friction-free sharing on shared computers—without risking your personal accounts.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Card 1: Zero-Login Public Hub */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="glass-panel p-8 rounded-2xl flex flex-col gap-4 relative overflow-hidden group hover:-translate-y-2 transition-transform duration-300 border border-white/10"
            >
              <div className="absolute -top-10 -right-10 w-32 h-32 bg-cyan-500/20 rounded-full blur-[60px] group-hover:opacity-60 transition-opacity" />
              <Globe size={36} className="text-cyan-400 mb-2" />
              <h3 className="text-xl font-bold text-white font-jakarta">Zero-Login Public Hub</h3>
              <p className="text-xs text-foreground/50 leading-relaxed">
                Upload and download practicals, lab manuals, and assignments on any college PC without logging into WhatsApp Web or personal email.
              </p>
              <div className="mt-auto pt-4 border-t border-white/10 flex items-center justify-between">
                <span className="px-2.5 py-1 bg-cyan-500/10 border border-cyan-500/30 rounded text-[10px] text-cyan-300 tracking-wider uppercase font-semibold">
                  Instant Access
                </span>
                <Zap size={14} className="text-cyan-400/60" />
              </div>
            </motion.div>

            {/* Card 2: In-App Code, PDF & QR */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.1 }}
              className="glass-panel p-8 rounded-2xl flex flex-col gap-4 relative overflow-hidden group hover:-translate-y-2 transition-transform duration-300 border border-white/10"
            >
              <div className="absolute -bottom-10 -left-10 w-32 h-32 bg-purple-500/20 rounded-full blur-[60px] group-hover:opacity-60 transition-opacity" />
              <Code size={36} className="text-purple-400 mb-2" />
              <h3 className="text-xl font-bold text-white font-jakarta">Code Preview &amp; QR Share</h3>
              <p className="text-xs text-foreground/50 leading-relaxed">
                Preview C, Python, Java, and PDFs directly in the browser with one-click Copy Code, plus scannable QR codes to jump between phone and PC.
              </p>
              <div className="mt-auto pt-4 border-t border-white/10 flex gap-2">
                <span className="text-[10px] bg-white/10 px-2.5 py-1 rounded text-white font-mono">Copy Code</span>
                <span className="text-[10px] bg-white/10 px-2.5 py-1 rounded text-white font-mono">QR Scan</span>
              </div>
            </motion.div>

            {/* Card 3: Isolated Private Safe Space */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.2 }}
              className="glass-panel p-8 rounded-2xl flex flex-col gap-4 relative overflow-hidden group hover:-translate-y-2 transition-transform duration-300 border border-white/10"
            >
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-32 h-32 bg-blue-500/15 rounded-full blur-[60px] group-hover:opacity-60 transition-opacity" />
              <Shield size={36} className="text-blue-400 mb-2" />
              <h3 className="text-xl font-bold text-white font-jakarta">Private Safe Space</h3>
              <p className="text-xs text-foreground/50 leading-relaxed">
                Need to keep your own practicals private? Sign in to access a dedicated personal space locked to your Firebase account.
              </p>
              <div className="mt-auto pt-4 border-t border-white/10 flex items-center justify-between">
                <span className="px-2.5 py-1 bg-violet-500/10 border border-violet-500/30 rounded text-[10px] text-violet-300 tracking-wider uppercase font-semibold">
                  Per-User Isolated
                </span>
                <Lock size={14} className="text-violet-400/60" />
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ── How It Works Section ── */}
      <section id="how-it-works" className="py-16 px-6">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight font-jakarta text-white">How It Works</h2>
            <p className="mt-2 text-sm text-foreground/50">Three simple steps from phone to college PC.</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              { step: '01', title: 'Drop Your Practicals', desc: 'Drag & drop one or multiple files (up to 5 MB each) into Public Hub or your Private Space.' },
              { step: '02', title: 'Scan QR or Open Hub', desc: 'Open ZupShare on the lab PC or scan the file QR code from your phone—no WhatsApp login needed.' },
              { step: '03', title: 'Preview, Copy & Go', desc: 'View PDFs and source code right in the browser, copy code in one click, and log out safely.' },
            ].map((item) => (
              <div key={item.step} className="glass-panel p-6 rounded-2xl border border-white/10 flex flex-col gap-2">
                <span className="text-xs font-mono font-bold text-cyan-400">STEP {item.step}</span>
                <h3 className="text-base font-bold text-white font-jakarta">{item.title}</h3>
                <p className="text-xs text-foreground/50 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Security & Safe Space Section ── */}
      <section id="security" className="py-16 px-6">
        <div className="max-w-4xl mx-auto glass-panel p-10 sm:p-12 rounded-3xl border border-cyan-500/20 bg-gradient-to-b from-cyan-500/10 to-purple-500/5 text-center relative overflow-hidden">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-80 h-28 bg-cyan-500/20 blur-[70px] rounded-full" />
          <h2 className="text-3xl sm:text-4xl font-extrabold font-jakarta tracking-tight text-white mb-4">
            Private Safe Space, Strictly Isolated
          </h2>
          <p className="text-foreground/60 max-w-lg mx-auto mb-8 text-sm leading-relaxed">
            Every private file is protected by Firebase Authentication, Firestore Security Rules, and token-verified backend streaming—no one else can view or download your private practicals.
          </p>
          <button
            onClick={onOpenAuth}
            className="px-8 py-3.5 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 text-white font-bold text-sm shadow-xl shadow-purple-600/30 transition-all"
          >
            Enter Safe Space
          </button>
        </div>
      </section>

      <Footer />
    </div>
  );
}

// ─── Main App (File Manager) ─────────────────────────────────────────────────
function FileManager({ onBack, authUser, onLogout, onOpenAuth }: { onBack: () => void; authUser: User | null; onLogout: () => void; onOpenAuth: () => void }) {
  const [spaceMode, setSpaceMode] = useState<SpaceMode>('public');
  const [currentPath, setCurrentPath] = useState('');
  const [items, setItems] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<Toast[]>([]);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<Category>('all');
  const [starredPaths, setStarredPaths] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('zupshare_starred_paths') || '[]'); } catch { return []; }
  });

  // Modals state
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
    setStarredPaths(prev => prev.includes(path) ? prev.filter(p => p !== path) : [...prev, path]);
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
    setToasts(prev => [...prev, { id, type, message }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 4000);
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
          // Ignore stats error if Drive quota isn't available yet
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

      folders.sort((a, b) => a.name.localeCompare(b.name));
      files.sort((a, b) => a.name.localeCompare(b.name));
      setItems([...folders, ...files]);
    } catch (err: any) {
      addToast('error', err.message || 'Failed to load files.');
    } finally {
      setLoading(false);
    }
  }, [addToast, spaceMode, authUser, isAdmin, isAdminMode]);

  useEffect(() => {
    if (spaceMode === 'private' && !authUser) {
      setItems([]);
      setLoading(false);
      return;
    }
    fetchFiles(effectivePath);
  }, [effectivePath, fetchFiles, spaceMode, authUser]);

  // Compute Storage Analytics
  const storageAnalytics = useMemo(() => {
    let totalBytes = 0;
    let photosBytes = 0;
    let videosBytes = 0;
    let docsBytes = 0;
    let archivesBytes = 0;
    let fileCount = 0;

    items.forEach(item => {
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

  // Filtered & sorted files list
  const filteredItems = useMemo(() => {
    const filtered = items.filter(item => {
      if (isAdminMode && adminSpaceFilter !== 'all' && item.space !== adminSpaceFilter) return false;
      const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase());
      if (!matchesSearch) return false;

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

    const MAX_SIZE = 5 * 1024 * 1024; // 5MB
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
      for (let i = 0; i < validFiles.length; i++) {
        const file = validFiles[i];
        setUploadFileName(validFiles.length > 1 ? `(${i + 1}/${validFiles.length}) ${file.name}` : file.name);
        setUploadProgress(0);
        await uploadFileToDrive(file, effectivePath, spaceMode, (pct) => {
          setUploadProgress(pct);
        });
      }
      setUploadProgress(100);
      setTimeout(() => {
        setUploadProgress(null);
        setUploadFileName('');
        fetchFiles(effectivePath);
      }, 500);
      addToast('success', validFiles.length > 1 ? `${validFiles.length} files uploaded` : `"${validFiles[0].name}" uploaded`);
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
      const token = item.space === 'private' && auth.currentUser ? await auth.currentUser.getIdToken() : null;
      const url = getFileUrl(item.id, true, token);
      const a = document.createElement('a');
      a.href = url;
      a.download = item.name;
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err: any) {
      addToast('error', err.message || 'Failed to download file');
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

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Delete ${selectedIds.length} selected item(s)?`)) return;
    let deletedCount = 0;
    for (const id of selectedIds) {
      try {
        await deleteFileDoc(id);
        deletedCount++;
      } catch {
        // continue deleting remaining
      }
    }
    setSelectedIds([]);
    addToast('success', `Deleted ${deletedCount} item(s)`);
    fetchFiles(effectivePath);
  };

  // Auto-open shared ?file=<docId> link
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
      onDrop={(e) => { e.preventDefault(); setIsDraggingOver(false); if (e.dataTransfer.files.length > 0) uploadFiles(e.dataTransfer.files); }}
      onDragOver={(e) => { e.preventDefault(); setIsDraggingOver(true); }}
      onDragLeave={() => setIsDraggingOver(false)}
    >
      {/* Global Drag Overlay */}
      <AnimatePresence>
        {isDraggingOver && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-primary/10 border-4 border-dashed border-primary/60 flex items-center justify-center pointer-events-none"
          >
            <div className="text-center">
              <Upload size={56} className="text-primary mx-auto mb-3 opacity-90 animate-bounce" />
              <p className="text-xl font-bold text-primary">Drop to upload</p>
              <p className="text-sm text-foreground/60 mt-1">Uploading to {spaceMode === 'private' ? 'Safe Space' : 'Public Hub'}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toast Notifications */}
      <div className="fixed bottom-6 right-6 z-[200] flex flex-col gap-2 items-end pointer-events-none">
        <AnimatePresence>
          {toasts.map(toast => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, x: 60, scale: 0.9 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 60, scale: 0.9 }}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-2xl pointer-events-auto text-sm font-medium ${
                toast.type === 'success' ? 'bg-emerald-500/90 text-white' : 'bg-red-500/90 text-white'
              }`}
            >
              {toast.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
              {toast.message}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Upload Progress Bar */}
      <AnimatePresence>
        {uploadProgress !== null && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            className="fixed bottom-0 left-0 right-0 z-50 bg-secondary/95 backdrop-blur-md border-t border-white/10 p-4"
          >
            <div className="max-w-5xl mx-auto flex items-center gap-4">
              <Loader2 className="animate-spin text-primary shrink-0" size={18} />
              <div className="flex-1">
                <div className="flex justify-between text-sm mb-1.5">
                  <span className="font-medium truncate max-w-xs">
                    {uploadFileName}
                    {isServerWaking && <span className="ml-2 text-xs text-amber-300 font-normal">(Waking storage server ~30s...)</span>}
                  </span>
                  <span className="text-foreground/60 shrink-0 ml-2">{Math.round(uploadProgress)}%</span>
                </div>
                <div className="w-full bg-white/10 rounded-full h-1.5 overflow-hidden">
                  <motion.div className="bg-primary h-full rounded-full" animate={{ width: `${uploadProgress}%` }} />
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Layout */}
      <div className="flex-1 flex flex-col max-w-6xl mx-auto w-full px-4 md:px-8 py-6 gap-5">

        {/* Top Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-panel p-4 sm:px-6 sm:py-4 rounded-2xl flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3.5"
        >
          <div className="flex items-center justify-between sm:justify-start gap-3">
            <div className="flex items-center gap-2.5">
              <button onClick={onBack} title="Back to landing" className="p-2 rounded-xl hover:bg-white/10 text-foreground/40 hover:text-foreground transition-colors shrink-0">
                <ArrowLeft size={18} />
              </button>
              <div className="w-px h-6 bg-white/10 shrink-0" />
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-lg sm:text-xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-primary via-blue-400 to-accent">
                    ZupShare
                  </h1>
                  {spaceMode === 'private' && (
                    <span className="px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-300 border border-violet-500/30 text-[10px] font-semibold flex items-center gap-1">
                      <Lock size={10} /> Safe Space
                    </span>
                  )}
                </div>
                <p className="text-[11px] sm:text-xs text-foreground/50 truncate max-w-[200px] xs:max-w-[260px] sm:max-w-none">
                  {spaceMode === 'public' ? 'Public File Sharing Hub' : `Secured Private Drive (${authUser?.email || 'Protected'})`}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap justify-between sm:justify-end w-full sm:w-auto">
            {/* Space Mode Switcher */}
            <div className="flex bg-white/5 border border-white/10 rounded-xl p-1 text-xs shrink-0">
              <button
                onClick={() => { setSpaceMode('public'); setCurrentPath(''); }}
                className={`px-2.5 sm:px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1 sm:gap-1.5 text-xs ${
                  spaceMode === 'public' ? 'bg-primary text-white shadow' : 'text-foreground/60 hover:text-foreground'
                }`}
              >
                <Globe size={12} className="sm:w-3.5 sm:h-3.5" /> Public
              </button>
              <button
                onClick={() => {
                  if (!authUser) { onOpenAuth(); return; }
                  setSpaceMode('private');
                  setCurrentPath('');
                }}
                className={`px-2.5 sm:px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1 sm:gap-1.5 text-xs ${
                  spaceMode === 'private' ? 'bg-violet-600 text-white shadow' : 'text-foreground/60 hover:text-foreground'
                }`}
              >
                <Lock size={12} className="sm:w-3.5 sm:h-3.5" /> Safe Space 🔒
              </button>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isAdmin && (
                <button
                  onClick={() => setIsAdminMode((v) => !v)}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                    isAdminMode
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      : 'bg-white/5 hover:bg-white/10 border-white/10 text-foreground/70'
                  }`}
                  title="Admin Super-Power: View & delete all files"
                >
                  <ShieldCheck size={13} /> <span className="hidden sm:inline">{isAdminMode ? 'Admin ON' : 'Admin'}</span>
                </button>
              )}

              {authUser ? (
                <button onClick={onLogout} className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-foreground/70 hover:text-foreground text-xs font-medium transition-colors">
                  <LogOut size={12} /> <span className="hidden xs:inline">Logout</span>
                </button>
              ) : (
                <button onClick={onOpenAuth} className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-violet-600/20 hover:bg-violet-600/30 text-violet-300 border border-violet-500/30 text-xs font-semibold transition-colors">
                  <Key size={12} /> <span className="hidden xs:inline">Sign In</span>
                </button>
              )}

              <button onClick={() => setIsFolderModalOpen(true)} className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium transition-colors">
                <Plus size={13} /> <span>Folder</span>
              </button>

              <button onClick={() => setIsUploadModalOpen(true)} className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-primary hover:bg-blue-500 text-white text-xs font-semibold shadow-lg shadow-primary/20 transition-all">
                <Upload size={13} /> <span>Upload</span>
              </button>
            </div>
          </div>
        </motion.div>

        {/* Storage Analytics Widget */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.03 }} className="glass-panel p-4 rounded-2xl border border-white/[0.08]">
          <div className="flex items-center justify-between text-xs text-foreground/70 mb-2.5">
            <div className="flex items-center gap-2">
              <BarChart2 size={14} className="text-primary" />
              <span className="font-semibold text-foreground/90">
                {isAdminMode ? 'Admin Drive Quota' : `Storage Usage (${spaceMode === 'private' ? 'Safe Space' : 'Current Folder'})`}
              </span>
            </div>
            <span className="font-mono text-foreground/50">
              {isAdminMode && driveStats
                ? `${formatSize(driveStats.used)} / ${formatSize(driveStats.limit)} · ${driveStats.totalFiles} files`
                : `${formatSize(storageAnalytics.totalBytes)} total · ${storageAnalytics.fileCount} files`}
            </span>
          </div>

          <div className="h-2 w-full bg-white/10 rounded-full overflow-hidden flex">
            {isAdminMode && driveStats ? (
              <div
                style={{ width: `${Math.min(100, (driveStats.used / driveStats.limit) * 100)}%` }}
                className="bg-amber-400 h-full transition-all"
                title="15 GB Drive Quota Used"
              />
            ) : (
              <>
                {storageAnalytics.photosPct > 0 && <div style={{ width: `${storageAnalytics.photosPct}%` }} className="bg-pink-500 h-full" title="Photos" />}
                {storageAnalytics.videosPct > 0 && <div style={{ width: `${storageAnalytics.videosPct}%` }} className="bg-purple-500 h-full" title="Videos" />}
                {storageAnalytics.docsPct > 0 && <div style={{ width: `${storageAnalytics.docsPct}%` }} className="bg-blue-500 h-full" title="Documents" />}
                {storageAnalytics.archivesPct > 0 && <div style={{ width: `${storageAnalytics.archivesPct}%` }} className="bg-orange-500 h-full" title="Archives" />}
              </>
            )}
          </div>

          {spaceMode === 'private' && authUser && !isAdminMode && (
            <div className="mt-3 px-3 py-2 rounded-xl bg-violet-500/10 border border-violet-500/20 text-[11px] text-violet-200 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5"><Shield size={12} className="text-violet-400 shrink-0" /> On a shared college PC? Remember to click <strong>Logout</strong> when finished.</span>
            </div>
          )}

          {isAdminMode && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-white/10">
              <div className="flex items-center gap-1.5 text-xs">
                {(['all', 'public', 'private'] as const).map((sp) => (
                  <button
                    key={sp}
                    onClick={() => setAdminSpaceFilter(sp)}
                    className={`px-2.5 py-1 rounded-lg capitalize font-medium transition-colors ${
                      adminSpaceFilter === sp
                        ? 'bg-amber-500/30 text-amber-200 border border-amber-500/40'
                        : 'bg-white/5 text-foreground/60 hover:text-foreground'
                    }`}
                  >
                    {sp}
                  </button>
                ))}
              </div>
              {selectedIds.length > 0 && (
                <button
                  onClick={handleBulkDelete}
                  className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/30 text-xs font-semibold"
                >
                  <Trash2 size={12} /> Delete Selected ({selectedIds.length})
                </button>
              )}
            </div>
          )}

          <div className="flex items-center gap-4 mt-2.5 text-[11px] text-foreground/50 flex-wrap">
            <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-pink-500" /> Photos</span>
            <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-purple-500" /> Videos</span>
            <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-blue-500" /> Documents</span>
            <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-orange-500" /> Archives</span>
          </div>
        </motion.div>

        {/* Search & Category Filter Toolbar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-72">
            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-foreground/40" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search files..."
              className="w-full bg-white/5 border border-white/10 rounded-xl pl-9 pr-8 py-2 text-xs outline-none focus:border-primary focus:bg-white/[0.08] transition-all"
            />
            {searchQuery && (
              <button onClick={() => setSearchQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-foreground/40 hover:text-foreground">
                <X size={13} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar w-full sm:w-auto pb-1 sm:pb-0 text-xs shrink-0">
            {(['all', 'photos', 'videos', 'documents', 'archives', 'starred'] as Category[]).map(cat => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-3 py-1.5 rounded-xl font-medium capitalize transition-colors whitespace-nowrap flex items-center gap-1 ${
                  activeCategory === cat
                    ? 'bg-primary text-white shadow'
                    : 'bg-white/5 border border-white/10 text-foreground/60 hover:text-foreground'
                }`}
              >
                {cat === 'starred' && <Star size={11} className="fill-amber-400 text-amber-400" />}
                {cat}
              </button>
            ))}

            <div className="w-px h-5 bg-white/10 mx-1 shrink-0" />

            <button
              onClick={() => setSortBy((s) => (s === 'newest' ? 'name' : s === 'name' ? 'size' : 'newest'))}
              className="px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-foreground/70 hover:text-foreground flex items-center gap-1 whitespace-nowrap"
              title="Change sort order"
            >
              <ArrowUpDown size={12} /> <span className="capitalize">{sortBy}</span>
            </button>

            <div className="flex bg-white/5 border border-white/10 rounded-xl p-0.5 shrink-0">
              <button
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-lg transition-colors ${viewMode === 'grid' ? 'bg-primary text-white' : 'text-foreground/60 hover:text-foreground'}`}
                title="Grid view"
              >
                <LayoutGrid size={13} />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded-lg transition-colors ${viewMode === 'list' ? 'bg-primary text-white' : 'text-foreground/60 hover:text-foreground'}`}
                title="List view"
              >
                <List size={13} />
              </button>
            </div>
          </div>
        </div>

        {/* File Explorer Panel */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="glass-panel rounded-2xl overflow-hidden flex flex-col flex-1 min-h-[480px]">
          {/* Breadcrumbs */}
          <div className="bg-white/[0.03] border-b border-white/[0.07] px-5 py-3 flex items-center gap-1.5 overflow-x-auto whitespace-nowrap text-sm">
            <button onClick={() => setCurrentPath('')} className={`flex items-center gap-1.5 px-2 py-1 rounded-lg transition-colors ${currentPath === '' ? 'text-foreground font-medium' : 'text-foreground/50 hover:text-foreground hover:bg-white/5'}`}>
              <Home size={14} />
              <span>{spaceMode === 'private' ? 'Safe Space Root' : 'Public Root'}</span>
            </button>
            {pathParts.map((part, idx) => (
              <div key={idx} className="flex items-center gap-1.5">
                <ChevronRight size={13} className="text-foreground/25" />
                <button onClick={() => setCurrentPath(pathParts.slice(0, idx + 1).join('/'))} className={`px-2 py-1 rounded-lg transition-colors ${idx === pathParts.length - 1 ? 'text-foreground font-medium' : 'text-foreground/50 hover:text-foreground hover:bg-white/5'}`}>
                  {part}
                </button>
              </div>
            ))}
            <div className="ml-auto text-foreground/30 text-xs shrink-0 pl-4">
              {!loading && <span>{filteredItems.length} item{filteredItems.length !== 1 ? 's' : ''}</span>}
            </div>
          </div>

          {/* Files Grid */}
          <div className="flex-1 p-5">
            {spaceMode === 'private' && !authUser ? (
              <div className="h-full flex flex-col items-center justify-center min-h-[350px] gap-4 text-center">
                <div className="p-5 rounded-3xl bg-violet-500/10 border border-violet-500/20 text-violet-400">
                  <Lock size={48} />
                </div>
                <div>
                  <p className="font-bold text-foreground/80 text-lg">Safe Space Locked</p>
                  <p className="text-xs text-foreground/40 mt-1 max-w-xs">Sign in to your account to access your private encrypted drive.</p>
                </div>
                <button onClick={onOpenAuth} className="px-6 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-semibold text-xs shadow-lg transition-all">
                  Sign In / Create Account
                </button>
              </div>
            ) : loading ? (
              <div className="flex-1 flex items-center justify-center p-12 text-foreground/40 gap-2">
                <Loader2 className="animate-spin text-primary" size={20} />
                <span className="text-xs">Loading items...</span>
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center p-12 text-center my-auto">
                <div className="p-6 rounded-3xl bg-white/[0.03] border border-white/[0.07] mb-3">
                  <FolderOpen size={48} className="text-foreground/20" />
                </div>
                <div>
                  <p className="font-semibold text-foreground/60">No files found</p>
                  <p className="text-sm text-foreground/30 mt-1">Upload a file or adjust your search filter</p>
                </div>
              </div>
            ) : (
              <div className={viewMode === 'grid'
                ? 'grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3'
                : 'flex flex-col gap-2'
              }>
                <AnimatePresence>
                  {filteredItems.map((item, i) => {
                    const fileType = item.isFolder ? null : getFileIcon(item.name);
                    const starred = isStarred(item.fullPath);
                    const isSelected = selectedIds.includes(item.id);
                    const canPreview = !item.isFolder && (isPhoto(item.name) || isVideo(item.name) || isPdf(item.name) || isTextOrCode(item.name));

                    const handleItemClick = () => {
                      if (item.isFolder) {
                        setCurrentPath(item.fullPath.replace(`private/${authUser?.uid}/`, ''));
                      } else if (canPreview) {
                        const idx = items.findIndex(f => f.fullPath === item.fullPath);
                        if (idx !== -1) setLightboxIndex(idx);
                      } else {
                        handleDownload(item);
                      }
                    };

                    if (viewMode === 'list') {
                      return (
                        <motion.div
                          key={item.id}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: i * 0.01, duration: 0.15 }}
                          onClick={handleItemClick}
                          className={`glass rounded-xl px-4 py-2.5 cursor-pointer group hover:border-white/20 hover:bg-white/[0.06] transition-all flex items-center gap-3 ${
                            isSelected ? 'border-amber-400/60 bg-amber-500/10' : ''
                          }`}
                        >
                          {isAdminMode && (
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onClick={(e) => e.stopPropagation()}
                              onChange={() => toggleSelect(item.id)}
                              className="accent-amber-400 rounded shrink-0"
                            />
                          )}
                          <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            item.isFolder ? 'bg-accent/20 text-accent' : `${fileType!.bg} ${fileType!.color}`
                          }`}>
                            {item.isFolder ? <Folder size={16} /> : (() => { const Icon = fileType!.Icon; return <Icon size={16} />; })()}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="font-medium text-xs truncate">{item.name}</p>
                            {isAdminMode && (
                              <p className="text-[10px] text-foreground/40 truncate">
                                {item.space} · {item.ownerEmail || item.ownerUid}
                              </p>
                            )}
                          </div>
                          <span className="text-[11px] font-mono text-foreground/40 shrink-0 hidden sm:inline">
                            {item.isFolder ? 'Folder' : formatSize(item.size)}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            {!item.isFolder && (
                              <>
                                <button
                                  onClick={(e) => { e.stopPropagation(); toggleStar(item.fullPath); }}
                                  className={`p-1.5 rounded-lg border transition-colors ${starred ? 'bg-amber-500/30 text-amber-300 border-amber-500/50' : 'bg-white/10 hover:bg-white/20 text-white/70'}`}
                                >
                                  <Star size={12} fill={starred ? 'currentColor' : 'none'} />
                                </button>
                                <button
                                  onClick={(e) => { e.stopPropagation(); setSharingItem(item); }}
                                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/70 transition-colors"
                                >
                                  <Share2 size={12} />
                                </button>
                                <button
                                  onClick={(e) => { e.stopPropagation(); handleDownload(item); }}
                                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/70 transition-colors"
                                  title="Download"
                                >
                                  <Download size={12} />
                                </button>
                              </>
                            )}
                            {(isAdmin || (authUser && item.ownerUid === authUser.uid)) && (
                              <button
                                onClick={(e) => { e.stopPropagation(); handleDelete(item); }}
                                className="p-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/40 text-red-300 transition-colors"
                                title="Delete"
                              >
                                <Trash2 size={12} />
                              </button>
                            )}
                          </div>
                        </motion.div>
                      );
                    }

                    return (
                      <motion.div
                        key={item.id}
                        initial={{ opacity: 0, scale: 0.92 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: i * 0.015, duration: 0.18 }}
                        whileHover={{ y: -3, scale: 1.02 }}
                        onClick={handleItemClick}
                        className={`glass rounded-xl p-4 cursor-pointer group hover:border-white/20 hover:bg-white/[0.06] hover:shadow-lg transition-all flex flex-col gap-2.5 relative overflow-hidden ${
                          isSelected ? 'border-amber-400/60 bg-amber-500/10' : ''
                        }`}
                      >
                        {isAdminMode && (
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onClick={(e) => e.stopPropagation()}
                            onChange={() => toggleSelect(item.id)}
                            className="absolute top-2 left-2 z-10 accent-amber-400"
                          />
                        )}
                        {/* Star Indicator & Quick Actions */}
                        <div className="absolute top-2 right-2 flex gap-1 z-10 opacity-0 group-hover:opacity-100 transition-opacity">
                          {!item.isFolder && (
                            <>
                              <button
                                onClick={(e) => { e.stopPropagation(); toggleStar(item.fullPath); }}
                                className={`p-1.5 rounded-lg border transition-colors ${starred ? 'bg-amber-500/30 text-amber-300 border-amber-500/50' : 'bg-white/10 hover:bg-white/20 text-white/70'}`}
                              >
                                <Star size={12} fill={starred ? 'currentColor' : 'none'} />
                              </button>
                              <button
                                onClick={(e) => { e.stopPropagation(); setSharingItem(item); }}
                                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/70 transition-colors"
                              >
                                <Share2 size={12} />
                              </button>
                            </>
                          )}
                          {(isAdmin || (authUser && item.ownerUid === authUser.uid)) && (
                            <button
                              onClick={(e) => { e.stopPropagation(); handleDelete(item); }}
                              className="p-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/40 text-red-300 transition-colors"
                              title="Delete"
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>

                        {/* File Icon */}
                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                          item.isFolder ? 'bg-accent/20 text-accent' : `${fileType!.bg} ${fileType!.color}`
                        }`}>
                          {item.isFolder ? <Folder size={20} /> : (() => { const Icon = fileType!.Icon; return <Icon size={20} />; })()}
                        </div>

                        {/* File Details */}
                        <div className="min-w-0">
                          <p className="font-medium text-xs leading-tight line-clamp-2 break-all" title={item.name}>
                            {item.name}
                          </p>
                          {!item.isFolder && item.size !== undefined && (
                            <p className="text-[10px] text-foreground/40 mt-1">{formatSize(item.size)}</p>
                          )}
                          {item.isFolder && (
                            <p className="text-[10px] text-foreground/40 mt-1">Folder</p>
                          )}
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            )}
          </div>
        </motion.div>
      </div>

      <Footer />

      {/* Media Lightbox */}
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

      {/* Share Modal */}
      {sharingItem && (
        <ShareModal item={sharingItem} onClose={() => setSharingItem(null)} addToast={addToast} />
      )}

      {/* Create Folder Modal */}
      <AnimatePresence>
        {isFolderModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/70 backdrop-blur-sm" onClick={(e) => e.target === e.currentTarget && setIsFolderModalOpen(false)}>
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="glass-panel w-full max-w-sm p-6 rounded-2xl relative">
              <button onClick={() => setIsFolderModalOpen(false)} className="absolute top-4 right-4 text-foreground/50 hover:text-foreground"><X size={18} /></button>
              <h3 className="text-base font-bold mb-4">New Folder</h3>
              <form onSubmit={handleCreateFolder}>
                <input type="text" value={newFolderName} onChange={e => setNewFolderName(e.target.value)} placeholder="Folder name" className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm outline-none focus:border-primary" autoFocus />
                <div className="mt-4 flex justify-end gap-2">
                  <button type="button" onClick={() => setIsFolderModalOpen(false)} className="px-4 py-2 text-sm text-foreground/70">Cancel</button>
                  <button type="submit" disabled={!newFolderName.trim()} className="px-5 py-2 rounded-xl bg-primary text-white font-semibold text-sm">Create</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Upload File Modal */}
      <AnimatePresence>
        {isUploadModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/70 backdrop-blur-sm" onClick={(e) => e.target === e.currentTarget && setIsUploadModalOpen(false)}>
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="glass-panel w-full max-w-md p-6 rounded-2xl relative">
              <button onClick={() => setIsUploadModalOpen(false)} className="absolute top-4 right-4 text-foreground/50 hover:text-foreground"><X size={18} /></button>
              <h3 className="text-base font-bold mb-1">Upload File</h3>
              <p className="text-xs text-foreground/50 mb-5">To: {spaceMode === 'private' ? 'Safe Space' : 'Public Root'}</p>
              <div onClick={() => fileInputRef.current?.click()} className="border-2 border-dashed border-white/15 hover:border-primary bg-white/[0.03] rounded-xl p-10 text-center cursor-pointer flex flex-col items-center gap-3">
                <Upload size={28} className="text-primary" />
                <p className="font-semibold text-sm">Click or drop file here</p>
              </div>
              <input type="file" multiple ref={fileInputRef} className="hidden" onChange={(e) => { if (e.target.files && e.target.files.length > 0) uploadFiles(e.target.files); }} />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Root App ────────────────────────────────────────────────────────────────
function App() {
  const [view, setView] = useState<View>(() => {
    return new URLSearchParams(window.location.search).get('file') ? 'app' : 'landing';
  });
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    wakeUpServer();
  }, []);

  const addToast = useCallback((type: 'success' | 'error', message: string) => {
    const id = Date.now().toString();
    setToasts(prev => [...prev, { id, type, message }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 4000);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
    });
    return () => unsubscribe();
  }, []);

  const handleLogout = async () => {
    await signOut(auth);
    setAuthUser(null);
    addToast('success', 'Logged out of Safe Space');
  };

  return (
    <>
      <AnimatePresence mode="wait">
        {view === 'landing' ? (
          <motion.div key="landing" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, y: -20 }} transition={{ duration: 0.3 }}>
            <LandingPage onGetStarted={() => setView('app')} onOpenAuth={() => { setView('app'); setIsAuthModalOpen(true); }} />
          </motion.div>
        ) : (
          <motion.div key="app" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}>
            <FileManager
              onBack={() => setView('landing')}
              authUser={authUser}
              onLogout={handleLogout}
              onOpenAuth={() => setIsAuthModalOpen(true)}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* App Toasts */}
      <div className="fixed bottom-6 right-6 z-[200] flex flex-col gap-2 items-end pointer-events-none">
        <AnimatePresence>
          {toasts.map(toast => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, x: 60, scale: 0.9 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 60, scale: 0.9 }}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-2xl pointer-events-auto text-sm font-medium ${
                toast.type === 'success' ? 'bg-emerald-500/90 text-white' : 'bg-red-500/90 text-white'
              }`}
            >
              {toast.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
              {toast.message}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        addToast={addToast}
        onAuthSuccess={(user) => setAuthUser(user)}
      />
    </>
  );
}

export default App;
