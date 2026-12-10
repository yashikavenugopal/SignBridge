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
      path: '/translator',
      label: 'Sign Translator',
      icon: Hand,
      badge: 'Live',
    },
    {
      index: '03',
      path: '/sign-trainer',
      label: 'Sign Trainer',
      icon: Sparkles,
      badge: 'Train',
    },
    {
      index: '04',
      path: '/conversation',
      label: 'Conversation',
      icon: MessageSquareText,
      badge: 'Speech',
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
      className="w-72 bg-[#0E0E11] border-r border-white/[0.08] flex-col h-screen fixed left-0 top-0 z-40 hidden md:flex"
    >
      {/* Editorial Brand Header */}
      <div className="px-6 py-5 border-b border-white/[0.08]">
        <button
          onClick={() => navigate('/')}
          className="flex items-center gap-3.5 text-left w-full group cursor-pointer"
          aria-label="SignBridge AI Home"
        >
          <div className="w-10 h-10 rounded-full border border-white/15 bg-[#16161A] flex items-center justify-center shrink-0 group-hover:border-[#D4A874]/60 transition-colors">
            <img
              src={IMAGES.logo}
              alt="SignBridge AI"
              className="w-6 h-6 object-contain"
              referrerPolicy="no-referrer"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-display text-base font-semibold tracking-[-0.02em] text-[#F5F4F0]">
                SignBridge AI
              </span>
              <span className="font-mono text-[10px] text-[#D4A874] uppercase tracking-widest">
                v2.4
              </span>
            </div>
            <p className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#A19FA8] truncate">
              Communication Atelier
            </p>
          </div>
        </button>
      </div>

      {/* Navigation List */}
      <nav className="flex-1 overflow-y-auto px-4 py-5 space-y-1">
        <div className="px-3 pb-2.5 font-mono text-[10px] tracking-[0.2em] uppercase text-[#A19FA8]/70">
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
                    ? 'bg-red-500/15 text-red-200 border-red-500/40'
                    : 'text-red-300/90 border-transparent hover:bg-red-500/10 hover:border-red-500/25'
                  : isActive
                  ? 'bg-[#19191E] text-[#F5F4F0] border-[#D4A874]/40 shadow-sm'
                  : 'text-[#A19FA8] border-transparent hover:text-[#F5F4F0] hover:bg-white/[0.03]'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`font-mono text-[10px] tracking-wider ${
                      item.isEmergency
                        ? 'text-red-400'
                        : isActive
                        ? 'text-[#D4A874]'
                        : 'text-[#A19FA8]/50 group-hover:text-[#D4A874]'
                    }`}
                  >
                    {item.index}
                  </span>
                  <item.icon
                    className={`w-4 h-4 shrink-0 ${
                      item.isEmergency
                        ? 'text-red-400'
                        : isActive
                        ? 'text-[#D4A874]'
                        : 'text-[#A19FA8] group-hover:text-[#F5F4F0]'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </div>
                {item.badge && (
                  <span
                    className={`font-mono text-[9px] uppercase tracking-[0.14em] px-2 py-0.5 rounded-full ${
                      item.isEmergency
                        ? 'bg-red-500/20 text-red-300 border border-red-500/35'
                        : isActive
                        ? 'bg-[#D4A874]/15 text-[#D4A874] border border-[#D4A874]/30'
                        : 'bg-white/[0.04] text-[#A19FA8]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}

        <div className="pt-5 px-3 pb-2 font-mono text-[10px] tracking-[0.2em] uppercase text-[#A19FA8]/70">
          Editorial Showcase
        </div>

        <button
          onClick={() => navigate('/')}
          className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium text-[#A19FA8] hover:text-[#F5F4F0] hover:bg-white/[0.03] border border-transparent hover:border-white/[0.08] transition-all cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            <ArrowLeft className="w-3.5 h-3.5 text-[#D4A874]" />
            <span>Back to Overview</span>
          </span>
        </button>
      </nav>

      {/* Engine Telemetry */}
      <div className="mx-4 mb-3 p-4 rounded-2xl bg-[#141417] border border-white/[0.08]">
        <div className="flex items-center justify-between mb-3">
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#F5F4F0]">
            Neural Telemetry
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-emerald-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            60 FPS
          </span>
        </div>
        <div className="space-y-1.5 font-mono text-[10px] text-[#A19FA8]">
          <div className="flex justify-between">
            <span>Vision Pipeline</span>
            <span className="text-[#F5F4F0]">Online</span>
          </div>
          <div className="flex justify-between">
            <span>MediaPipe Latency</span>
            <span className="text-[#38BDF8]">12 ms</span>
          </div>
          <div className="flex justify-between">
            <span>Speech Engine</span>
            <span className="text-emerald-400">Active</span>
          </div>
        </div>
      </div>

      {/* User Footer */}
      <div className="px-5 py-4 border-t border-white/[0.08] bg-[#0B0B0D]/70 flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={IMAGES.userAvatar}
            alt="Demo User"
            className="w-8 h-8 rounded-full border border-[#D4A874]/40 object-cover shrink-0"
            referrerPolicy="no-referrer"
          />
          <div className="min-w-0">
            <h4 className="text-xs font-medium text-[#F5F4F0] truncate">Demo User</h4>
            <p className="font-mono text-[10px] text-[#D4A874] uppercase tracking-wider">
              Studio Profile
            </p>
          </div>
        </div>
        <button
          onClick={() => navigate('/settings')}
          className="p-2 rounded-lg text-[#A19FA8] hover:text-[#F5F4F0] hover:bg-white/[0.05] transition-colors cursor-pointer"
          title="Account Settings"
          aria-label="Open Settings"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
};
