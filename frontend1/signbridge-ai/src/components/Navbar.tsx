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
  BookOpen,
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
    '/dictionary',
    '/conversation',
    '/vision',
    '/emergency',
    '/settings',
  ].some((path) => location.pathname.startsWith(path));

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${
        scrolled
          ? 'bg-[#FAF3E8]/94 backdrop-blur-2xl border-b border-[#573D32]/[0.08] shadow-[0_8px_32px_-16px_rgba(87,61,50,0.16)]'
          : 'bg-[#FAF3E8]/70 backdrop-blur-md border-b border-transparent'
      }`}
    >
      <nav aria-label="Primary Navigation" className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-10">
        <div className="flex items-center justify-between h-20">
          {/* Editorial Brand Mark */}
          <Link to="/" className="flex items-center gap-3.5 group">
            <div className="w-10 h-10 rounded-2xl border border-[#573D32]/10 bg-[#FDF9F2] flex items-center justify-center overflow-hidden shadow-[0_2px_10px_-3px_rgba(87,61,50,0.12)] group-hover:border-[#BC6C4C]/40 group-hover:scale-[1.03] transition-all duration-300">
              <img
                src={IMAGES.logo}
                alt="SignBridge AI Logo"
                className="w-6 h-6 object-contain"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span className="font-display text-lg sm:text-[1.18rem] font-semibold tracking-[-0.025em] text-[#573D32]">
                  SignBridge <span className="font-serif-editorial italic font-normal text-[#BC6C4C]">AI</span>
                </span>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 text-[9px] font-mono uppercase tracking-[0.18em] text-[#344E41] bg-[#344E41]/[0.08] border border-[#344E41]/15 rounded-full">
                  v2.4
                </span>
              </div>
              <span className="hidden sm:block font-mono text-[9.5px] tracking-[0.18em] uppercase text-[#7C6255]/85">
                Accessibility &amp; Vision Studio
              </span>
            </div>
          </Link>

          {/* Center Editorial Links */}
          {!isAppRoute && (
            <div className="hidden lg:flex items-center gap-8 text-[11px] font-mono uppercase tracking-[0.18em] text-[#7C6255]">
              <a
                href="#features"
                className="hover:text-[#573D32] transition-colors py-1.5 relative after:content-[''] after:absolute after:bottom-0 after:left-0 after:w-0 after:h-[1.5px] after:bg-[#BC6C4C] hover:after:w-full after:transition-all after:duration-300"
              >
                Modules
              </a>
              <a
                href="#how-it-works"
                className="hover:text-[#573D32] transition-colors py-1.5 relative after:content-[''] after:absolute after:bottom-0 after:left-0 after:w-0 after:h-[1.5px] after:bg-[#BC6C4C] hover:after:w-full after:transition-all after:duration-300"
              >
                Architecture
              </a>
              <a
                href="#accessibility"
                className="hover:text-[#573D32] transition-colors py-1.5 relative after:content-[''] after:absolute after:bottom-0 after:left-0 after:w-0 after:h-[1.5px] after:bg-[#BC6C4C] hover:after:w-full after:transition-all after:duration-300"
              >
                Philosophy
              </a>
              <Link
                to="/dictionary"
                className="hover:text-[#573D32] transition-colors py-1.5 relative after:content-[''] after:absolute after:bottom-0 after:left-0 after:w-0 after:h-[1.5px] after:bg-[#BC6C4C] hover:after:w-full after:transition-all after:duration-300"
              >
                Dictionary
              </Link>
              <Link
                to="/translator"
                className="hover:text-[#573D32] transition-colors py-1.5 relative after:content-[''] after:absolute after:bottom-0 after:left-0 after:w-0 after:h-[1.5px] after:bg-[#344E41] hover:after:w-full after:transition-all after:duration-300 inline-flex items-center gap-1.5"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#344E41]" />
                <span>Live Studio</span>
              </Link>
            </div>
          )}

          {/* Action Controls */}
          <div className="hidden sm:flex items-center gap-2.5">
            <button
              onClick={() => navigate('/emergency')}
              aria-label="Open Emergency SOS Assistance"
              className="px-4 py-2 rounded-full text-[11px] font-mono uppercase tracking-[0.14em] text-[#9E2A22] border border-[#B83B33]/25 bg-[#B83B33]/[0.07] hover:bg-[#B83B33]/14 hover:border-[#B83B33]/45 transition-all flex items-center gap-1.5 cursor-pointer active:scale-[0.98]"
            >
              <ShieldAlert className="w-3.5 h-3.5 text-[#B83B33]" />
              <span>SOS</span>
            </button>

            {isAppRoute ? (
              <button
                onClick={() => navigate('/translator')}
                className="px-5 py-2.5 rounded-full text-xs font-medium tracking-wide text-[#FAF3E8] bg-[#BC6C4C] hover:bg-[#A65A3C] shadow-[0_8px_20px_-6px_rgba(188,108,76,0.5)] hover:-translate-y-0.5 active:scale-[0.98] transition-all flex items-center gap-2 cursor-pointer"
              >
                <Hand className="w-3.5 h-3.5" />
                <span>Translator</span>
              </button>
            ) : (
              <button
                onClick={() => navigate('/dashboard')}
                className="px-5 py-2.5 rounded-full text-xs font-medium tracking-wide text-[#FAF3E8] bg-[#BC6C4C] hover:bg-[#A65A3C] shadow-[0_8px_20px_-6px_rgba(188,108,76,0.5)] hover:-translate-y-0.5 active:scale-[0.98] transition-all flex items-center gap-2 cursor-pointer group"
              >
                <span>Open Platform</span>
                <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </button>
            )}
          </div>

          {/* Mobile Drawer Trigger */}
          <div className="lg:hidden flex items-center gap-2">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="p-2.5 rounded-full bg-[#EADBC8]/60 border border-[#573D32]/12 text-[#573D32] hover:border-[#BC6C4C]/50 transition-colors cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile Editorial Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-[#FAF3E8]/98 backdrop-blur-2xl border-b border-[#573D32]/12 px-5 pt-3 pb-7 space-y-2 shadow-[0_20px_40px_-20px_rgba(87,61,50,0.2)]">
          <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#7C6255] px-2 pb-1">
            Platform Navigation
          </div>
          {[
            { to: '/dashboard', label: 'Accessibility Hub', icon: Activity },
            { to: '/conversation', label: 'Two-Way Conversation (ISL)', icon: MessageSquare },
            { to: '/translator', label: 'Sign Translator', icon: Hand },
            { to: '/sign-trainer', label: 'ISL Sign Trainer', icon: Sparkles },
            { to: '/dictionary', label: 'ISL Dictionary', icon: BookOpen },
            { to: '/vision', label: 'Vision Assistant', icon: Eye },
            { to: '/settings', label: 'Settings', icon: Settings },
          ].map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center justify-between px-4 py-3 rounded-2xl bg-[#FDF9F2] border border-[#573D32]/[0.08] text-[#573D32] hover:border-[#BC6C4C]/40 font-medium text-sm transition-colors shadow-2xs"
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
            className="flex items-center justify-between px-4 py-3 rounded-2xl bg-[#B83B33]/[0.08] border border-[#B83B33]/30 text-[#9E2A22] font-semibold text-sm"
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
