import React, { useState } from 'react';
import { Sidebar } from '../components/Sidebar';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  ShieldAlert,
  Globe,
  Camera,
  Menu,
  X,
  Sparkles,
  Bell,
  Hand,
  MessageSquare,
  Eye,
  Settings,
  LayoutDashboard,
} from 'lucide-react';
import { IMAGES } from '../assets/images';
import { PageTransition } from '../components/MotionPrimitives';

interface AppLayoutProps {
  children: React.ReactNode;
  title: string;
  description?: string;
}

export const AppLayout: React.FC<AppLayoutProps> = ({ children, title, description }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState('Indian Sign Language (ISL)');
  const navigate = useNavigate();
  const location = useLocation();

  const isEmergencyPage = location.pathname === '/emergency';

  return (
    <div className="min-h-screen bg-[#0B0B0D] text-[#F5F4F0] flex flex-col md:flex-row font-sans">
      <a
        href="#workspace-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[60] focus:px-4 focus:py-2 focus:rounded-full focus:bg-[#D4A874] focus:text-[#0B0B0D] focus:text-xs focus:font-semibold"
      >
        Skip to workspace
      </a>

      {/* Desktop Sidebar */}
      <Sidebar />

      {/* Mobile Top Header */}
      <header className="md:hidden sticky top-0 z-50 bg-[#0B0B0D]/95 backdrop-blur-xl border-b border-white/[0.08] px-4 py-3 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full border border-white/15 bg-[#141417] flex items-center justify-center">
            <img
              src={IMAGES.logo}
              alt="SignBridge AI"
              className="w-5 h-5 object-contain"
              referrerPolicy="no-referrer"
            />
          </div>
          <span className="font-display font-semibold text-[#F5F4F0] text-base tracking-tight">
            SignBridge <span className="text-[#D4A874] font-mono text-xs">AI</span>
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate('/emergency')}
            className="p-2 rounded-full bg-red-500/10 border border-red-500/35 text-red-400 cursor-pointer"
            title="Emergency SOS"
            aria-label="Open Emergency SOS"
          >
            <ShieldAlert className="w-4 h-4 animate-pulse" />
          </button>
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close workspace menu' : 'Open workspace menu'}
            className="p-2 rounded-full bg-white/[0.04] border border-white/10 text-[#F5F4F0] cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile Workspace Navigation"
          className="md:hidden fixed inset-x-0 top-[57px] z-40 bg-[#0E0E11]/98 backdrop-blur-2xl border-b border-white/10 p-4 space-y-2"
        >
          {[
            { to: '/dashboard', label: 'Accessibility Hub', icon: LayoutDashboard },
            { to: '/translator', label: 'Sign Translator', icon: Hand },
            { to: '/sign-trainer', label: 'Sign Trainer', icon: Sparkles },
            { to: '/conversation', label: 'Two-Way Conversation', icon: MessageSquare },
            { to: '/vision', label: 'Vision Assistant', icon: Eye },
            { to: '/settings', label: 'Settings', icon: Settings },
          ].map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.04] border border-white/[0.06] text-[#F5F4F0] font-medium text-sm"
            >
              <item.icon className="w-4 h-4 text-[#D4A874]" /> {item.label}
            </Link>
          ))}
          <Link
            to="/emergency"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center gap-3 p-3 rounded-xl bg-red-500/10 border border-red-500/35 text-red-300 font-semibold text-sm"
          >
            <ShieldAlert className="w-4 h-4 text-red-400" /> Emergency Assistance
          </Link>
        </nav>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 md:ml-72 flex flex-col min-h-screen">
        {/* Desktop Editorial Top Bar */}
        <header className="hidden md:flex sticky top-0 z-30 bg-[#0B0B0D]/85 backdrop-blur-2xl border-b border-white/[0.08] px-8 py-4 items-center justify-between gap-6">
          <div className="min-w-0">
            <h1 className="font-display text-xl lg:text-2xl font-semibold text-[#F5F4F0] tracking-[-0.02em] flex items-center gap-3 truncate">
              <span>{title}</span>
              {isEmergencyPage && (
                <span className="px-2.5 py-0.5 rounded-full font-mono text-[10px] uppercase tracking-[0.16em] bg-red-500/15 text-red-300 border border-red-500/40 animate-pulse">
                  Critical Mode
                </span>
              )}
            </h1>
            {description && (
              <p className="text-xs text-[#A19FA8] mt-0.5 truncate">{description}</p>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Dialect Selector */}
            <div className="relative flex items-center gap-2 bg-[#141417] border border-white/10 rounded-full px-3.5 py-1.5 text-xs text-[#F5F4F0]">
              <Globe className="w-3.5 h-3.5 text-[#D4A874]" />
              <label htmlFor="workspace-dialect" className="sr-only">
                Sign Language Dialect
              </label>
              <select
                id="workspace-dialect"
                value={selectedLanguage}
                onChange={(e) => setSelectedLanguage(e.target.value)}
                className="bg-transparent border-none text-xs font-medium text-[#F5F4F0] focus:outline-none cursor-pointer pr-1"
              >
                <option value="Indian Sign Language (ISL)" className="bg-[#141417]">
                  Indian Sign Language (ISL)
                </option>
                <option value="American Sign Language (ASL)" className="bg-[#141417]">
                  American Sign Language (ASL)
                </option>
                <option value="British Sign Language (BSL)" className="bg-[#141417]">
                  British Sign Language (BSL)
                </option>
                <option value="International Sign (ISL)" className="bg-[#141417]">
                  International Sign (ISL)
                </option>
                <option value="Japanese Sign Language (JSL)" className="bg-[#141417]">
                  Japanese Sign Language (JSL)
                </option>
              </select>
            </div>

            {/* Active Camera Status */}
            <div className="hidden xl:flex items-center gap-2 bg-[#141417] border border-white/[0.08] px-3.5 py-1.5 rounded-full text-xs">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <Camera className="w-3.5 h-3.5 text-[#A19FA8]" />
              <span className="text-[#A19FA8] font-mono text-[11px]">1080p • 60fps</span>
            </div>

            {/* SOS Quick Trigger */}
            <button
              onClick={() => navigate('/emergency')}
              className="px-4 py-1.5 rounded-full font-mono text-[11px] uppercase tracking-[0.14em] text-red-300 border border-red-500/35 bg-red-500/10 hover:bg-red-500/20 hover:border-red-400 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5 text-red-400" />
              <span>Emergency SOS</span>
            </button>

            {/* Notifications */}
            <button
              aria-label="System notifications"
              className="p-2 rounded-full bg-[#141417] border border-white/10 hover:border-[#D4A874]/40 transition-colors relative text-[#A19FA8] hover:text-[#F5F4F0] cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 bg-[#D4A874] rounded-full" />
            </button>

            {/* Profile Avatar */}
            <Link
              to="/settings"
              aria-label="Open profile settings"
              className="flex items-center pl-2 border-l border-white/10"
            >
              <img
                src={IMAGES.userAvatar}
                alt="Demo User"
                className="w-8 h-8 rounded-full border border-[#D4A874]/40 object-cover"
                referrerPolicy="no-referrer"
              />
            </Link>
          </div>
        </header>

        {/* Dynamic Page Body */}
        <main id="workspace-main" className="flex-1 p-5 md:p-8 lg:p-10 overflow-y-auto architectural-grid">
          <PageTransition className="max-w-7xl mx-auto">{children}</PageTransition>
        </main>
      </div>
    </div>
  );
};
