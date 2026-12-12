import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Hand,
  MessageSquareText,
  Eye,
  ShieldAlert,
  Settings,
  Sparkles,
  ArrowLeft,
} from 'lucide-react';
import { IMAGES } from '../assets/images';

export const Sidebar: React.FC = () => {
  const navigate = useNavigate();

  const navItems = [
    {
      index: '01',
      path: '/dashboard',
      label: 'Accessibility Hub',
      icon: LayoutDashboard,
      badge: 'Hub',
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
      badge: 'Learn',
    },
    {
      index: '05',
      path: '/vision',
      label: 'Vision Assistant',
      icon: Eye,
      badge: 'Vision',
    },
    {
      index: '06',
      path: '/emergency',
      label: 'Emergency SOS',
      icon: ShieldAlert,
      badge: 'SOS',
      isEmergency: true,
    },
    {
      index: '07',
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
          onClick={() => navigate('/')}
          className="flex items-center gap-3.5 text-left w-full group cursor-pointer"
          aria-label="SignBridge AI Home"
        >
          <div className="w-10 h-10 rounded-2xl border border-[#573D32]/10 bg-[#FAF3E8] flex items-center justify-center shrink-0 group-hover:border-[#BC6C4C]/45 transition-colors shadow-[0_2px_10px_-4px_rgba(87,61,50,0.14)]">
            <img
              src={IMAGES.logo}
              alt="SignBridge AI"
              className="w-6 h-6 object-contain"
              referrerPolicy="no-referrer"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-display text-base font-semibold tracking-[-0.02em] text-[#573D32]">
                SignBridge <span className="font-serif-editorial italic font-normal text-[#BC6C4C]">AI</span>
              </span>
              <span className="font-mono text-[9.5px] text-[#344E41] bg-[#344E41]/10 px-1.5 py-0.5 rounded-full uppercase tracking-widest font-medium">
                v2.4
              </span>
            </div>
            <p className="font-mono text-[9.5px] tracking-[0.15em] uppercase text-[#7C6255] truncate mt-0.5">
              Communication Atelier
            </p>
          </div>
        </button>
      </div>

      {/* Navigation List */}
      <nav className="flex-1 overflow-y-auto px-4 py-5 space-y-1">
        <div className="px-3 pb-2.5 font-mono text-[10px] tracking-[0.2em] uppercase text-[#7C6255]/80">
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
                    ? 'bg-[#B83B33]/14 text-[#9E2A22] border-[#B83B33]/35 shadow-2xs'
                    : 'text-[#9E2A22] border-transparent hover:bg-[#B83B33]/[0.08] hover:border-[#B83B33]/20'
                  : isActive
                  ? 'bg-[#FAF3E8] text-[#573D32] border-[#D4A373]/45 shadow-[0_8px_18px_-10px_rgba(87,61,50,0.22)]'
                  : 'text-[#7C6255] border-transparent hover:text-[#573D32] hover:bg-[#FAF3E8]/55'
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
                        : 'text-[#7C6255]/55 group-hover:text-[#BC6C4C]'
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
                        : 'text-[#7C6255] group-hover:text-[#573D32]'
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
                        : 'bg-[#573D32]/[0.05] text-[#7C6255]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}

        <div className="pt-5 px-3 pb-2 font-mono text-[10px] tracking-[0.2em] uppercase text-[#7C6255]/80">
          Editorial Showcase
        </div>

        <button
          onClick={() => navigate('/')}
          className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium text-[#7C6255] hover:text-[#573D32] hover:bg-[#FAF3E8]/60 border border-transparent hover:border-[#573D32]/10 transition-all cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            <ArrowLeft className="w-3.5 h-3.5 text-[#BC6C4C]" />
            <span>Back to Overview</span>
          </span>
        </button>
      </nav>

      {/* Engine Telemetry */}
      <div className="mx-4 mb-3 p-4 rounded-2xl bg-[#FAF3E8]/95 border border-[#573D32]/[0.08] shadow-[0_6px_18px_-12px_rgba(87,61,50,0.16)]">
        <div className="flex items-center justify-between mb-3">
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#573D32] font-medium">
            Neural Telemetry
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-[#344E41] font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-[#344E41] animate-pulse" />
            60 FPS
          </span>
        </div>
        <div className="space-y-1.5 font-mono text-[10px] text-[#7C6255]">
          <div className="flex justify-between">
            <span>Vision Pipeline</span>
            <span className="text-[#573D32] font-medium">Online</span>
          </div>
          <div className="flex justify-between">
            <span>MediaPipe Latency</span>
            <span className="text-[#BC6C4C] font-medium">12 ms</span>
          </div>
          <div className="flex justify-between">
            <span>Speech Engine</span>
            <span className="text-[#344E41] font-medium">Active</span>
          </div>
        </div>
      </div>

      {/* User Footer */}
      <div className="px-5 py-4 border-t border-[#573D32]/[0.08] bg-[#EADBC8]/70 flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={IMAGES.userAvatar}
            alt="Demo User"
            className="w-8 h-8 rounded-full border border-[#BC6C4C]/45 object-cover shrink-0"
            referrerPolicy="no-referrer"
          />
          <div className="min-w-0">
            <h4 className="text-xs font-medium text-[#573D32] truncate">Demo User</h4>
            <p className="font-mono text-[10px] text-[#BC6C4C] uppercase tracking-wider">
              Studio Profile
            </p>
          </div>
        </div>
        <button
          onClick={() => navigate('/settings')}
          className="p-2 rounded-lg text-[#7C6255] hover:text-[#573D32] hover:bg-[#FAF3E8]/70 transition-colors cursor-pointer"
          title="Account Settings"
          aria-label="Open Settings"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
};
