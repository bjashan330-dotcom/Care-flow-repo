import {
  BarChart3,
  BookOpen,
  ClipboardList,
  MessageSquare,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { RoleView } from '../data/types';

interface SidebarProps {
  activeRole: RoleView;
  onSelectRole: (role: RoleView) => void;
  openEscalationCount: number;
  waitingQueueCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: RoleView;
  label: string;
  roleTitle: string;
  icon: typeof MessageSquare;
}> = [
  {
    id: 'patient',
    label: 'Patient Assistant',
    roleTitle: 'Visitor & Outpatient',
    icon: MessageSquare,
  },
  {
    id: 'receptionist',
    label: 'Receptionist Desk',
    roleTitle: 'Front-Desk Staff',
    icon: ClipboardList,
  },
  {
    id: 'admin',
    label: 'Admin Analytics',
    roleTitle: 'Hospital Administrator',
    icon: BarChart3,
  },
  {
    id: 'knowledge',
    label: 'Policy Knowledge Base',
    roleTitle: 'Governance & Reference',
    icon: BookOpen,
  },
];

export function Sidebar({
  activeRole,
  onSelectRole,
  openEscalationCount,
  waitingQueueCount,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const content = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      <div className="flex items-center justify-between px-6 h-16 border-b border-slate-200 shrink-0">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          CareFlow Ops
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden p-2 -mr-2 text-slate-500 hover:text-slate-900 rounded-md focus-visible:outline-2 focus-visible:outline-teal-700"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="px-4 py-5 flex-1 overflow-y-auto">
        <p className="px-2 mb-2 text-xs font-medium text-slate-500">
          Role Workspace Switcher
        </p>
        <nav aria-label="Primary role views" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeRole === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectRole(item.id);
                  onCloseMobile();
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-start gap-3 px-3 py-2.5 rounded-lg text-left transition-colors focus-visible:outline-2 focus-visible:outline-teal-700 ${
                  isActive
                    ? 'bg-teal-50/90 text-teal-900'
                    : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                    isActive ? 'text-teal-700' : 'text-slate-400'
                  }`}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold truncate whitespace-nowrap">
                      {item.label}
                    </span>
                    {item.id === 'receptionist' && openEscalationCount > 0 && (
                      <span className="text-xs font-mono tabular-nums font-semibold text-red-700 whitespace-nowrap shrink-0">
                        {openEscalationCount} alert
                        {openEscalationCount === 1 ? '' : 's'}
                      </span>
                    )}
                  </span>
                  <span className="block text-xs text-slate-500 mt-0.5 truncate">
                    {item.roleTitle}
                    {item.id === 'receptionist'
                      ? ` · ${waitingQueueCount} waiting`
                      : ''}
                  </span>
                </span>
              </button>
            );
          })}
        </nav>

        <div className="mt-8 pt-6 border-t border-slate-200 px-2 space-y-3">
          <div className="flex items-start gap-2 text-xs text-slate-600 leading-relaxed">
            <ShieldAlert className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-slate-800">
                Responsible AI Boundary
              </p>
              <p className="mt-1 text-slate-500">
                Administrative support only. No medical diagnosis, no medicine
                advice, and 100% synthetic data.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="px-6 py-4 border-t border-slate-200 text-xs text-slate-500">
        <p className="font-medium text-slate-700">CityCare Community Hospital</p>
        <p className="mt-0.5">Synthetic Operational Prototype</p>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">
        {content}
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Workspace navigation"
        >
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">
            {content}
          </div>
        </div>
      )}
    </>
  );
}
