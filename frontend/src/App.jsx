import React, { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { VaultProvider, useVault } from './context/VaultContext';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import ToastContainer from './components/ToastContainer';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import AllFilesPage from './pages/AllFilesPage';
import UploadPage from './pages/UploadPage';
import CalendarPage from './pages/CalendarPage';
import CategoriesPage from './pages/CategoriesPage';
import FileDetailsPage from './pages/FileDetailsPage';
import SettingsPage from './pages/SettingsPage';
import ChangePasswordPage from './pages/ChangePasswordPage';

function VaultShell() {
  const { authChecked, isAuthenticated } = useVault();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050814]">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-[#050814] dark:text-slate-100 vault-bg-mesh">
      <Sidebar
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header onOpenMobileMenu={() => setMobileMenuOpen(true)} />
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/files" element={<AllFilesPage />} />
            <Route path="/files/:id" element={<FileDetailsPage />} />
            <Route path="/upload" element={<UploadPage />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/categories" element={<CategoriesPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/change-password" element={<ChangePasswordPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <VaultProvider>
        <VaultShell />
        <ToastContainer />
      </VaultProvider>
    </BrowserRouter>
  );
}
