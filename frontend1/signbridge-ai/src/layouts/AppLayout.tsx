import React, { useState, useEffect } from 'react';
import { Sidebar } from '../components/Sidebar';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  ShieldAlert,
  Globe,
  Menu,
  X,
  Sparkles,
  BookOpen,
  Hand,
  MessageSquare,
  Eye,
  Settings,
  LayoutDashboard,
} from 'lucide-react';
import { IMAGES } from '../assets/images';
import { PageTransition } from '../components/MotionPrimitives';
import { useDialect } from '../context/DialectContext';
import { loadSettings } from '../utils/settings';

interface AppLayoutProps {
  children: React.ReactNode;
  title: string;
  description?: string;
}

export const AppLayout: React.FC<AppLayoutProps> = ({ children, title, description }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileName, setProfileName] = useState<string>(() => loadSettings().profileName);
  const { dialect: selectedLanguage, setDialect: setSelectedLanguage } = useDialect();
  const navigate = useNavigate();
  const location = useLocation();

  const isEmergencyPage = location.pathname === '/emergency';

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    const syncProfile = () => setProfileName(loadSettings().profileName);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('signbridge-settings-updated', syncProfile as EventListener);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('signbridge-settings-updated', syncProfile as EventListener);
    };
  }, []);

  const mobileLinks = [
    { to: '/dashboard', label: 'Accessibility Hub', icon: LayoutDashboard },
    { to: '/conversation', label: 'Two-Way Conversation (ISL)', icon: MessageSquare },
    { to: '/translator', label: 'Sign Translator', icon: Hand },
    { to: '/sign-trainer', label: 'ISL Sign Trainer', icon: Sparkles },
    { to: '/dictionary', label: 'ISL Dictionary', icon: BookOpen },
    { to: '/vision', label: 'Vision Assistant', icon: Eye },
    { to: '/settings', label: 'Preferences', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#FAF3E8] text-[#573D32] flex flex-col md:flex-row font-sans">
      <a
        href="#workspace-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[60] focus:px-4 focus:py-2 focus:rounded-full focus:bg-[#BC6C4C] focus:text-[#FAF3E8] focus:text-xs focus:font-semibold"
      >
        Skip to workspace
      </a>

      {/* Desktop Sidebar */}
      <Sidebar />

      {/* Mobile Top Header */}
      <header className="md:hidden sticky top-0 z-50 bg-[#FAF3E8]/95 backdrop-blur-xl border-b border-[#573D32]/12 px-4 py-3 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl border border-[#573D32]/10 bg-[#FDF9F2] flex items-center justify-center">
            <img src={IMAGES.logo} alt="SignBridge AI" className="w-5 h-5 object-contain" />
          </div>
          <span className="font-display font-semibold text-[#573D32] text-base tracking-tight">
            SignBridge <span className="text-[#BC6C4C] font-mono text-xs">AI</span>
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/emergency')}
            className="p-2 rounded-full bg-[#B83B33]/10 border border-[#B83B33]/35 text-[#B83B33] cursor-pointer"
            title="Emergency SOS"
            aria-label="Open Emergency SOS"
          >
            <ShieldAlert className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close workspace menu' : 'Open workspace menu'}
            className="p-2 rounded-full bg-[#EADBC8]/60 border border-[#573D32]/15 text-[#573D32] cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Menu Drawer + Backdrop */}
      {mobileMenuOpen && (
        <>
          <div
            className="md:hidden fixed inset-0 z-40 bg-[#2C1E18]/35"
            aria-hidden="true"
            onClick={() => setMobileMenuOpen(false)}
          />
          <nav
            aria-label="Mobile Workspace Navigation"
            className="md:hidden fixed inset-x-0 top-[57px] z-50 bg-[#FAF3E8]/98 backdrop-blur-2xl border-b border-[#573D32]/15 p-4 space-y-2 shadow-lg max-h-[80vh] overflow-y-auto"
          >
            {mobileLinks.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3 p-3 rounded-xl bg-[#EADBC8]/45 border border-[#573D32]/10 text-[#573D32] font-medium text-sm"
              >
                <item.icon className="w-4 h-4 text-[#BC6C4C]" /> {item.label}
              </Link>
            ))}
            <Link
              to="/emergency"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-3 p-3 rounded-xl bg-[#B83B33]/10 border border-[#B83B33]/35 text-[#9E2A22] font-semibold text-sm"
            >
              <ShieldAlert className="w-4 h-4 text-[#B83B33]" /> Emergency Assistance
            </Link>
          </nav>
        </>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 md:ml-72 flex flex-col min-h-screen">
        {/* Desktop Editorial Top Bar */}
        <header className="hidden md:flex sticky top-0 z-30 bg-[#FAF3E8]/92 backdrop-blur-2xl border-b border-[#573D32]/10 px-8 py-4 items-center justify-between gap-6">
          <div className="min-w-0">
            <h1 className="font-display text-xl lg:text-2xl font-semibold text-[#573D32] tracking-[-0.02em] flex items-center gap-3 truncate">
              <span>{title}</span>
              {isEmergencyPage && (
                <span className="px-2.5 py-0.5 rounded-full font-mono text-[10px] uppercase tracking-[0.16em] bg-[#B83B33]/12 text-[#9E2A22] border border-[#B83B33]/35">
                  Urgent Mode
                </span>
              )}
            </h1>
            {description && (
              <p className="text-xs text-[#6D5448] mt-0.5 truncate">{description}</p>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Dialect Selector */}
            <div className="relative flex items-center gap-2 bg-[#FDF9F2] border border-[#573D32]/15 rounded-full px-3.5 py-1.5 text-xs text-[#573D32] shadow-xs">
              <Globe className="w-3.5 h-3.5 text-[#BC6C4C]" />
              <label htmlFor="workspace-dialect" className="sr-only">
                Sign Language Dialect
              </label>
              <select
                id="workspace-dialect"
                value={selectedLanguage}
                onChange={(e) => setSelectedLanguage(e.target.value)}
                className="bg-transparent border-none text-xs font-medium text-[#573D32] focus:outline-none cursor-pointer pr-1"
              >
                <option value="Indian Sign Language (ISL)" className="bg-[#FAF3E8] text-[#573D32]">
                  Indian Sign Language (ISL)
                </option>
                <option value="American Sign Language (ASL)" className="bg-[#FAF3E8] text-[#573D32]">
                  American Sign Language (ASL)
                </option>
                <option value="British Sign Language (BSL)" className="bg-[#FAF3E8] text-[#573D32]">
                  British Sign Language (BSL)
                </option>
                <option value="International Sign (IS)" className="bg-[#FAF3E8] text-[#573D32]">
                  International Sign (IS)
                </option>
                <option value="Japanese Sign Language (JSL)" className="bg-[#FAF3E8] text-[#573D32]">
                  Japanese Sign Language (JSL)
                </option>
              </select>
            </div>

            {/* SOS Quick Trigger */}
            <button
              type="button"
              onClick={() => navigate('/emergency')}
              className="px-4 py-1.5 rounded-full font-mono text-[11px] uppercase tracking-[0.14em] text-[#9E2A22] border border-[#B83B33]/35 bg-[#B83B33]/10 hover:bg-[#B83B33]/18 hover:border-[#B83B33]/60 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5 text-[#B83B33]" />
              <span>Emergency SOS</span>
            </button>

            {/* Profile Avatar */}
            <Link
              to="/settings"
              aria-label={`Open preferences for ${profileName}`}
              className="flex items-center gap-2 pl-2 border-l border-[#573D32]/12"
            >
              <img
                src={IMAGES.userAvatar}
                alt={profileName}
                className="w-8 h-8 rounded-full border border-[#BC6C4C]/50 object-cover"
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
