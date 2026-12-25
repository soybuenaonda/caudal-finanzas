import React, { useEffect, useState } from 'react';
import { FinanceProvider } from './context/FinanceContext';
import Layout from './components/Layout';
import QuickTransactionModal from './components/QuickTransactionModal';
import OverviewPage from './pages/OverviewPage';
import MovementsPage from './pages/MovementsPage';
import SavingsPage from './pages/SavingsPage';
import CommitmentsPage from './pages/CommitmentsPage';
import SettingsPage from './pages/SettingsPage';

function AppShell() {
  const [activeTab, setActiveTab] = useState('overview');
  const [quickAddState, setQuickAddState] = useState({ open: false, type: 'expense' });
  const [installPrompt, setInstallPrompt] = useState(null);

  // Capturar evento nativo de instalación PWA (Android / Chrome / Edge)
  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  // Atajo de teclado "N" en escritorio para abrir registro rápido
  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.key.toLowerCase() === 'n' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setQuickAddState({ open: true, type: 'expense' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleOpenQuickAdd = (type = 'expense') => {
    setQuickAddState({ open: true, type });
  };

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  return (
    <>
      <Layout
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onOpenQuickAdd={handleOpenQuickAdd}
      >
        {activeTab === 'overview' && (
          <OverviewPage onNavigate={setActiveTab} onOpenQuickAdd={handleOpenQuickAdd} />
        )}
        {activeTab === 'movements' && <MovementsPage onOpenQuickAdd={handleOpenQuickAdd} />}
        {activeTab === 'savings' && <SavingsPage />}
        {activeTab === 'commitments' && <CommitmentsPage />}
        {activeTab === 'settings' && (
          <SettingsPage installPrompt={installPrompt} onInstallPwa={handleInstallPwa} />
        )}
      </Layout>

      <QuickTransactionModal
        open={quickAddState.open}
        initialType={quickAddState.type}
        onClose={() => setQuickAddState((p) => ({ ...p, open: false }))}
      />
    </>
  );
}

export default function App() {
  return (
    <FinanceProvider>
      <AppShell />
    </FinanceProvider>
  );
}
