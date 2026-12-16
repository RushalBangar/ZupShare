import { Cloud } from 'lucide-react';

export function Footer() {
  return (
    <footer className="w-full border-t border-[var(--border-subtle)] bg-[var(--surface-glass)] backdrop-blur-md mt-auto">
      <div className="max-w-6xl mx-auto px-6 py-10 flex flex-col md:flex-row items-center md:items-start justify-between gap-8">
        <div className="flex flex-col items-center md:items-start gap-2.5 max-w-sm text-center md:text-left">
          <div className="flex items-center gap-2.5">
            <img src="/logo.png" alt="ZupShare Logo" className="w-7 h-7 rounded-lg" />
            <span className="font-bold text-base tracking-tight font-jakarta text-[var(--text-primary)]">
              ZupShare
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Built for college lab PCs. Share practicals, code, and PDFs without logging into your personal accounts on shared computers.
          </p>
        </div>

        <div className="flex flex-wrap justify-center sm:justify-end gap-10 text-xs">
          <div className="flex flex-col items-center md:items-start gap-2">
            <span className="font-semibold text-[var(--text-primary)] uppercase tracking-wider text-[11px]">Platform</span>
            <a href="#features" className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors">Features</a>
            <a href="#how-it-works" className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors">How It Works</a>
            <a href="#security" className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors">Security</a>
          </div>
          <div className="flex flex-col items-center md:items-start gap-2">
            <span className="font-semibold text-[var(--text-primary)] uppercase tracking-wider text-[11px]">Connect</span>
            <a href="https://github.com/RushalBangar" target="_blank" rel="noopener noreferrer" className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors">GitHub</a>
            <a href="https://twitter.com/rushalbangar" target="_blank" rel="noopener noreferrer" className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors">Twitter / X</a>
            <a href="https://linkedin.com/in/rushalbangar" target="_blank" rel="noopener noreferrer" className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors">LinkedIn</a>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-4 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
        <span>© 2026 ZupShare · Created by Rushal Bangar</span>
        <span className="flex items-center gap-1.5">
          <Cloud size={12} /> Powered by Firebase &amp; Google Drive
        </span>
      </div>
    </footer>
  );
}
