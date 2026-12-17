import { useState } from 'react';
import {
  ArrowRight,
  Lock,
  Globe,
  Code,
  FileText,
  QrCode,
  Shield,
  Zap,
  Check,
  Copy,
  Upload,
  ShieldCheck,
  ChevronDown,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { Navbar } from './Navbar';
import { Footer } from './Footer';

const FAQS = [
  {
    q: 'How do I transfer files on a college lab PC without logging into WhatsApp or Gmail?',
    a: 'Open ZupShare Public Hub without signing in, upload your practicals from your phone, and either open the hub or scan the file QR code on the lab computer.',
  },
  {
    q: 'Are my private practicals safe on ZupShare?',
    a: 'Yes. Private Safe Space is protected by Firebase Authentication, Firestore Security Rules, and token-verified backend streaming—no other student can list or download your private files.',
  },
  {
    q: 'Which file formats can I preview directly in the browser?',
    a: 'You can preview source code (.c, .cpp, .py, .java, .sql, .js, .html, .txt) with one-click Copy Code, plus PDFs, images, videos, Word (.docx), Excel (.xlsx), and PowerPoint (.pptx) files.',
  },
  {
    q: 'Is ZupShare free for students?',
    a: 'Yes. ZupShare is free for students to upload and share practicals and notes up to 5 MB per file.',
  },
];

function WorkspacePreviewCard({ onGetStarted }: { onGetStarted: () => void }) {
  const [tab, setTab] = useState<'public' | 'private'>('public');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const previewFiles =
    tab === 'public'
      ? [
          { id: 'p1', name: 'os_lab_practical4.c', size: '42 KB', tag: 'Code', icon: Code, color: 'text-emerald-500', bg: 'bg-emerald-500/15' },
          { id: 'p2', name: 'dbms_queries.sql', size: '18 KB', tag: 'SQL', icon: Code, color: 'text-sky-500', bg: 'bg-sky-500/15' },
          { id: 'p3', name: 'cn_assignment.pdf', size: '480 KB', tag: 'PDF', icon: FileText, color: 'text-indigo-500', bg: 'bg-indigo-500/15' },
        ]
      : [
          { id: 's1', name: 'my_viva_notes.md', size: '14 KB', tag: 'Private', icon: FileText, color: 'text-violet-500', bg: 'bg-violet-500/15' },
          { id: 's2', name: 'mini_project.zip', size: '1.2 MB', tag: 'Private', icon: Lock, color: 'text-violet-500', bg: 'bg-violet-500/15' },
          { id: 's3', name: 'daa_lab_exam.py', size: '9 KB', tag: 'Private', icon: Code, color: 'text-violet-500', bg: 'bg-violet-500/15' },
        ];

  return (
    <div className="glass-panel rounded-3xl p-5 sm:p-6 shadow-2xl">
      {/* Window Bar */}
      <div className="flex items-center justify-between pb-4 mb-4 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-400/80" />
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/80" />
          <span className="ml-2 text-xs font-mono text-[var(--text-muted)]">zupshare.web.app</span>
        </div>

        {/* Interactive Tab Switch */}
        <div className="flex bg-[var(--surface-input)] border border-[var(--border-subtle)] rounded-xl p-0.5 text-[11px] font-medium">
          <button
            type="button"
            onClick={() => setTab('public')}
            className={`px-2.5 py-1 rounded-lg transition-colors flex items-center gap-1 ${
              tab === 'public' ? 'btn-primary shadow-sm' : 'text-[var(--text-secondary)]'
            }`}
          >
            <Globe size={11} /> Public
          </button>
          <button
            type="button"
            onClick={() => setTab('private')}
            className={`px-2.5 py-1 rounded-lg transition-colors flex items-center gap-1 ${
              tab === 'private' ? 'bg-violet-600 text-white shadow-sm' : 'text-[var(--text-secondary)]'
            }`}
          >
            <Lock size={11} /> Private
          </button>
        </div>
      </div>

      {/* File Rows */}
      <div className="space-y-2.5 mb-4">
        {previewFiles.map((file) => (
          <div
            key={file.id}
            className="glass-card rounded-2xl px-3.5 py-3 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className={`p-2 rounded-xl ${file.bg} ${file.color} shrink-0`}>
                <file.icon size={15} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--text-primary)] truncate">{file.name}</p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {file.size} · {file.tag}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setCopiedId(file.id);
                setTimeout(() => setCopiedId(null), 1500);
              }}
              className="px-2.5 py-1.5 rounded-xl glass-card text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1 shrink-0"
            >
              {copiedId === file.id ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
              <span>{copiedId === file.id ? 'Copied' : 'Share'}</span>
            </button>
          </div>
        ))}
      </div>

      {/* Launch Bar */}
      <button
        type="button"
        onClick={onGetStarted}
        className="w-full p-3 rounded-2xl bg-sky-500/10 hover:bg-sky-500/15 border border-sky-500/25 flex items-center justify-between transition-colors group"
      >
        <span className="flex items-center gap-2 text-xs font-semibold text-sky-600 dark:text-sky-300">
          <Upload size={14} /> Drop practicals or open workspace
        </span>
        <ArrowRight size={14} className="text-sky-500 group-hover:translate-x-1 transition-transform" />
      </button>
    </div>
  );
}

export function LandingPage({
  onGetStarted,
  onOpenAuth,
}: {
  onGetStarted: () => void;
  onOpenAuth: () => void;
}) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar onGetStarted={onGetStarted} onOpenAuth={onOpenAuth} />

      <main className="flex-1">
      {/* ── Hero Section ── */}
      <section className="max-w-6xl mx-auto w-full px-4 sm:px-6 pt-28 sm:pt-32 pb-14 sm:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Copy */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="lg:col-span-7 flex flex-col items-start"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full glass-card text-xs font-medium text-[var(--text-secondary)] mb-5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>Built for College Lab PCs · No WhatsApp or Gmail Login</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08] font-jakarta text-[var(--text-primary)]">
              Share Practicals.
              <br />
              <span className="text-gradient-accent">Keep Your Logins Safe.</span>
            </h1>

            <p className="mt-5 text-base sm:text-lg text-[var(--text-secondary)] max-w-xl leading-relaxed">
              Never sign into your personal WhatsApp or Gmail on a shared college computer again. Upload lab code, PDFs, and notes in seconds—with an instant <strong className="text-[var(--text-primary)] font-semibold">Public Hub</strong> and an isolated <strong className="text-[var(--text-primary)] font-semibold">Private Safe Space</strong>.
            </p>

            <div className="mt-7 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
              <button
                onClick={onGetStarted}
                className="btn-primary flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl font-semibold text-sm sm:text-base shadow-lg hover:-translate-y-0.5 transition-all"
              >
                <span>Open Public Hub</span>
                <ArrowRight size={17} />
              </button>
              <button
                onClick={onOpenAuth}
                className="glass-card flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl font-semibold text-sm sm:text-base text-[var(--text-primary)]"
              >
                <Lock size={16} className="text-violet-500" />
                <span>Private Safe Space</span>
              </button>
            </div>

            {/* Key Specs */}
            <div className="mt-9 grid grid-cols-2 sm:grid-cols-4 gap-5 w-full pt-6 border-t border-[var(--border-subtle)]">
              {[
                { val: '0 Logins', label: 'For Public Lab Hub' },
                { val: '5 MB', label: 'Max Per Practical' },
                { val: '2 Spaces', label: 'Public & Private' },
                { val: 'QR + Code', label: 'In-Browser Preview' },
              ].map((stat) => (
                <div key={stat.label}>
                  <div className="text-lg sm:text-xl font-bold font-jakarta text-[var(--text-primary)]">{stat.val}</div>
                  <div className="text-xs text-[var(--text-muted)] mt-0.5">{stat.label}</div>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Right Interactive Preview */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.1 }}
            className="lg:col-span-5"
          >
            <WorkspacePreviewCard onGetStarted={onGetStarted} />
          </motion.div>
        </div>
      </section>

      {/* ── Supported Formats Strip ── */}
      <section className="py-5 px-6 border-y border-[var(--border-subtle)] bg-[var(--surface-card)]">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-center gap-2.5 sm:gap-3.5 text-xs">
          <span className="font-semibold text-[var(--text-secondary)] uppercase tracking-wider text-[11px] mr-1">
            Instant Preview For:
          </span>
          {['.C / .CPP', '.PY', '.JAVA', '.SQL', '.PDF', '.HTML / .JS', '.ZIP', '.PNG / .JPG'].map((ext) => (
            <span
              key={ext}
              className="px-2.5 py-1 rounded-lg glass-card font-mono text-[11px] font-medium text-[var(--text-primary)]"
            >
              {ext}
            </span>
          ))}
        </div>
      </section>

      {/* ── Features Bento Grid ── */}
      <section id="features" className="py-20 px-6">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-12">
            <span className="inline-block px-3 py-1 rounded-full glass-card text-[11px] font-semibold uppercase tracking-wider text-sky-500 mb-3">
              Why ZupShare
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold font-jakarta text-[var(--text-primary)]">
              Clean, Fast, and Lab-Ready
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[var(--text-secondary)] max-w-lg mx-auto">
              Designed for practical sessions where you just need your code or PDF on screen—fast.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {[
              {
                icon: Globe,
                color: 'text-sky-500',
                bg: 'bg-sky-500/15',
                title: 'Zero-Login Public Hub',
                desc: 'Upload and grab lab manuals, programs, and assignment files on any shared college PC without signing into personal accounts.',
                badge: 'Instant Access',
              },
              {
                icon: Code,
                color: 'text-emerald-500',
                bg: 'bg-emerald-500/15',
                title: 'In-Browser Code & PDF Preview',
                desc: 'Open C, Python, Java, SQL, and PDF files right inside ZupShare and copy code in one click—no editor needed.',
                badge: 'Copy Code',
              },
              {
                icon: QrCode,
                color: 'text-indigo-500',
                bg: 'bg-indigo-500/15',
                title: 'QR Phone-to-PC Transfer',
                desc: 'Every file gets a scannable QR code so you can move practicals between your phone and a lab desktop in two seconds.',
                badge: 'No Typing URLs',
              },
              {
                icon: Shield,
                color: 'text-violet-500',
                bg: 'bg-violet-500/15',
                title: 'Private Safe Space',
                desc: 'Keep your own viva notes and personal practicals locked to your Firebase account—nobody else can list or download them.',
                badge: 'Per-User Isolated',
              },
            ].map((card) => (
              <div key={card.title} className="glass-panel p-7 rounded-3xl flex flex-col gap-3 hover:-translate-y-1 transition-transform">
                <div className="flex items-center justify-between">
                  <div className={`p-3 rounded-2xl ${card.bg} ${card.color}`}>
                    <card.icon size={22} />
                  </div>
                  <span className="px-2.5 py-1 rounded-lg glass-card text-[11px] font-medium text-[var(--text-secondary)]">
                    {card.badge}
                  </span>
                </div>
                <h3 className="text-lg font-bold font-jakarta text-[var(--text-primary)] mt-1">{card.title}</h3>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{card.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── How It Works ── */}
      <section id="how-it-works" className="py-16 px-6">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-10">
            <h2 className="text-2xl sm:text-3xl font-extrabold font-jakarta text-[var(--text-primary)]">How It Works</h2>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">Three simple steps from your phone to the lab PC.</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              { step: '01', icon: Zap, title: 'Drop Your Practicals', desc: 'Drag & drop one or multiple files (up to 5 MB each) into Public Hub or Private Space.' },
              { step: '02', icon: QrCode, title: 'Open Hub or Scan QR', desc: 'Visit ZupShare on the college PC or scan the QR code—no WhatsApp Web login required.' },
              { step: '03', icon: Code, title: 'Preview, Copy & Logout', desc: 'Read PDFs or copy source code directly in the browser, and log out when finished.' },
            ].map((item) => (
              <div key={item.step} className="glass-panel p-6 rounded-3xl flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold text-sky-500">STEP {item.step}</span>
                  <item.icon size={16} className="text-[var(--text-muted)]" />
                </div>
                <h3 className="text-base font-bold font-jakarta text-[var(--text-primary)]">{item.title}</h3>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Security Section ── */}
      <section id="security" className="py-16 px-6">
        <div className="max-w-4xl mx-auto glass-panel p-8 sm:p-12 rounded-3xl text-center">
          <div className="w-12 h-12 rounded-2xl bg-violet-500/15 text-violet-500 flex items-center justify-center mx-auto mb-4">
            <ShieldCheck size={24} />
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold font-jakarta text-[var(--text-primary)] mb-3">
            Private Safe Space, Strictly Isolated
          </h2>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] max-w-lg mx-auto mb-7 leading-relaxed">
            Every private file is protected by Firebase Authentication, Firestore Security Rules, and token-verified backend streaming—so only you can access your private practicals.
          </p>
          <button
            onClick={onOpenAuth}
            className="btn-primary px-7 py-3.5 rounded-2xl font-semibold text-sm shadow-md"
          >
            Enter Safe Space
          </button>
        </div>
      </section>

      {/* ── FAQ Section (Rich SEO Content) ── */}
      <section id="faq" className="py-14 px-6 pb-24">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-10">
            <h2 className="text-2xl sm:text-3xl font-extrabold font-jakarta text-[var(--text-primary)]">
              Frequently Asked Questions
            </h2>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              Everything students ask about sharing practicals safely on campus PCs.
            </p>
          </div>
          <div className="space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="glass-panel rounded-2xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full px-5 py-4 text-left flex items-center justify-between gap-4"
                  >
                    <span className="text-sm font-semibold text-[var(--text-primary)]">{item.q}</span>
                    <ChevronDown
                      size={16}
                      className={`text-[var(--text-secondary)] shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed border-t border-[var(--border-subtle)] pt-3">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
      </main>

      <Footer />
    </div>
  );
}
