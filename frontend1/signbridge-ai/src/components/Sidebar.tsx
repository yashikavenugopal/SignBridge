import React, { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Hand,
  MessageSquareText,
  BookOpen,
  Eye,
  ShieldAlert,
  Settings,
  Sparkles,
  ArrowLeft,
} from 'lucide-react';
import { IMAGES } from '../assets/images';
import { API_BASE_URL } from '../config';
import { loadSettings } from '../utils/settings';

export const Sidebar: React.FC = () => {
  const navigate = useNavigate();
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [classCount, setClassCount] = useState<number | null>(null);
  const [profileName, setProfileName] = useState<string>(() => loadSettings().profileName);

  useEffect(() => {
    let active = true;
    const fetchStatus = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/gesture-status`, {
          signal: AbortSignal.timeout(2500),
        });
        if (!res.ok) throw new Error('offline');
        const data = await res.json();
        if (active) {
          setBackendOnline(true);
          setClassCount(Array.isArray(data.classes) ? data.classes.length : null);
        }
      } catch {
        if (active) setBackendOnline(false);
      }
    };
    fetchStatus();

    const syncProfile = () => setProfileName(loadSettings().profileName);
    window.addEventListener('signbridge-settings-updated', syncProfile as EventListener);
    return () => {
      active = false;
      window.removeEventListener('signbridge-settings-updated', syncProfile as EventListener);
    };
  }, []);

  const navItems = [
    {
      index: '01',
      path: '/dashboard',
      label: 'Accessibility Hub',
      icon: LayoutDashboard,
    },
    {
      index: '02',
      path: '/conversation',
      label: 'Two-Way Conversation',
      icon: MessageSquareText,
      badge: 'ISL Dual',
    },
    {
      index: '03',
      path: '/translator',
      label: 'Sign Translator',
      icon: Hand,
      badge: 'Live',
    },
    {
      index: '04',
      path: '/sign-trainer',
      label: 'ISL Sign Trainer',
      icon: Sparkles,
    },
    {
      index: '05',
      path: '/dictionary',
      label: 'ISL Dictionary',
      icon: BookOpen,
      badge: '14 Cats',
    },
    {
      index: '06',
      path: '/vision',
      label: 'Vision Assistant',
      icon: Eye,
    },
    {
      index: '07',
      path: '/emergency',
      label: 'Emergency SOS',
      icon: ShieldAlert,
      badge: 'SOS',
      isEmergency: true,
    },
    {
      index: '08',
      path: '/settings',
      label: 'Preferences',
      icon: Settings,
    },
  ];

  return (
    <aside
      aria-label="Workspace Sidebar"
      className="w-72 bg-gradient-to-b from-[#F5EBDC] via-[#EFE1CE] to-[#EADBC8] border-r border-[#573D32]/[0.09] flex-col h-screen fixed left-0 top-0 z-40 hidden md:flex"
    >
      {/* Editorial Brand Header */}
      <div className="px-6 py-5 border-b border-[#573D32]/[0.08]">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="flex items-center gap-3.5 text-left w-full group cursor-pointer"
          aria-label="SignBridge AI Home"
        >
          <div className="w-10 h-10 rounded-2xl border border-[#573D32]/10 bg-[#FAF3E8] flex items-center justify-center shrink-0 group-hover:border-[#BC6C4C]/45 transition-colors shadow-[0_2px_10px_-4px_rgba(87,61,50,0.14)]">
            <img
              src={IMAGES.logo}
              alt="SignBridge AI"
              className="w-6 h-6 object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-display text-base font-semibold tracking-[-0.02em] text-[#573D32]">
                SignBridge <span className="font-serif-editorial italic font-normal text-[#BC6C4C]">AI</span>
              </span>
            </div>
            <p className="font-mono text-[9.5px] tracking-[0.15em] uppercase text-[#7C6255] truncate mt-0.5">
              ISL Accessibility Studio
            </p>
          </div>
        </button>
      </div>

      {/* Navigation List */}
      <nav aria-label="Workspace Modules" className="flex-1 overflow-y-auto px-4 py-5 space-y-1">
        <div className="px-3 pb-2.5 font-mono text-[10px] tracking-[0.2em] uppercase text-[#7C6255]">
          Workspace Modules
        </div>

        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) =>
              `flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium transition-all group border ${
                item.isEmergency
                  ? isActive
                    ? 'bg-[#B83B33]/14 text-[#9E2A22] border-[#B83B33]/35 shadow-xs'
                    : 'text-[#9E2A22] border-transparent hover:bg-[#B83B33]/[0.08] hover:border-[#B83B33]/20'
                  : isActive
                  ? 'bg-[#FAF3E8] text-[#573D32] border-[#D4A373]/45 shadow-[0_8px_18px_-10px_rgba(87,61,50,0.22)]'
                  : 'text-[#6D5448] border-transparent hover:text-[#573D32] hover:bg-[#FAF3E8]/55'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`font-mono text-[10px] tracking-wider ${
                      item.isEmergency
                        ? 'text-[#B83B33]'
                        : isActive
                        ? 'text-[#BC6C4C] font-semibold'
                        : 'text-[#7C6255]/75 group-hover:text-[#BC6C4C]'
                    }`}
                  >
                    {item.index}
                  </span>
                  <item.icon
                    className={`w-4 h-4 shrink-0 ${
                      item.isEmergency
                        ? 'text-[#B83B33]'
                        : isActive
                        ? 'text-[#BC6C4C]'
                        : 'text-[#6D5448] group-hover:text-[#573D32]'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </div>
                {item.badge && (
                  <span
                    className={`font-mono text-[9px] uppercase tracking-[0.14em] px-2 py-0.5 rounded-full ${
                      item.isEmergency
                        ? 'bg-[#B83B33]/12 text-[#9E2A22] border border-[#B83B33]/25'
                        : isActive
                        ? 'bg-[#344E41]/10 text-[#344E41] border border-[#344E41]/20'
                        : 'bg-[#573D32]/[0.06] text-[#6D5448]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}

        <div className="pt-4 px-1">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium text-[#6D5448] hover:text-[#573D32] hover:bg-[#FAF3E8]/60 border border-transparent hover:border-[#573D32]/10 transition-all cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <ArrowLeft className="w-3.5 h-3.5 text-[#BC6C4C]" />
              <span>Overview Page</span>
            </span>
          </button>
        </div>
      </nav>

      {/* Live Backend & Model Status (real API state, never fabricated) */}
      <div className="mx-4 mb-3 p-3.5 rounded-2xl bg-[#FAF3E8]/95 border border-[#573D32]/[0.08] shadow-xs">
        <div className="flex items-center justify-between mb-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.15em] text-[#573D32] font-medium">
            Service Status
          </span>
          <span
            className={`inline-flex items-center gap-1.5 font-mono text-[10px] font-medium ${
              backendOnline === true
                ? 'text-[#344E41]'
                : backendOnline === false
                ? 'text-[#9E2A22]'
                : 'text-[#7C6255]'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                backendOnline === true
                  ? 'bg-[#344E41]'
                  : backendOnline === false
                  ? 'bg-[#B83B33]'
                  : 'bg-[#D4A373]'
              }`}
            />
            {backendOnline === true ? 'Connected' : backendOnline === false ? 'Offline' : 'Checking'}
          </span>
        </div>
        <div className="space-y-1 font-mono text-[10px] text-[#6D5448]">
          <div className="flex justify-between">
            <span>Trained Classes</span>
            <span className="text-[#573D32] font-medium">
              {classCount !== null ? `${classCount} active` : '—'}
            </span>
          </div>
        </div>
      </div>

      {/* Profile Footer */}
      <div className="px-5 py-3.5 border-t border-[#573D32]/[0.08] bg-[#EADBC8]/70 flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={IMAGES.userAvatar}
            alt={profileName}
            className="w-8 h-8 rounded-full border border-[#BC6C4C]/45 object-cover shrink-0"
          />
          <div className="min-w-0">
            <h4 className="text-xs font-medium text-[#573D32] truncate">{profileName}</h4>
            <p className="font-mono text-[10px] text-[#7C6255] uppercase tracking-wider">
              Studio Profile
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate('/settings')}
          aria-label="Open preferences"
          className="p-1.5 rounded-full hover:bg-[#FAF3E8] text-[#6D5448] hover:text-[#573D32] transition-colors cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5" />
        </button>
      </div>
    </aside>
  );
};
