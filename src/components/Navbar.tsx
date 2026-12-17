import { useState } from 'react';
import { Lock, Moon, Sun, ArrowRight, Menu, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTheme } from '../theme';

export function ThemeToggleButton({ showLabel = false }: { showLabel?: boolean }) {
  const { theme, toggleTheme } = useTheme();
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      className="p-2 rounded-xl glass-card text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors flex items-center justify-center gap-2 text-xs font-medium"
    >
      {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
      {showLabel && <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>}
    </button>
  );
}

export function Navbar({
  onGetStarted,
  onOpenAuth,
}: {
  onGetStarted: () => void;
  onOpenAuth: () => void;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleMobileNav = (hash: string) => {
    setMobileOpen(false);
    setTimeout(() => {
      const el = document.querySelector(hash);
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }, 120);
  };

  return (
    <motion.nav
      initial={{ opacity: 0, y: -14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      style={mobileOpen ? { background: 'var(--bg-page)' } : undefined}
      className={`fixed top-3 sm:top-4 left-1/2 -translate-x-1/2 w-[94%] max-w-6xl rounded-2xl glass-panel z-50 px-3.5 sm:px-6 py-2.5 sm:py-3 ${
        mobileOpen ? 'shadow-2xl' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2 sm:gap-4">
        <a href="/" className="flex items-center gap-2 shrink-0">
          <img src="/logo.png" alt="ZupShare Logo" className="h-7 w-7 sm:h-8 sm:w-8 rounded-xl object-contain ring-1 ring-black/10 dark:ring-white/15" />
          <span className="font-bold text-base sm:text-lg tracking-tight font-jakarta text-[var(--text-primary)]">
            ZupShare
          </span>
        </a>

        <div className="hidden md:flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)]">
          <a href="#features" className="px-3 py-1.5 rounded-lg hover:text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
            Features
          </a>
          <a href="#how-it-works" className="px-3 py-1.5 rounded-lg hover:text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
            How It Works
          </a>
          <a href="#security" className="px-3 py-1.5 rounded-lg hover:text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
            Security
          </a>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <ThemeToggleButton />
          <button
            onClick={onOpenAuth}
            className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-xl glass-card text-xs font-medium text-[var(--text-primary)]"
          >
            <Lock size={13} className="text-sky-500" />
            <span>Sign In</span>
          </button>
          <button
            onClick={onGetStarted}
            className="btn-primary flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl text-xs font-semibold shadow-sm"
          >
            <span>Open Hub</span>
            <ArrowRight size={13} />
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden p-2 rounded-xl glass-card text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X size={16} /> : <Menu size={16} />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.15 }}
            className="md:hidden border-t border-[var(--border-subtle)] mt-3 pt-3 flex flex-col gap-1.5 text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => handleMobileNav('#features')}
              className="w-full text-left px-3 py-2.5 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/5"
            >
              Features
            </button>
            <button
              type="button"
              onClick={() => handleMobileNav('#how-it-works')}
              className="w-full text-left px-3 py-2.5 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/5"
            >
              How It Works
            </button>
            <button
              type="button"
              onClick={() => handleMobileNav('#security')}
              className="w-full text-left px-3 py-2.5 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/5"
            >
              Security
            </button>
            <button
              type="button"
              onClick={() => { setMobileOpen(false); onOpenAuth(); }}
              className="sm:hidden flex items-center gap-2 px-3 py-2.5 rounded-xl bg-violet-500/10 text-violet-500 font-semibold text-left mt-1"
            >
              <Lock size={14} /> Log In / Create Account
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.nav>
  );
}
