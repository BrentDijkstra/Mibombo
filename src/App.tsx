import React, { useEffect, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary, ToastStack } from './components/UI';
import { AppShell } from './components/AppShell';
import { InviteGateScreen, LoadingScreen, LoginScreen } from './components/AuthScreens';
import { OnboardingPage } from './pages/OnboardingPage';
import { GroupHubPage } from './pages/GroupHubPage';
import { MeetupsPage } from './pages/MeetupsPage';
import { ActivitiesPage } from './pages/ActivitiesPage';
import { ChatPage } from './pages/ChatPage';
import { PhotosPage } from './pages/PhotosPage';
import { BirthdaysPage } from './pages/BirthdaysPage';
import { CalendarPage } from './pages/CalendarPage';
import { PotPage } from './pages/PotPage';
import { MybomboPage } from './pages/MybomboPage';
import { AdminPage } from './pages/AdminPage';

function AppContent() {
  const { authReady, accessState, currentMember, activePage, toasts, dismissToast } = useApp();
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const handler = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  const quotaBanner = mapsQuotaExceeded ? (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  ) : null;

  if (!authReady || accessState === 'loading') {
    return <LoadingScreen />;
  }

  if (accessState === 'signed_out') {
    return (
      <>
        {quotaBanner}
        <LoginScreen />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  if (accessState === 'needs_invite' || accessState === 'unverified') {
    return (
      <>
        {quotaBanner}
        <InviteGateScreen />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // Newly invited members fill in their personal onboarding page first
  if (currentMember && currentMember.onboardingCompleted === false) {
    return (
      <>
        {quotaBanner}
        <OnboardingPage />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const renderPage = () => {
    switch (activePage) {
      case 'hub':
        return <GroupHubPage />;
      case 'meetups':
        return <MeetupsPage />;
      case 'chat':
        return <ChatPage />;
      case 'activities':
        return <ActivitiesPage />;
      case 'photos':
        return <PhotosPage />;
      case 'birthdays':
        return <BirthdaysPage />;
      case 'calendar':
        return <CalendarPage />;
      case 'pot':
        return <PotPage />;
      case 'mybombo':
        return <MybomboPage />;
      case 'admin':
        return <AdminPage />;
      default:
        return <GroupHubPage />;
    }
  };

  return (
    <>
      {quotaBanner}
      <AppShell>
        {renderPage()}
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </AppShell>
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppContent />
      </AppProvider>
    </ErrorBoundary>
  );
}
