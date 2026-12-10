import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { LandingPage } from '../pages/LandingPage';
import { DashboardPage } from '../pages/DashboardPage';
import { SignTranslatorPage } from '../pages/SignTranslatorPage';
import { SignTrainerPage } from '../pages/SignTrainerPage';
import { ConversationPage } from '../pages/ConversationPage';
import { VisionPage } from '../pages/VisionPage';
import { EmergencyPage } from '../pages/EmergencyPage';
import { SettingsPage } from '../pages/SettingsPage';

export const AppRoutes: React.FC = () => {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/dashboard" element={<DashboardPage />} />
      <Route path="/translator" element={<SignTranslatorPage />} />
      <Route path="/sign-trainer" element={<SignTrainerPage />} />
      <Route path="/conversation" element={<ConversationPage />} />
      <Route path="/vision" element={<VisionPage />} />
      <Route path="/emergency" element={<EmergencyPage />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};
