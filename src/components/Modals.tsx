import { useState, useEffect, useMemo } from 'react';
import {
  X, Share2, Copy, Check, QrCode, Globe, ArrowLeft, Star,
  Download, ChevronLeft, ChevronRight, FileText, Loader2, Lock, Eye, EyeOff
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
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
  isOfficeDoc,
  isTextOrCode,
  formatSize,
} from '../types';

function parseCsvRows(raw: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '"') {
      if (inQuotes && raw[i + 1] === '"') {
        cell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      row.push(cell.trim());
      cell = '';
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && raw[i + 1] === '\n') i++;
      row.push(cell.trim());
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c !== '')) rows.push(row);
  }
  return rows;
}

const CODE_TOKEN_RE =
  /(\/\/.*$|#.*$|--.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:import|export|from|default|const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|class|struct|enum|interface|type|public|private|protected|static|void|int|float|double|char|bool|boolean|string|try|catch|finally|throw|async|await|def|elif|pass|lambda|with|as|in|is|not|and|or|SELECT|FROM|WHERE|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|TABLE|DROP|JOIN|ON|GROUP|BY|ORDER|LIMIT|true|false|null|None|True|False)\b|\b\d+(?:\.\d+)?\b)/gm;

function renderHighlightedLine(line: string) {
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  CODE_TOKEN_RE.lastIndex = 0;

  while ((match = CODE_TOKEN_RE.exec(line)) !== null) {
    if (match.index > lastIndex) {
      parts.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    let cls = 'text-violet-400 font-medium';
    if (token.startsWith('//') || token.startsWith('--') || (token.startsWith('#') && !token.startsWith('#include'))) {
      cls = 'text-slate-500 italic';
    } else if (token.startsWith('"') || token.startsWith("'") || token.startsWith('`')) {
      cls = 'text-emerald-400';
    } else if (/^\d/.test(token)) {
      cls = 'text-amber-300';
    } else if (token.startsWith('#include') || token.startsWith('#define')) {
      cls = 'text-sky-400';
    }
    parts.push(
      <span key={`${match.index}-${token}`} className={cls}>
        {token}
      </span>
    );
    lastIndex = match.index + token.length;
  }

  if (lastIndex < line.length) {
    parts.push(line.slice(lastIndex));
  }
  return parts.length > 0 ? parts : ' ';
}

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
  const [csvRawMode, setCsvRawMode] = useState(false);
  const [officeViewer, setOfficeViewer] = useState<'microsoft' | 'google'>('microsoft');

  const previewableItems = useMemo(
    () => items.filter((i) => !i.isFolder && (isPhoto(i.name) || isVideo(i.name) || isPdf(i.name) || isOfficeDoc(i.name) || isTextOrCode(i.name))),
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
  const isOffice = isOfficeDoc(currentItem.name);
  const isCodeDoc = isTextOrCode(currentItem.name);

  const publicFileUrl = getFileUrl(currentItem.id, false);
  const officeEmbedUrl =
    officeViewer === 'microsoft'
      ? `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(publicFileUrl)}`
      : `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(publicFileUrl)}`;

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
        ) : isOffice ? (
          currentItem.space === 'private' ? (
            <div className="text-center p-8 rounded-2xl bg-white/5 border border-white/10 max-w-md">
              <FileText size={52} className="text-violet-400 mx-auto mb-3" />
              <p className="font-semibold text-base">{currentItem.name}</p>
              <p className="text-white/60 text-xs mt-2 leading-relaxed">
                Office documents in Private Safe Space stay strictly private and are not sent to external viewers. Click Download to open securely on your device.
              </p>
              <button
                onClick={() => onDownload(currentItem)}
                className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-slate-950 text-xs font-semibold hover:bg-slate-200"
              >
                <Download size={14} /> Download File
              </button>
            </div>
          ) : (
            <div className="w-[88vw] h-[82vh] flex flex-col gap-2">
              <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs">
                <span className="text-white/60">Document Preview ({officeViewer === 'microsoft' ? 'Office Viewer' : 'Google Docs Viewer'})</span>
                <button
                  onClick={() => setOfficeViewer((v) => (v === 'microsoft' ? 'google' : 'microsoft'))}
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-medium"
                >
                  Switch to {officeViewer === 'microsoft' ? 'Google Viewer' : 'Office Viewer'}
                </button>
              </div>
              <iframe src={officeEmbedUrl} title={currentItem.name} className="w-full flex-1 rounded-xl border border-white/10 bg-white" />
            </div>
          )
        ) : isCodeDoc ? (
          <div className="w-[88vw] max-w-4xl h-[78vh] rounded-2xl bg-[#0d1117] border border-white/15 flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 py-2.5 border-b border-white/10 bg-white/[0.03] flex items-center justify-between gap-2">
              <span className="text-xs font-mono text-white/60 truncate">{currentItem.name}</span>
              <div className="flex items-center gap-2 shrink-0">
                {currentItem.name.toLowerCase().endsWith('.csv') && (
                  <button
                    onClick={() => setCsvRawMode((r) => !r)}
                    className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium"
                  >
                    {csvRawMode ? 'Table View' : 'Raw Text'}
                  </button>
                )}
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
            </div>
            <div className="flex-1 overflow-auto p-4">
              {loadingText ? (
                <div className="h-full flex items-center justify-center text-white/50 gap-2 text-xs">
                  <Loader2 className="animate-spin" size={16} /> Loading preview...
                </div>
              ) : currentItem.name.toLowerCase().endsWith('.csv') && !csvRawMode && textContent ? (
                (() => {
                  const rows = parseCsvRows(textContent);
                  const header = rows[0] || [];
                  const body = rows.slice(1);
                  return (
                    <div className="overflow-auto border border-white/10 rounded-xl">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-white/[0.06] sticky top-0">
                          <tr>
                            {header.map((col, idx) => (
                              <th key={idx} className="px-3 py-2 font-semibold text-sky-300 border-b border-white/10 whitespace-nowrap">
                                {col}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {body.map((r, rIdx) => (
                            <tr key={rIdx} className="hover:bg-white/[0.03] border-b border-white/[0.05]">
                              {header.map((_, cIdx) => (
                                <td key={cIdx} className="px-3 py-2 text-slate-200 whitespace-nowrap">
                                  {r[cIdx] ?? ''}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })()
              ) : (
                <pre className="text-xs sm:text-sm font-mono text-slate-200 leading-relaxed select-text">
                  {(textContent || '').split('\n').map((line, idx) => (
                    <div key={idx} className="flex gap-4 hover:bg-white/[0.03] px-1 rounded">
                      <span className="w-8 text-right text-slate-600 select-none shrink-0">{idx + 1}</span>
                      <code className="whitespace-pre-wrap break-words flex-1">{renderHighlightedLine(line)}</code>
                    </div>
                  ))}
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
  const [mode, setMode] = useState<'login' | 'signup'>('login');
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

  const isSignup = mode === 'signup';

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center px-4 py-6 bg-black/60 backdrop-blur-md overflow-y-auto"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="glass-panel w-full max-w-3xl rounded-3xl relative overflow-hidden my-auto"
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-30 p-2 rounded-xl bg-black/10 dark:bg-white/10 hover:bg-black/20 dark:hover:bg-white/20 text-[var(--text-primary)]"
          aria-label="Close"
        >
          <X size={16} />
        </button>

        {/* Mobile Mode Switcher */}
        <div className="md:hidden px-6 pt-6 pb-2">
          <div className="flex bg-[var(--surface-input)] border border-[var(--border-subtle)] rounded-xl p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`flex-1 py-2 rounded-lg transition-colors ${
                !isSignup ? 'btn-primary shadow-sm' : 'text-[var(--text-secondary)]'
              }`}
            >
              Log In
            </button>
            <button
              type="button"
              onClick={() => setMode('signup')}
              className={`flex-1 py-2 rounded-lg transition-colors ${
                isSignup ? 'bg-violet-600 text-white shadow-sm' : 'text-[var(--text-secondary)]'
              }`}
            >
              Create Account
            </button>
          </div>
        </div>

        {/* Desktop Split Sliding Container */}
        <div className="relative grid grid-cols-1 md:grid-cols-2 min-h-[420px]">
          {/* Left Side: Log In Form */}
          <div className={`p-7 sm:p-8 flex flex-col justify-center ${isSignup ? 'hidden md:flex' : 'flex'}`}>
            <AnimatePresence mode="wait">
              {!isSignup && (
                <motion.form
                  key="login-form"
                  initial={{ opacity: 0, x: -24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -24 }}
                  transition={{ duration: 0.25 }}
                  onSubmit={handleLogin}
                  className="flex flex-col gap-4"
                >
                  <div>
                    <span className="inline-block px-2.5 py-0.5 rounded-md bg-sky-500/15 text-sky-500 text-[10px] font-bold uppercase tracking-wider mb-1.5">
                      Existing User
                    </span>
                    <h3 className="text-xl font-bold font-jakarta text-[var(--text-primary)]">Log In</h3>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                      Access your Private Safe Space.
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
                    className="btn-primary mt-2 w-full py-2.5 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 shadow-sm"
                  >
                    {loginLoading && <Loader2 size={15} className="animate-spin" />}
                    Log In
                  </button>
                </motion.form>
              )}
            </AnimatePresence>
          </div>

          {/* Right Side: Create Account Form */}
          <div className={`p-7 sm:p-8 flex flex-col justify-center ${!isSignup ? 'hidden md:flex' : 'flex'}`}>
            <AnimatePresence mode="wait">
              {isSignup && (
                <motion.form
                  key="signup-form"
                  initial={{ opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 24 }}
                  transition={{ duration: 0.25 }}
                  onSubmit={handleSignup}
                  className="flex flex-col gap-4"
                >
                  <div>
                    <span className="inline-block px-2.5 py-0.5 rounded-md bg-violet-500/15 text-violet-500 text-[10px] font-bold uppercase tracking-wider mb-1.5">
                      New Student
                    </span>
                    <h3 className="text-xl font-bold font-jakarta text-[var(--text-primary)]">Create Account</h3>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                      Set up your private student drive.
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
                    className="mt-2 w-full py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors"
                  >
                    {signupLoading && <Loader2 size={15} className="animate-spin" />}
                    Create Account
                  </button>
                </motion.form>
              )}
            </AnimatePresence>
          </div>

          {/* Sliding Overlay Panel (Desktop) */}
          <motion.div
            animate={{ x: isSignup ? '0%' : '100%' }}
            transition={{ type: 'spring', stiffness: 280, damping: 28 }}
            className="hidden md:flex absolute top-0 left-0 w-1/2 h-full z-20 p-8 flex-col items-center justify-center text-center text-white bg-[#0b101d]/95 backdrop-blur-2xl border-r border-l border-white/10 overflow-hidden shadow-2xl"
          >
            {/* Subtle ambient glow orbs */}
            <div className="absolute -top-16 -left-16 w-48 h-48 rounded-full bg-sky-500/20 blur-3xl pointer-events-none" />
            <div className="absolute -bottom-16 -right-16 w-48 h-48 rounded-full bg-violet-500/25 blur-3xl pointer-events-none" />

            <div className="relative z-10 flex flex-col items-center">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.06] border border-white/10 text-[11px] font-medium text-sky-300 mb-5">
                <Lock size={12} />
                <span>Private Safe Space</span>
              </div>

              <AnimatePresence mode="wait">
                {isSignup ? (
                  <motion.div
                    key="overlay-login"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-3"
                  >
                    <h4 className="text-2xl font-extrabold font-jakarta tracking-tight">Welcome Back</h4>
                    <p className="text-xs text-slate-300 leading-relaxed max-w-[240px] mx-auto">
                      Already registered? Log in to access your private practicals and notes.
                    </p>
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => setMode('login')}
                        className="px-6 py-2.5 rounded-xl bg-white hover:bg-slate-200 text-slate-950 text-xs font-semibold shadow-lg transition-all"
                      >
                        ← Go to Log In
                      </button>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="overlay-signup"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-3"
                  >
                    <h4 className="text-2xl font-extrabold font-jakarta tracking-tight">New Here?</h4>
                    <p className="text-xs text-slate-300 leading-relaxed max-w-[240px] mx-auto">
                      Create a free private account so nobody else on campus can view your files.
                    </p>
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => setMode('signup')}
                        className="px-6 py-2.5 rounded-xl bg-white hover:bg-slate-200 text-slate-950 text-xs font-semibold shadow-lg transition-all"
                      >
                        Create Account →
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </div>
      </motion.div>
    </div>
  );
}
