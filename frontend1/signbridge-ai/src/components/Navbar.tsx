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
          ? 'bg-[#0B0B0D]/90 backdrop-blur-2xl border-b border-white/10'
          : 'bg-[#0B0B0D]/60 backdrop-blur-md border-b border-white/[0.06]'
      }`}
    >
      <nav aria-label="Primary Navigation" className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-10">
        <div className="flex items-center justify-between h-20">
          {/* Editorial Brand Mark */}
          <Link to="/" className="flex items-center gap-3.5 group">
            <div className="w-10 h-10 rounded-full border border-white/15 bg-[#141417] flex items-center justify-center overflow-hidden group-hover:border-[#D4A874]/60 transition-colors">
              <img
                src={IMAGES.logo}
                alt="SignBridge AI Logo"
                className="w-6 h-6 object-contain"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="flex flex-col">
              <div className="flex items-center gap-2.5">
                <span className="font-display text-lg sm:text-xl font-semibold tracking-[-0.02em] text-[#F5F4F0]">
                  SignBridge AI
                </span>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 text-[10px] font-mono uppercase tracking-[0.18em] text-[#D4A874] border border-[#D4A874]/30 rounded-full">
                  v2.4
                </span>
              </div>
              <span className="hidden sm:block font-mono text-[10px] tracking-[0.16em] uppercase text-[#A19FA8]">
                Accessibility &amp; Vision Suite
              </span>
            </div>
          </Link>

          {/* Center Editorial Links */}
          {!isAppRoute && (
            <div className="hidden lg:flex items-center gap-9 text-xs font-mono uppercase tracking-[0.18em] text-[#A19FA8]">
              <a
                href="#features"
                className="hover:text-[#F5F4F0] transition-colors py-1 border-b border-transparent hover:border-[#D4A874]"
              >
                Modules
              </a>
              <a
                href="#how-it-works"
                className="hover:text-[#F5F4F0] transition-colors py-1 border-b border-transparent hover:border-[#D4A874]"
              >
                Architecture
              </a>
              <a
                href="#accessibility"
                className="hover:text-[#F5F4F0] transition-colors py-1 border-b border-transparent hover:border-[#D4A874]"
              >
                Philosophy
              </a>
              <Link
                to="/translator"
                className="hover:text-[#F5F4F0] transition-colors py-1 border-b border-transparent hover:border-[#D4A874]"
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
              className="px-4 py-2 rounded-full text-[11px] font-mono uppercase tracking-[0.14em] text-red-300 border border-red-500/35 bg-red-500/10 hover:bg-red-500/20 hover:border-red-400 transition-all flex items-center gap-2 cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5 text-red-400" />
              <span>SOS</span>
            </button>

            {isAppRoute ? (
              <button
                onClick={() => navigate('/translator')}
                className="px-5 py-2.5 rounded-full text-xs font-medium tracking-wide text-[#0B0B0D] bg-[#F5F4F0] hover:bg-[#D4A874] transition-colors flex items-center gap-2 cursor-pointer"
              >
                <Hand className="w-3.5 h-3.5" />
                <span>Translator</span>
              </button>
            ) : (
              <button
                onClick={() => navigate('/dashboard')}
                className="px-5 py-2.5 rounded-full text-xs font-medium tracking-wide text-[#0B0B0D] bg-[#F5F4F0] hover:bg-[#D4A874] transition-colors flex items-center gap-2 cursor-pointer group"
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
              className="p-2.5 rounded-full bg-white/[0.04] border border-white/10 text-[#F5F4F0] hover:border-[#D4A874]/50 transition-colors cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile Editorial Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-[#0B0B0D]/98 backdrop-blur-2xl border-b border-white/10 px-5 pt-3 pb-7 space-y-2">
          <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#A19FA8] px-2 pb-1">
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
              className="flex items-center justify-between px-4 py-3 rounded-xl bg-white/[0.03] border border-white/[0.06] text-[#F5F4F0] hover:border-[#D4A874]/40 font-medium text-sm transition-colors"
            >
              <span className="flex items-center gap-3">
                <item.icon className="w-4 h-4 text-[#D4A874]" />
                {item.label}
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[#A19FA8]" />
            </Link>
          ))}
          <Link
            to="/emergency"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center justify-between px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/35 text-red-300 font-semibold text-sm"
          >
            <span className="flex items-center gap-3">
              <ShieldAlert className="w-4 h-4 text-red-400" />
              Emergency Assistance
            </span>
            <span className="font-mono text-[10px] uppercase tracking-widest">SOS</span>
          </Link>
        </div>
      )}
    </header>
  );
};
