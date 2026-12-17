import { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { auth } from './firebase';
import { wakeUpServer } from './api';
import { ThemeProvider } from './theme';
import type { Toast, View } from './types';
import { LandingPage } from './components/LandingPage';

const FileManager = lazy(() =>
  import('./components/FileManager').then((m) => ({ default: m.FileManager }))
);
const AuthModal = lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.AuthModal }))
);

function AppContent() {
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
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4000);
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
          <motion.div key="landing" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
            <LandingPage
              onGetStarted={() => setView('app')}
              onOpenAuth={() => {
                setView('app');
                setIsAuthModalOpen(true);
              }}
            />
          </motion.div>
        ) : (
          <motion.div key="app" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
            <Suspense
              fallback={
                <div className="min-h-screen flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
                  <Loader2 className="animate-spin text-sky-500" size={18} />
                  <span>Loading ZupShare workspace...</span>
                </div>
              }
            >
              <FileManager
                onBack={() => setView('landing')}
                authUser={authUser}
                onLogout={handleLogout}
                onOpenAuth={() => setIsAuthModalOpen(true)}
              />
            </Suspense>
          </motion.div>
        )}
      </AnimatePresence>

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

      {isAuthModalOpen && (
        <Suspense fallback={null}>
          <AuthModal
            isOpen={isAuthModalOpen}
            onClose={() => setIsAuthModalOpen(false)}
            addToast={addToast}
            onAuthSuccess={(user) => setAuthUser(user)}
          />
        </Suspense>
      )}
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
}
