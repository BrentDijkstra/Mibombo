import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Home,
  CalendarClock,
  Compass,
  Images,
  Cake,
  CalendarDays,
  Wallet,
  Bell,
  Menu,
  X,
  SlidersHorizontal,
  User,
  CheckCheck,
  Plus,
  MessageCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DEFAULT_NAV_LABELS, DEFAULT_PAGE_TITLES } from '../lib/constants';
import { formatRelativeDutch } from '../lib/helpers';
import { markNotificationRead } from '../lib/db';
import { BrandLogo, MemberAvatar } from './BrandLogo';
import { AmbientBackdrop } from './UI';
import { OfflineIndicator, PWAInstallCard } from './PWAInstallPrompt';
import type { PageId } from '../types';

const PAGE_ICONS: Record<PageId, React.ComponentType<{ className?: string }>> = {
  hub: Home,
  meetups: CalendarClock,
  chat: MessageCircle,
  activities: Compass,
  photos: Images,
  birthdays: Cake,
  calendar: CalendarDays,
  pot: Wallet,
  mybombo: User,
  admin: SlidersHorizontal,
};

// Exact items inside "Meer" menu (calm, logical grouping — removed pages completely gone)
const MORE_MENU_PAGES: PageId[] = [
  'photos',
  'calendar',
  'activities',
  'birthdays',
  'pot',
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    siteConfig,
    activePage,
    setActivePage,
    currentMember,
    isAdmin,
    notifications,
    unreadCount,
    user,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen && !notifOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setNotifOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen, notifOpen]);

  const getNavLabel = (id: PageId) =>
    siteConfig.navLabels?.[id] || DEFAULT_NAV_LABELS[id] || id;

  const currentPageTitle =
    siteConfig.pageTitles?.[activePage] || DEFAULT_PAGE_TITLES[activePage] || getNavLabel(activePage);

  const navigate = (page: PageId, targetId = '') => {
    setActivePage(page, targetId);
    setMobileMenuOpen(false);
    setNotifOpen(false);
  };

  const handleMarkAllRead = async () => {
    if (!user) return;
    const unread = notifications.filter((n) => !n.readBy?.[user.uid]).slice(0, 25);
    await Promise.all(unread.map((n) => markNotificationRead(n.id, user.uid, n.readBy || {})));
  };

  const isInMoreMenu =
    mobileMenuOpen ||
    MORE_MENU_PAGES.includes(activePage) ||
    activePage === 'mybombo' ||
    activePage === 'admin';

  return (
    <div className="min-h-dvh w-full max-w-full overflow-x-clip bg-transparent text-[#F2F6FA] relative flex justify-center">
      <AmbientBackdrop />

      {/* Responsive calm Liquid Glass app column: edge-to-edge on phone, balanced on tablet/desktop */}
      <div className="w-full max-w-2xl min-w-0 min-h-dvh flex flex-col relative z-10 overflow-x-clip pt-[calc(56px+env(safe-area-inset-top))] md:border-x md:border-white/[0.06] md:bg-[#08101C]/20">
        {/* Permanently Fixed Liquid Glass Top Header (respects iPhone notch / Dynamic Island) */}
        <header className="fixed top-0 left-1/2 -translate-x-1/2 w-full max-w-2xl z-40 glass-nav pt-[env(safe-area-inset-top)] border-b border-white/[0.09] md:border-x md:border-x-white/[0.06]">
          <div className="h-[56px] px-4 sm:px-6 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <BrandLogo
                appName={siteConfig.appName}
                logoUrl={siteConfig.logoUrl}
                size="sm"
                variant="compact"
                onClick={() => navigate('hub')}
              />
              {activePage !== 'hub' && (
                <span className="text-[12.5px] font-medium text-[#98A9BE] truncate min-w-0 flex-1">
                  · {currentPageTitle}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setNotifOpen(true)}
                aria-label="Meldingen openen"
                className="relative h-9 w-9 rounded-full flex items-center justify-center text-[#98A9BE] hover:text-[#F2F6FA] hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <Bell className="h-[18px] w-[18px]" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-[#7FB3D5] text-[#08111E] text-[9.5px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => navigate('mybombo')}
                aria-label="Mybombo profiel"
                className="h-9 w-9 flex items-center justify-center rounded-full hover:bg-white/[0.05] transition-colors cursor-pointer"
              >
                <MemberAvatar
                  name={currentMember?.displayName || currentMember?.name || 'M'}
                  photoUrl={currentMember?.photoUrl}
                  size="sm"
                />
              </button>
            </div>
          </div>
        </header>

        <OfflineIndicator />

        {/* Subtle Admin Announcement Banner */}
        {siteConfig.announcement && (
          <div className="bg-[#7FB3D5]/[0.08] border-b border-[#7FB3D5]/18 px-4 sm:px-6 py-2 text-[12px] text-[#DCE8F2] flex items-center justify-between gap-3">
            <p className="leading-snug">{siteConfig.announcement}</p>
            {isAdmin && (
              <button
                type="button"
                onClick={() => navigate('admin')}
                className="text-[11px] font-medium text-[#9DC5E0] hover:text-[#F2F6FA] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Bewerken
              </button>
            )}
          </div>
        )}

        {/* Main Content */}
        <main className="flex-1 w-full min-w-0 max-w-full px-4 sm:px-6 pt-5 pb-28">
          {children}
        </main>

        {/* Floating Liquid Glass Pill Bottom Navigation */}
        <div className="fixed bottom-3 left-1/2 -translate-x-1/2 w-[calc(100%-20px)] max-w-[520px] z-40 pb-safe">
          <nav
            aria-label="Hoofdnavigatie"
            className="glass-pill-bar rounded-[28px] h-[68px] px-1.5 grid grid-cols-5 items-center"
          >
            {/* 1. Hub */}
            <button
              type="button"
              onClick={() => navigate('hub')}
              className={`flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors h-full cursor-pointer ${
                activePage === 'hub' ? 'text-[#DCEAF5]' : 'text-[#899CB2] hover:text-[#CFDCE9]'
              }`}
            >
              <Home className={`h-[19px] w-[19px] ${activePage === 'hub' ? 'text-[#7FB3D5]' : ''}`} />
              <span className="leading-none">Hub</span>
            </button>

            {/* 2. Afspreekplanner (replaces Agenda in this exact slot) */}
            <button
              type="button"
              onClick={() => navigate('meetups')}
              className={`flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors h-full cursor-pointer ${
                activePage === 'meetups' ? 'text-[#DCEAF5]' : 'text-[#899CB2] hover:text-[#CFDCE9]'
              }`}
            >
              <CalendarClock
                className={`h-[19px] w-[19px] ${activePage === 'meetups' ? 'text-[#7FB3D5]' : ''}`}
              />
              <span className="leading-none">Plannen</span>
            </button>

            {/* 3. Center + button with permanent "Afspreken" label directly underneath */}
            <div className="flex flex-col items-center justify-center h-full">
              <button
                type="button"
                onClick={() => navigate('meetups', 'new')}
                aria-label="Afspreken — nieuwe afspraak maken"
                className="flex flex-col items-center justify-center gap-0.5 cursor-pointer group"
              >
                <span className="h-[38px] w-[38px] -mt-2 rounded-full bg-[#7FB3D5] text-[#08121E] flex items-center justify-center shadow-[0_6px_18px_rgba(4,12,24,0.45)] border border-white/30 group-hover:bg-[#95C2DF] transition-colors">
                  <Plus className="h-5 w-5 stroke-[2.2]" />
                </span>
                <span className="text-[10px] font-semibold text-[#DCEAF5] leading-none mt-0.5">
                  Afspreken
                </span>
              </button>
            </div>

            {/* 4. Groepschat (takes the prominent slot previously held by Foto's) */}
            <button
              type="button"
              onClick={() => navigate('chat')}
              className={`flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors h-full cursor-pointer ${
                activePage === 'chat' ? 'text-[#DCEAF5]' : 'text-[#899CB2] hover:text-[#CFDCE9]'
              }`}
            >
              <MessageCircle
                className={`h-[19px] w-[19px] ${activePage === 'chat' ? 'text-[#7FB3D5]' : ''}`}
              />
              <span className="leading-none">Chat</span>
            </button>

            {/* 5. Meer */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className={`flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors h-full cursor-pointer ${
                isInMoreMenu ? 'text-[#DCEAF5]' : 'text-[#899CB2] hover:text-[#CFDCE9]'
              }`}
            >
              <Menu className={`h-[19px] w-[19px] ${isInMoreMenu ? 'text-[#7FB3D5]' : ''}`} />
              <span className="leading-none">Meer</span>
            </button>
          </nav>
        </div>
      </div>

      {/* Compact Liquid Glass "Meer" Bottom Sheet (2-column mobile grid) */}
      {mobileMenuOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[70] bg-[#03070F]/65 backdrop-blur-sm flex items-end justify-center animate-backdrop-in"
          onClick={() => setMobileMenuOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Meer menu"
        >
          <div
            className="glass-panel rounded-t-[26px] w-full max-w-2xl max-h-[82dvh] flex flex-col animate-sheet-up overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-white/22 mx-auto mt-2.5 shrink-0" />
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08] shrink-0">
              <div>
                <h2 className="text-[15.5px] font-semibold text-[#F2F6FA]">Meer</h2>
                <p className="text-[11.5px] text-[#98A9BE]">Overige onderdelen</p>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Menu sluiten"
                className="h-8 w-8 flex items-center justify-center rounded-full text-[#98A9BE] hover:text-[#F2F6FA] hover:bg-white/[0.06] cursor-pointer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <div className="overflow-y-auto overscroll-contain p-3 grid grid-cols-2 gap-2 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              {MORE_MENU_PAGES.map((id) => {
                const Icon = PAGE_ICONS[id];
                const active = activePage === id;
                const shortLabelMap: Partial<Record<PageId, string>> = {
                  photos: 'Fotoboek',
                  calendar: 'Kalender',
                  activities: 'Activiteiten',
                  birthdays: 'Verjaardagen',
                  pot: 'Mibombo Pot',
                };
                const subtitleMap: Partial<Record<PageId, string>> = {
                  photos: 'Albums & foto’s',
                  calendar: 'Overzicht & vrij',
                  activities: 'Uitjes plannen',
                  birthdays: 'Data & wensen',
                  pot: 'Kosten delen',
                };
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => navigate(id)}
                    className={`min-h-[60px] px-3 py-2.5 rounded-2xl flex items-center gap-2.5 text-left transition-all active:scale-[0.98] cursor-pointer border ${
                      active
                        ? 'bg-[#7FB3D5]/16 border-[#7FB3D5]/32 text-[#F2F6FA]'
                        : 'glass-subtile border-white/[0.07] text-[#E6EEF5] hover:bg-white/[0.07]'
                    }`}
                  >
                    <span className="h-8 w-8 rounded-xl bg-white/[0.05] flex items-center justify-center shrink-0 text-[#7FB3D5]">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium truncate leading-tight">
                        {shortLabelMap[id] || getNavLabel(id)}
                      </p>
                      {subtitleMap[id] && (
                        <p className="text-[10.5px] text-[#98A9BE] truncate mt-0.5 leading-tight">
                          {subtitleMap[id]}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => navigate('mybombo')}
                className={`min-h-[60px] px-3 py-2.5 rounded-2xl flex items-center gap-2.5 text-left transition-all active:scale-[0.98] cursor-pointer border ${
                  activePage === 'mybombo'
                    ? 'bg-[#7FB3D5]/16 border-[#7FB3D5]/32 text-[#F2F6FA]'
                    : 'glass-subtile border-white/[0.07] text-[#E6EEF5] hover:bg-white/[0.07]'
                }`}
              >
                <span className="h-8 w-8 rounded-xl bg-white/[0.05] flex items-center justify-center shrink-0 text-[#7FB3D5]">
                  <User className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-medium truncate leading-tight">Mybombo</p>
                  <p className="text-[10.5px] text-[#98A9BE] truncate mt-0.5 leading-tight">
                    Profiel & inst.
                  </p>
                </div>
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => navigate('admin')}
                  className={`min-h-[54px] px-3 py-2 rounded-2xl flex items-center gap-2.5 text-left transition-all active:scale-[0.98] cursor-pointer border col-span-2 ${
                    activePage === 'admin'
                      ? 'bg-[#7FB3D5]/16 border-[#7FB3D5]/32 text-[#F2F6FA]'
                      : 'glass-subtile border-white/[0.07] text-[#E6EEF5] hover:bg-white/[0.07]'
                  }`}
                >
                  <span className="h-8 w-8 rounded-xl bg-white/[0.05] flex items-center justify-center shrink-0 text-[#7FB3D5]">
                    <SlidersHorizontal className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium truncate leading-tight">Beheer</p>
                    <p className="text-[10.5px] text-[#98A9BE] truncate mt-0.5 leading-tight">
                      Leden, homefoto’s, uitnodigingen & logboek
                    </p>
                  </div>
                </button>
              )}

              <PWAInstallCard variant="menu" onAfterAction={() => setMobileMenuOpen(false)} />
            </div>
          </div>
        </div>,
        document.body,
      )}

      {/* Notifications Sheet */}
      {notifOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[70] bg-[#03070F]/65 backdrop-blur-sm flex items-end justify-center animate-backdrop-in"
          onClick={() => setNotifOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Meldingen"
        >
          <div
            className="glass-panel rounded-t-[26px] w-full max-w-2xl max-h-[82dvh] flex flex-col animate-sheet-up overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-white/22 mx-auto mt-2.5 shrink-0" />
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08] shrink-0">
              <div>
                <h2 className="text-[15.5px] font-semibold text-[#F2F6FA]">Meldingen</h2>
                <p className="text-[11.5px] text-[#98A9BE]">Recente updates binnen de groep</p>
              </div>
              <div className="flex items-center gap-1">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="h-8 px-2.5 rounded-full text-xs font-medium text-[#7FB3D5] hover:bg-white/[0.06] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    <span>Gelezen</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  aria-label="Meldingen sluiten"
                  className="h-8 w-8 flex items-center justify-center rounded-full text-[#98A9BE] hover:text-[#F2F6FA] hover:bg-white/[0.06] cursor-pointer"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain divide-y divide-white/[0.06] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              {notifications.length === 0 ? (
                <div className="p-8 text-center text-[13px] text-[#98A9BE]">
                  Nog geen meldingen.
                </div>
              ) : (
                notifications.map((n) => {
                  const isUnread = user ? !n.readBy?.[user.uid] : false;
                  const rawPage = n.targetPage as string;
                  const targetPage: PageId =
                    rawPage === 'polls' || rawPage === 'ideas' || rawPage === 'stats' || rawPage === 'kub-crew'
                      ? 'hub'
                      : n.targetPage;
                  return (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        if (user && isUnread) {
                          markNotificationRead(n.id, user.uid, n.readBy || {});
                        }
                        navigate(targetPage, n.targetId || '');
                      }}
                      className={`w-full text-left px-4 py-3 transition-colors hover:bg-white/[0.04] cursor-pointer ${
                        isUnread ? 'bg-[#7FB3D5]/[0.06]' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-[13px] font-medium text-[#F2F6FA]">{n.title}</p>
                        <span className="text-[11px] text-[#899CB2] whitespace-nowrap shrink-0 tabular-nums">
                          {formatRelativeDutch(n.createdAt)}
                        </span>
                      </div>
                      <p className="text-[12px] text-[#98A9BE] mt-0.5 leading-relaxed">{n.message}</p>
                      <p className="text-[11px] text-[#728499] mt-1">
                        {n.actorName} {isUnread ? '· Nieuw' : ''}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
