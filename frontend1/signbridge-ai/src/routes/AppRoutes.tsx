import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';

const LandingPage = lazy(() =>
  import('../pages/LandingPage').then((m) => ({ default: m.LandingPage }))
);
const DashboardPage = lazy(() =>
  import('../pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const SignTranslatorPage = lazy(() =>
  import('../pages/SignTranslatorPage').then((m) => ({ default: m.SignTranslatorPage }))
);
const SignTrainerPage = lazy(() =>
  import('../pages/SignTrainerPage').then((m) => ({ default: m.SignTrainerPage }))
);
const DictionaryPage = lazy(() =>
  import('../pages/DictionaryPage').then((m) => ({ default: m.DictionaryPage }))
);
const ConversationPage = lazy(() =>
  import('../pages/ConversationPage').then((m) => ({ default: m.ConversationPage }))
);
const VisionPage = lazy(() =>
  import('../pages/VisionPage').then((m) => ({ default: m.VisionPage }))
);
const EmergencyPage = lazy(() =>
  import('../pages/EmergencyPage').then((m) => ({ default: m.EmergencyPage }))
);
const SettingsPage = lazy(() =>
  import('../pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

const RouteFallback: React.FC = () => (
  <div className="min-h-screen bg-[#FAF3E8] text-[#573D32] flex items-center justify-center p-6">
    <div className="flex flex-col items-center gap-3 text-center">
      <div className="w-8 h-8 rounded-full border-2 border-[#BC6C4C] border-t-transparent animate-spin" />
      <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#7C6255]">
        Loading SignBridge Studio...
      </p>
    </div>
  </div>
);

export const AppRoutes: React.FC = () => {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/translator" element={<SignTranslatorPage />} />
        <Route path="/sign-trainer" element={<SignTrainerPage />} />
        <Route path="/dictionary" element={<DictionaryPage />} />
        <Route path="/conversation" element={<ConversationPage />} />
        <Route path="/vision" element={<VisionPage />} />
        <Route path="/emergency" element={<EmergencyPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
};
