import { useState, useEffect, useMemo } from 'react';
import {
  X, Share2, Copy, Check, QrCode, Globe, ArrowLeft, Star,
  Download, ChevronLeft, ChevronRight, FileText, Loader2, Lock, Eye, EyeOff
} from 'lucide-react';
import { motion } from 'framer-motion';
import QRCode from 'qrcode';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  type User,
} from 'firebase/auth';
import { auth } from '../firebase';
import { fetchFileText, getFileUrl } from '../api';
import {
  type FileItem,
  getFileIcon,
  isPhoto,
  isVideo,
  isPdf,
  isTextOrCode,
  formatSize,
} from '../types';

export function ShareModal({
  item,
  onClose,
  addToast,
}: {
  item: FileItem;
  onClose: () => void;
  addToast: (type: 'success' | 'error', msg: string) => void;
}) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');

  const publicUrl = useMemo(() => getFileUrl(item.id, false), [item.id]);
  const appShareUrl = useMemo(() => `${window.location.origin}/?file=${encodeURIComponent(item.id)}`, [item.id]);

  useEffect(() => {
    QRCode.toDataURL(appShareUrl, { width: 176, margin: 1 }).then(setQrDataUrl).catch(() => setQrDataUrl(''));
  }, [appShareUrl]);

  const copyText = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
    addToast('success', `${label} copied!`);
  };

  const fileType = getFileIcon(item.name);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center px-4 bg-black/60 backdrop-blur-md"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="glass-panel w-full max-w-md p-6 rounded-3xl relative"
      >
        <button onClick={onClose} className="absolute top-4 right-4 p-1.5 rounded-xl hover:bg-black/10 dark:hover:bg-white/10 text-[var(--text-secondary)]">
          <X size={18} />
        </button>

        <div className="flex items-center gap-3 mb-5">
          <div className={`p-3 rounded-2xl ${fileType.bg} ${fileType.color}`}>
            <Share2 size={20} />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-[var(--text-primary)]">Share File</h3>
            <p className="text-xs text-[var(--text-secondary)] truncate">{item.name}</p>
          </div>
        </div>

        <div className="space-y-4">
          {qrDataUrl && (
            <div className="flex items-center gap-4 p-3.5 rounded-2xl glass-card">
              <img src={qrDataUrl} alt="QR Code" className="w-24 h-24 rounded-xl bg-white p-1.5 shrink-0 shadow-sm" />
              <div className="min-w-0 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                  <QrCode size={14} className="text-sky-500" /> Phone to Lab PC
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                  Scan to open this practical directly in ZupShare without typing any URL.
                </p>
                <button
                  onClick={() => copyText(appShareUrl, 'ZupShare link')}
                  className="text-[11px] text-sky-500 hover:underline font-semibold"
                >
                  Copy ZupShare Page Link
                </button>
              </div>
            </div>
          )}

          <div>
            <label className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider block mb-2">
              Direct File Link
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={publicUrl}
                className="flex-1 bg-[var(--surface-input)] border border-[var(--border-glass)] rounded-xl px-3 py-2 text-xs font-mono text-[var(--text-primary)] outline-none select-all"
              />
              <button
                onClick={() => copyText(publicUrl, 'Direct link')}
                className="btn-primary px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0"
              >
                {copiedLink ? <Check size={14} /> : <Copy size={14} />}
                {copiedLink ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/20 text-xs text-sky-600 dark:text-sky-300 flex items-start gap-2 leading-relaxed">
            <Globe size={15} className="shrink-0 mt-0.5" />
            <span>
              {item.space === 'private'
                ? 'Private file: only your signed-in account can view or download this.'
                : 'Public file: anyone with this link or QR code can view or download it.'}
            </span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

export function LightboxModal({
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
  const [previewUrl, setPreviewUrl] = useState('');
  const [textContent, setTextContent] = useState<string | null>(null);
  const [loadingText, setLoadingText] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const previewableItems = useMemo(
    () => items.filter((i) => !i.isFolder && (isPhoto(i.name) || isVideo(i.name) || isPdf(i.name) || isTextOrCode(i.name))),
    [items]
  );
  const currentMediaIndex = useMemo(
    () => previewableItems.findIndex((i) => i.fullPath === currentItem?.fullPath),
    [previewableItems, currentItem]
  );

  useEffect(() => {
    let active = true;
    setTextContent(null);
    if (!currentItem) {
      setPreviewUrl('');
      return;
    }

    const load = async () => {
      const token = currentItem.space === 'private' && auth.currentUser ? await auth.currentUser.getIdToken() : null;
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
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && currentMediaIndex < previewableItems.length - 1) {
        const nextIdx = items.findIndex((i) => i.fullPath === previewableItems[currentMediaIndex + 1].fullPath);
        if (nextIdx !== -1) onNavigate(nextIdx);
      }
      if (e.key === 'ArrowLeft' && currentMediaIndex > 0) {
        const prevIdx = items.findIndex((i) => i.fullPath === previewableItems[currentMediaIndex - 1].fullPath);
        if (prevIdx !== -1) onNavigate(prevIdx);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [currentMediaIndex, previewableItems, items, onNavigate, onClose]);

  if (!currentItem) return null;

  const isImg = isPhoto(currentItem.name);
  const isVid = isVideo(currentItem.name);
  const isPdfDoc = isPdf(currentItem.name);
  const isCodeDoc = isTextOrCode(currentItem.name);

  return (
    <div className="fixed inset-0 z-[150] bg-slate-950/95 backdrop-blur-xl flex flex-col justify-between overflow-hidden text-white">
      <div className="px-4 sm:px-6 py-3.5 flex items-center justify-between border-b border-white/10 bg-black/40">
        <div className="flex items-center gap-3 min-w-0">
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-white/10 text-white/70 hover:text-white">
            <ArrowLeft size={18} />
          </button>
          <div className="min-w-0">
            <h3 className="font-semibold text-sm truncate">{currentItem.name}</h3>
            {currentItem.size !== undefined && <p className="text-xs text-white/50">{formatSize(currentItem.size)}</p>}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isImg && (
            <div className="hidden sm:flex items-center gap-1 bg-white/10 rounded-xl p-1 text-xs">
              <button onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))} className="px-2 py-1 hover:bg-white/10 rounded-lg">-</button>
              <span className="px-1.5 text-white/70">{Math.round(zoom * 100)}%</span>
              <button onClick={() => setZoom((z) => Math.min(3, z + 0.25))} className="px-2 py-1 hover:bg-white/10 rounded-lg">+</button>
            </div>
          )}
          <button
            onClick={() => onToggleStar(currentItem.fullPath)}
            className={`p-2 rounded-xl border ${isStarred(currentItem.fullPath) ? 'bg-amber-500/20 border-amber-500/40 text-amber-400' : 'bg-white/5 border-white/10 text-white/70'}`}
          >
            <Star size={16} fill={isStarred(currentItem.fullPath) ? 'currentColor' : 'none'} />
          </button>
          <button onClick={() => onShare(currentItem)} className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/70">
            <Share2 size={16} />
          </button>
          <button onClick={() => onDownload(currentItem)} className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-slate-950 text-xs font-semibold hover:bg-slate-200">
            <Download size={14} /> <span className="hidden sm:inline">Download</span>
          </button>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-white/10 text-white/70">
            <X size={18} />
          </button>
        </div>
      </div>

      <div className="flex-1 relative flex items-center justify-center p-4">
        {currentMediaIndex > 0 && (
          <button
            onClick={() => {
              const idx = items.findIndex((i) => i.fullPath === previewableItems[currentMediaIndex - 1].fullPath);
              if (idx !== -1) { setZoom(1); onNavigate(idx); }
            }}
            className="absolute left-4 z-20 p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white"
          >
            <ChevronLeft size={22} />
          </button>
        )}

        {isImg ? (
          <img
            src={previewUrl}
            alt={currentItem.name}
            style={{ transform: `scale(${zoom})` }}
            className="max-h-[82vh] max-w-[88vw] object-contain rounded-xl shadow-2xl transition-transform"
          />
        ) : isVid ? (
          <video src={previewUrl} controls autoPlay className="max-h-[82vh] max-w-[88vw] rounded-xl shadow-2xl" />
        ) : isPdfDoc ? (
          <iframe src={previewUrl} title={currentItem.name} className="w-[88vw] h-[82vh] rounded-xl border border-white/10 bg-white" />
        ) : isCodeDoc ? (
          <div className="w-[88vw] max-w-4xl h-[78vh] rounded-2xl bg-[#0d1117] border border-white/15 flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 py-2.5 border-b border-white/10 bg-white/[0.03] flex items-center justify-between">
              <span className="text-xs font-mono text-white/60">{currentItem.name}</span>
              <button
                onClick={() => {
                  if (!textContent) return;
                  navigator.clipboard.writeText(textContent);
                  setCopiedCode(true);
                  setTimeout(() => setCopiedCode(false), 2000);
                }}
                disabled={loadingText || !textContent}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-500/30 text-xs font-semibold"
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
            <FileText size={56} className="text-white/40 mx-auto mb-3" />
            <p className="font-medium">{currentItem.name}</p>
            <p className="text-white/50 text-xs mt-1">Preview not available. Click Download above.</p>
          </div>
        )}

        {currentMediaIndex < previewableItems.length - 1 && (
          <button
            onClick={() => {
              const idx = items.findIndex((i) => i.fullPath === previewableItems[currentMediaIndex + 1].fullPath);
              if (idx !== -1) { setZoom(1); onNavigate(idx); }
            }}
            className="absolute right-4 z-20 p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white"
          >
            <ChevronRight size={22} />
          </button>
        )}
      </div>
    </div>
  );
}

export function AuthModal({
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
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);

  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [signupLoading, setSignupLoading] = useState(false);

  if (!isOpen) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginEmail || !loginPassword) return;
    setLoginLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, loginEmail, loginPassword);
      if (cred.user) {
        addToast('success', 'Logged in to Private Safe Space!');
        onAuthSuccess(cred.user);
        onClose();
      }
    } catch (err: any) {
      addToast('error', err.message || 'Log in failed');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signupEmail || !signupPassword) return;
    setSignupLoading(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, signupEmail, signupPassword);
      if (cred.user) {
        addToast('success', 'Account created! Signed into Private Safe Space.');
        onAuthSuccess(cred.user);
        onClose();
      }
    } catch (err: any) {
      addToast('error', err.message || 'Account creation failed');
    } finally {
      setSignupLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center px-4 py-6 bg-black/60 backdrop-blur-md overflow-y-auto"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="glass-panel w-full max-w-3xl p-6 sm:p-8 rounded-3xl relative my-auto"
      >
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-1.5 rounded-xl hover:bg-black/10 dark:hover:bg-white/10 text-[var(--text-secondary)]"
          aria-label="Close"
        >
          <X size={18} />
        </button>

        <div className="flex items-center gap-3 mb-6 pr-8">
          <div className="p-2.5 rounded-2xl bg-violet-500/15 text-violet-500">
            <Lock size={20} />
          </div>
          <div>
            <h3 className="text-lg font-bold text-[var(--text-primary)]">Private Safe Space Access</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Log in to an existing account or create a new one side-by-side.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Left: Log In (Existing Account) */}
          <form onSubmit={handleLogin} className="glass-card p-5 rounded-2xl flex flex-col gap-4">
            <div>
              <span className="inline-block px-2.5 py-0.5 rounded-md bg-sky-500/15 text-sky-500 text-[10px] font-bold uppercase tracking-wider mb-1.5">
                Existing User
              </span>
              <h4 className="text-base font-bold text-[var(--text-primary)]">Log In</h4>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Already have a ZupShare account? Sign in here.
              </p>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider block mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="student@college.edu"
                className="w-full bg-[var(--surface-input)] border border-[var(--border-glass)] rounded-xl px-3.5 py-2.5 text-sm text-[var(--text-primary)] outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider block mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  type={showLoginPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-[var(--surface-input)] border border-[var(--border-glass)] rounded-xl px-3.5 py-2.5 pr-10 text-sm text-[var(--text-primary)] outline-none focus:border-sky-500"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  {showLoginPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loginLoading}
              className="btn-primary mt-auto w-full py-2.5 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 shadow-sm"
            >
              {loginLoading && <Loader2 size={15} className="animate-spin" />}
              Log In
            </button>
          </form>

          {/* Right: Create Account (New User) */}
          <form onSubmit={handleSignup} className="glass-card p-5 rounded-2xl flex flex-col gap-4 border-violet-500/25">
            <div>
              <span className="inline-block px-2.5 py-0.5 rounded-md bg-violet-500/15 text-violet-500 text-[10px] font-bold uppercase tracking-wider mb-1.5">
                New Student
              </span>
              <h4 className="text-base font-bold text-[var(--text-primary)]">Create Account</h4>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                New to ZupShare? Register your private space here.
              </p>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider block mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                required
                value={signupEmail}
                onChange={(e) => setSignupEmail(e.target.value)}
                placeholder="yourname@gmail.com"
                className="w-full bg-[var(--surface-input)] border border-[var(--border-glass)] rounded-xl px-3.5 py-2.5 text-sm text-[var(--text-primary)] outline-none focus:border-violet-500"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider block mb-1.5">
                Choose Password (6+ chars)
              </label>
              <div className="relative">
                <input
                  type={showSignupPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={signupPassword}
                  onChange={(e) => setSignupPassword(e.target.value)}
                  placeholder="Create a password"
                  className="w-full bg-[var(--surface-input)] border border-[var(--border-glass)] rounded-xl px-3.5 py-2.5 pr-10 text-sm text-[var(--text-primary)] outline-none focus:border-violet-500"
                />
                <button
                  type="button"
                  onClick={() => setShowSignupPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  {showSignupPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={signupLoading}
              className="mt-auto w-full py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors"
            >
              {signupLoading && <Loader2 size={15} className="animate-spin" />}
              Create Account
            </button>
          </form>
        </div>
      </motion.div>
    </div>
  );
}
