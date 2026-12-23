import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  LogOut,
  Pencil,
  Plus,
  UserCircle,
  Users,
} from 'lucide-react';
import type { Student } from '../types/escore.ts';

interface HeaderProfileMenuProps {
  activeStudent: Student;
  students: Student[];
  onMyProfile: () => void;
  onEditProfile: () => void;
  onSwitchStudent: (studentId: string) => void;
  onAddStudent: () => void;
  onLogOut: () => void;
}

const AVATAR_BG: Record<string, string> = {
  blue: 'bg-blue-700 text-white',
  violet: 'bg-violet-700 text-white',
  cyan: 'bg-cyan-600 text-white',
  emerald: 'bg-emerald-700 text-white',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'S';
  return parts
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function getProfileMeta(student: Student): string {
  const parts: string[] = [student.educationLevel];
  if (student.streamOrBranch) parts.push(student.streamOrBranch);
  return parts.join(' · ');
}

export function HeaderProfileMenu({
  activeStudent,
  students,
  onMyProfile,
  onEditProfile,
  onSwitchStudent,
  onAddStudent,
  onLogOut,
}: HeaderProfileMenuProps) {
  const [open, setOpen] = useState(false);
  const [showSwitchList, setShowSwitchList] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
        setShowSwitchList(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        setShowSwitchList(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const avatarClass = AVATAR_BG[activeStudent.avatarColor ?? 'blue'] ?? AVATAR_BG.blue;
  const metaLine = getProfileMeta(activeStudent);

  const closeMenu = () => {
    setOpen(false);
    setShowSwitchList(false);
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Active student profile: ${activeStudent.name}, ${metaLine}`}
        onClick={() => {
          setOpen((prev) => {
            if (prev) setShowSwitchList(false);
            return !prev;
          });
        }}
        className="flex items-center gap-2.5 pl-1.5 pr-2.5 py-1.5 rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-[#0F192E] hover:bg-slate-50 dark:hover:bg-[#15223D] hover:border-slate-300 dark:hover:border-slate-600 shadow-xs transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/70"
      >
        <span
          className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${avatarClass}`}
          aria-hidden="true"
        >
          {getInitials(activeStudent.name)}
        </span>
        <span className="hidden sm:flex flex-col items-start text-left min-w-0 max-w-[150px] md:max-w-[190px]">
          <span className="text-xs font-semibold text-slate-900 dark:text-white leading-tight truncate w-full">
            {activeStudent.name}
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight truncate w-full">
            {metaLine}
          </span>
        </span>
        <ChevronDown
          className={`w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Student profile menu"
          className="escore-dropdown-enter absolute right-0 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl bg-white dark:bg-[#0F192E] border border-slate-200/90 dark:border-slate-700/80 shadow-xl shadow-slate-900/10 dark:shadow-black/50 z-50 overflow-hidden"
        >
          {/* Active Learner Summary */}
          <div className="px-4 py-3.5 border-b border-slate-200/80 dark:border-slate-800/90 bg-slate-50/60 dark:bg-slate-950/30 flex items-center gap-3">
            <span
              className={`w-10 h-10 rounded-lg flex items-center justify-center text-sm font-bold shrink-0 ${avatarClass}`}
              aria-hidden="true"
            >
              {getInitials(activeStudent.name)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {activeStudent.name}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {metaLine}
              </p>
              {activeStudent.boardOrUniversity && (
                <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
                  {activeStudent.boardOrUniversity}
                </p>
              )}
            </div>
          </div>

          {/* Primary Actions */}
          <div className="py-1.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                closeMenu();
                onMyProfile();
              }}
              className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-left"
            >
              <UserCircle className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
              My Profile
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                closeMenu();
                onEditProfile();
              }}
              className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-left"
            >
              <Pencil className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
              Edit Profile
            </button>

            <button
              type="button"
              role="menuitem"
              aria-expanded={showSwitchList}
              onClick={() => setShowSwitchList((prev) => !prev)}
              className="w-full flex items-center justify-between gap-2.5 px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-left"
            >
              <span className="flex items-center gap-2.5">
                <Users className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                Switch Student Profile
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
                  showSwitchList ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showSwitchList && (
              <div className="mx-2 my-1.5 rounded-xl bg-slate-50 dark:bg-[#081020] border border-slate-200/80 dark:border-slate-800/90 max-h-52 overflow-y-auto divide-y divide-slate-200/60 dark:divide-slate-800/70">
                {students.map((s) => {
                  const isActive = s.id === activeStudent.id;
                  const sAvatar = AVATAR_BG[s.avatarColor ?? 'blue'] ?? AVATAR_BG.blue;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        closeMenu();
                        if (!isActive) onSwitchStudent(s.id);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-blue-50/70 dark:bg-blue-950/40'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-900'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-md flex items-center justify-center text-[11px] font-bold shrink-0 ${sAvatar}`}
                        aria-hidden="true"
                      >
                        {getInitials(s.name)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {s.name}
                        </span>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {getProfileMeta(s)}
                        </span>
                      </span>
                      {isActive && (
                        <Check className="w-4 h-4 text-blue-700 dark:text-cyan-300 shrink-0" aria-label="Active profile" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                closeMenu();
                onAddStudent();
              }}
              className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-blue-700 dark:text-cyan-300 font-medium hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors cursor-pointer text-left"
            >
              <Plus className="w-4 h-4 shrink-0" />
              Add New Student Profile
            </button>
          </div>

          {/* Log Out / Return to Overview */}
          <div className="border-t border-slate-200/80 dark:border-slate-800/90 py-1.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                closeMenu();
                onLogOut();
              }}
              className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-left"
            >
              <LogOut className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
              Log Out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
