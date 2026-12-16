import { Lock, Moon, Sun, ArrowRight } from 'lucide-react';
import { motion } from 'framer-motion';
import { useTheme } from '../theme';

export function ThemeToggleButton() {
  const { theme, toggleTheme } = useTheme();
  return (
    <button
      onClick={toggleTheme}
      aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      className="p-2 rounded-xl glass-card text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
    >
      {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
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
  return (
    <motion.nav
      initial={{ opacity: 0, y: -14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="fixed top-3 sm:top-4 left-1/2 -translate-x-1/2 w-[94%] max-w-6xl rounded-2xl glass-panel z-50 px-4 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-4"
    >
      <a href="/" className="flex items-center gap-2.5 shrink-0">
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

      <div className="flex items-center gap-2 shrink-0">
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
          className="btn-primary flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl text-xs font-semibold shadow-sm"
        >
          <span>Open Hub</span>
          <ArrowRight size={13} />
        </button>
      </div>
    </motion.nav>
  );
}
