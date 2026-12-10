import { useEffect, useState } from 'react';
import { AuthScreen } from './components/AuthScreen';
import { BrandLogo } from './components/BrandLogo';
import { ChatWorkspace } from './components/ChatWorkspace';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { FirebaseProvider, useFirebase } from './contexts/FirebaseContext';
import { LanguageProvider } from './contexts/LanguageContext';

function AppShell() {
  const { authReady, user, needsEmailVerification } = useFirebase();
  const [isDark, setIsDark] = useState<boolean>(() => {
    const saved = localStorage.getItem('medj-com-theme') ?? localStorage.getItem('liaison-theme');
    if (saved) return saved === 'dark';
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      localStorage.setItem('medj-com-theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('medj-com-theme', 'light');
    }
  }, [isDark]);

  const toggleTheme = () => setIsDark((v) => !v);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#090D16]">
        <div className="space-y-4 text-center flex flex-col items-center">
          <BrandLogo size="lg" />
          <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
        </div>
      </div>
    );
  }

  if (!user || needsEmailVerification) {
    return <AuthScreen isDark={isDark} onToggleTheme={toggleTheme} />;
  }

  return <ChatWorkspace isDark={isDark} onToggleTheme={toggleTheme} />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <FirebaseProvider>
          <AppShell />
          <OfflineIndicator />
        </FirebaseProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
