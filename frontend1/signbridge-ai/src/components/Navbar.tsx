import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Menu,
  X,
  ShieldAlert,
  ArrowUpRight,
  Activity,
  Hand,
  MessageSquare,
  Eye,
  Settings,
  Sparkles,
} from 'lucide-react';
import { IMAGES } from '../assets/images';

export const Navbar: React.FC = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const isAppRoute = [
    '/dashboard',
    '/translator',
    '/sign-trainer',
    '/conversation',
    '/vision',
    '/emergency',
    '/settings',
  ].some((path) => location.pathname.startsWith(path));

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        scrolled
          ? 'bg-[#FAF3E8]/94 backdrop-blur-2xl border-b border-[#573D32]/12 shadow-[0_8px_30px_-18px_rgba(87,61,50,0.2)]'
          : 'bg-[#FAF3E8]/75 backdrop-blur-md border-b border-[#573D32]/[0.08]'
      }`}
    >
      <nav aria-label="Primary Navigation" className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-10">
        <div className="flex items-center justify-between h-20">
          {/* Editorial Brand Mark */}
          <Link to="/" className="flex items-center gap-3.5 group">
            <div className="w-10 h-10 rounded-full border border-[#D4A373]/50 bg-[#EADBC8]/70 flex items-center justify-center overflow-hidden group-hover:border-[#BC6C4C] transition-colors shadow-xs">
              <img
                src={IMAGES.logo}
                alt="SignBridge AI Logo"
                className="w-6 h-6 object-contain"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="flex flex-col">
              <div className="flex items-center gap-2.5">
                <span className="font-display text-lg sm:text-xl font-semibold tracking-[-0.02em] text-[#573D32]">
                  SignBridge AI
                </span>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 text-[10px] font-mono uppercase tracking-[0.18em] text-[#BC6C4C] bg-[#EADBC8]/60 border border-[#D4A373]/50 rounded-full">
                  v2.4
                </span>
              </div>
              <span className="hidden sm:block font-mono text-[10px] tracking-[0.16em] uppercase text-[#7C6255]">
                Accessibility &amp; Vision Suite
              </span>
            </div>
          </Link>

          {/* Center Editorial Links */}
          {!isAppRoute && (
            <div className="hidden lg:flex items-center gap-9 text-xs font-mono uppercase tracking-[0.18em] text-[#7C6255]">
              <a
                href="#features"
                className="hover:text-[#573D32] transition-colors py-1 border-b border-transparent hover:border-[#BC6C4C]"
              >
                Modules
              </a>
              <a
                href="#how-it-works"
                className="hover:text-[#573D32] transition-colors py-1 border-b border-transparent hover:border-[#BC6C4C]"
              >
                Architecture
              </a>
              <a
                href="#accessibility"
                className="hover:text-[#573D32] transition-colors py-1 border-b border-transparent hover:border-[#BC6C4C]"
              >
                Philosophy
              </a>
              <Link
                to="/translator"
                className="hover:text-[#573D32] transition-colors py-1 border-b border-transparent hover:border-[#BC6C4C]"
              >
                Live Studio
              </Link>
            </div>
          )}

          {/* Action Controls */}
          <div className="hidden sm:flex items-center gap-3">
            <button
              onClick={() => navigate('/emergency')}
              aria-label="Open Emergency SOS Assistance"
              className="px-4 py-2 rounded-full text-[11px] font-mono uppercase tracking-[0.14em] text-[#9E2A22] border border-[#B83B33]/30 bg-[#B83B33]/10 hover:bg-[#B83B33]/18 hover:border-[#B83B33]/60 transition-all flex items-center gap-2 cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5 text-[#B83B33]" />
              <span>SOS</span>
            </button>

            {isAppRoute ? (
              <button
                onClick={() => navigate('/translator')}
                className="px-5 py-2.5 rounded-full text-xs font-medium tracking-wide text-[#FAF3E8] bg-[#BC6C4C] hover:bg-[#A65A3C] shadow-[0_6px_18px_-6px_rgba(188,108,76,0.5)] transition-all flex items-center gap-2 cursor-pointer"
              >
                <Hand className="w-3.5 h-3.5" />
                <span>Translator</span>
              </button>
            ) : (
              <button
                onClick={() => navigate('/dashboard')}
                className="px-5 py-2.5 rounded-full text-xs font-medium tracking-wide text-[#FAF3E8] bg-[#BC6C4C] hover:bg-[#A65A3C] shadow-[0_6px_18px_-6px_rgba(188,108,76,0.5)] transition-all flex items-center gap-2 cursor-pointer group"
              >
                <span>Open Platform</span>
                <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </button>
            )}
          </div>

          {/* Mobile Drawer Trigger */}
          <div className="lg:hidden flex items-center gap-2">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="p-2.5 rounded-full bg-[#EADBC8]/60 border border-[#573D32]/15 text-[#573D32] hover:border-[#BC6C4C]/60 transition-colors cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile Editorial Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-[#FAF3E8]/98 backdrop-blur-2xl border-b border-[#573D32]/15 px-5 pt-3 pb-7 space-y-2 shadow-lg">
          <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#7C6255] px-2 pb-1">
            Platform Navigation
          </div>
          {[
            { to: '/dashboard', label: 'Accessibility Hub', icon: Activity },
            { to: '/translator', label: 'Sign Translator', icon: Hand },
            { to: '/sign-trainer', label: 'Personal Sign Trainer', icon: Sparkles },
            { to: '/conversation', label: 'Two-Way Conversation', icon: MessageSquare },
            { to: '/vision', label: 'Vision Assistant', icon: Eye },
            { to: '/settings', label: 'Settings', icon: Settings },
          ].map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center justify-between px-4 py-3 rounded-xl bg-[#EADBC8]/45 border border-[#573D32]/10 text-[#573D32] hover:border-[#BC6C4C]/50 font-medium text-sm transition-colors"
            >
              <span className="flex items-center gap-3">
                <item.icon className="w-4 h-4 text-[#BC6C4C]" />
                {item.label}
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[#7C6255]" />
            </Link>
          ))}
          <Link
            to="/emergency"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center justify-between px-4 py-3 rounded-xl bg-[#B83B33]/10 border border-[#B83B33]/35 text-[#9E2A22] font-semibold text-sm"
          >
            <span className="flex items-center gap-3">
              <ShieldAlert className="w-4 h-4 text-[#B83B33]" />
              Emergency Assistance
            </span>
            <span className="font-mono text-[10px] uppercase tracking-widest">SOS</span>
          </Link>
        </div>
      )}
    </header>
  );
};
