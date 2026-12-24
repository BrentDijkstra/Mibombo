import React from 'react';
import {
  CalendarClock,
  Compass,
  Cake,
  Images,
  Bell,
  ArrowRight,
  MapPin,
  MessageCircle,
  Plus,
  Play,
  Repeat,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  daysUntilBirthday,
  formatBirthdayLabel,
  formatChatTimestamp,
  formatCurrency,
  formatDutchShortDate,
  getVideoProviderLabel,
  isMeetupExpired,
  safeImageSrc,
} from '../lib/helpers';
import { MemberAvatar } from '../components/BrandLogo';

export function GroupHubPage() {
  const {
    currentMember,
    members,
    meetups,
    activities,
    chatMessages,
    photos,
    homePhotos,
    notifications,
    potRequests,
    setActivePage,
    user,
  } = useApp();

  const activeMeetups = meetups.filter(
    (m) => m.status === 'active' && !isMeetupExpired(m.scheduledAt),
  );
  const upcomingActivities = activities
    .filter((a) => a.status === 'approved' || a.status === 'voting' || a.status === 'extended')
    .slice(0, 3);
  const latestMessages = chatMessages.slice(-3);
  const recentPhotos = photos.slice(0, 4);
  const recentNotifications = notifications.slice(0, 3);

  const nextBirthday = members
    .map((m) => ({
      member: m,
      days: daysUntilBirthday(m.birthdayDay, m.birthdayMonth),
    }))
    .filter((x): x is { member: typeof members[number]; days: number } => x.days !== null)
    .sort((a, b) => a.days - b.days)[0];

  const openPotCount = potRequests.filter((p) =>
    Object.values(p.shares || {}).some((s) => s.status !== 'paid'),
  ).length;

  const greetingName = currentMember?.displayName || currentMember?.name || 'vriend';

  const myHomePhoto = currentMember
    ? homePhotos.find((h) => h.memberKey === currentMember.memberKey) || null
    : null;
  const myHomePhotoSrc = myHomePhoto ? safeImageSrc(myHomePhoto.imageUrl) : '';

  const latestPhoto =
    photos.find((p) => p.mediaType !== 'video' && Boolean(safeImageSrc(p.imageUrl))) || null;
  const latestPhotoSrc = latestPhoto ? safeImageSrc(latestPhoto.imageUrl) : '';

  const heroPhotoSrc = myHomePhotoSrc || latestPhotoSrc;
  const isCustomHomePhoto = Boolean(myHomePhotoSrc);

  return (
    <div className="space-y-4 animate-fade-in-up">
      {/* Personal Welcome Card with admin-assigned home photo (or latest real Fotoboek photo fallback) */}
      <section className="glass-panel-luminous rounded-[24px] overflow-hidden relative">
        {heroPhotoSrc && (
          <>
            <img
              src={heroPhotoSrc}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover opacity-22 scale-105 pointer-events-none"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#09101C]/90 via-[#0B1525]/76 to-[#09101C]/58 pointer-events-none"
            />
          </>
        )}
        <div className="relative z-10 p-4 sm:p-5 flex items-center justify-between gap-3.5">
          <div className="min-w-0 space-y-1.5">
            <h1 className="text-[22px] sm:text-[24px] font-semibold tracking-tight text-[#F2F6FA] leading-tight truncate">
              Welkom {greetingName}!
            </h1>
            <p className="text-[12.5px] text-[#B0C1D4] leading-snug">
              Eén groep. Duizend herinneringen.
            </p>
            <div className="pt-1 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActivePage('meetups', 'new')}
                className="liquid-btn-primary h-8 px-3 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Afspreken</span>
              </button>
              <button
                type="button"
                onClick={() => setActivePage('chat')}
                className="liquid-btn-ghost h-8 px-3 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <MessageCircle className="h-3.5 w-3.5 text-[#7FB3D5]" />
                <span>Chat</span>
              </button>
            </div>
          </div>

          {heroPhotoSrc &&
            (isCustomHomePhoto ? (
              <div className="h-20 w-20 sm:h-22 sm:w-22 rounded-2xl overflow-hidden border border-white/18 shadow-lg shrink-0 bg-[#0D1626]">
                <img
                  src={heroPhotoSrc}
                  alt={`Foto van ${greetingName}`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
            ) : latestPhoto ? (
              <button
                type="button"
                onClick={() => setActivePage('photos', latestPhoto.albumId)}
                aria-label="Bekijk laatste groepsfoto"
                className="h-20 w-20 sm:h-22 sm:w-22 rounded-2xl overflow-hidden border border-white/18 shadow-lg shrink-0 cursor-pointer hover:opacity-95 transition-opacity bg-[#0D1626]"
              >
                <img
                  src={heroPhotoSrc}
                  alt={latestPhoto.caption || 'Laatste groepsfoto'}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </button>
            ) : null)}
        </div>
      </section>

      {/* Aankomende afspraken */}
      <section className="glass-panel rounded-[22px] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-[#7FB3D5]" />
            <h2 className="text-[14.5px] font-semibold text-[#F2F6FA]">Aankomende afspraken</h2>
          </div>
          <button
            type="button"
            onClick={() => setActivePage('meetups')}
            className="text-[12px] font-medium text-[#7FB3D5] hover:text-[#B8D4E6] inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Alles</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {activeMeetups.length === 0 ? (
          <p className="text-[12.5px] text-[#899CB2] py-1">
            Geen geplande afspraken. Tik op Afspreken om iets te organiseren.
          </p>
        ) : (
          <div className="space-y-1.5">
            {activeMeetups.slice(0, 3).map((m) => {
              const goingCount = Object.values(m.responses || {}).filter(
                (r) => r.status === 'going',
              ).length;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setActivePage('meetups', m.id)}
                  className="glass-subtile w-full rounded-xl px-3 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.06] transition-colors cursor-pointer"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-[13.5px] font-medium text-[#F2F6FA] truncate flex items-center gap-1.5">
                      <span className="truncate">{m.title}</span>
                      {m.recurrenceRule && m.recurrenceRule !== 'none' && (
                        <Repeat className="h-3 w-3 text-[#7FB3D5] shrink-0" />
                      )}
                    </p>
                    <div className="flex items-center gap-2 text-[11.5px] text-[#98A9BE] truncate">
                      <span className="tabular-nums shrink-0">{formatDutchShortDate(m.scheduledAt)}</span>
                      {(m.locationName || m.locationAddress) && (
                        <span className="inline-flex items-center gap-1 truncate">
                          <MapPin className="h-3 w-3 text-[#7FB3D5] shrink-0" />
                          <span className="truncate">{m.locationName || m.locationAddress}</span>
                        </span>
                      )}
                    </div>
                  </div>
                  <span className="text-[11.5px] font-medium text-[#6FB5AE] whitespace-nowrap shrink-0 tabular-nums">
                    {goingCount} erbij
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Nieuwste berichten in Groepschat */}
      <section className="glass-panel rounded-[22px] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageCircle className="h-4 w-4 text-[#7FB3D5]" />
            <h2 className="text-[14.5px] font-semibold text-[#F2F6FA]">Groepschat</h2>
          </div>
          <button
            type="button"
            onClick={() => setActivePage('chat')}
            className="text-[12px] font-medium text-[#7FB3D5] hover:text-[#B8D4E6] inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Open chat</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {latestMessages.length === 0 ? (
          <button
            type="button"
            onClick={() => setActivePage('chat')}
            className="w-full text-left text-[12.5px] text-[#899CB2] py-1 hover:text-[#CFDCE9] cursor-pointer"
          >
            Nog geen berichten. Open de chat om iets te sturen.
          </button>
        ) : (
          <div className="space-y-1.5">
            {latestMessages.map((msg) => (
              <button
                key={msg.id}
                type="button"
                onClick={() => setActivePage('chat')}
                className="glass-subtile w-full rounded-xl px-3 py-2 flex items-start justify-between gap-3 text-left hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <p className="text-[12.5px] text-[#CFDCE9] line-clamp-1 min-w-0 flex-1">
                  <span className="font-medium text-[#F2F6FA]">{msg.authorName}: </span>
                  {msg.text}
                </p>
                <span className="text-[10.5px] text-[#899CB2] whitespace-nowrap shrink-0 tabular-nums mt-0.5">
                  {formatChatTimestamp(msg.createdAt)}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Compact info row: Activiteiten + Belangrijke meldingen */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <section className="glass-panel rounded-[22px] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Compass className="h-4 w-4 text-[#7FB3D5]" />
              <h2 className="text-[14px] font-semibold text-[#F2F6FA]">Activiteiten</h2>
            </div>
            <button
              type="button"
              onClick={() => setActivePage('activities')}
              className="text-[11.5px] font-medium text-[#7FB3D5] cursor-pointer"
            >
              Bekijk
            </button>
          </div>
          {upcomingActivities.length === 0 ? (
            <p className="text-[12px] text-[#899CB2]">Geen openstaande activiteiten.</p>
          ) : (
            <div className="space-y-1.5">
              {upcomingActivities.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setActivePage('activities', a.id)}
                  className="glass-subtile w-full rounded-xl px-3 py-2 text-left hover:bg-white/[0.06] transition-colors cursor-pointer"
                >
                  <p className="text-[13px] font-medium text-[#F2F6FA] truncate">{a.title}</p>
                  <p className="text-[11px] text-[#98A9BE] mt-0.5">
                    {a.status === 'approved' ? 'Vastgesteld' : 'Stemming open'}
                    {a.estimatedCost ? ` · ${formatCurrency(a.estimatedCost)}` : ''}
                  </p>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="glass-panel rounded-[22px] p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#7FB3D5]" />
            <h2 className="text-[14px] font-semibold text-[#F2F6FA]">Meldingen</h2>
          </div>
          {recentNotifications.length === 0 ? (
            <p className="text-[12px] text-[#899CB2]">Geen nieuwe meldingen.</p>
          ) : (
            <div className="space-y-1.5">
              {recentNotifications.map((n) => {
                const unread = user ? !n.readBy?.[user.uid] : false;
                const rawPage = n.targetPage as string;
                const safePage =
                  rawPage === 'polls' || rawPage === 'ideas' || rawPage === 'stats' || rawPage === 'kub-crew'
                    ? 'hub'
                    : n.targetPage;
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => setActivePage(safePage, n.targetId || '')}
                    className="glass-subtile w-full rounded-xl px-3 py-2 text-left hover:bg-white/[0.06] transition-colors cursor-pointer"
                  >
                    <p className="text-[12.5px] font-medium text-[#F2F6FA] truncate">
                      {n.title}
                      {unread && <span className="text-[#7FB3D5] font-normal"> · nieuw</span>}
                    </p>
                    <p className="text-[11px] text-[#98A9BE] line-clamp-1 mt-0.5">{n.message}</p>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Recente foto's & filmpjes strip */}
      {recentPhotos.length > 0 && (
        <section className="glass-panel rounded-[22px] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Images className="h-4 w-4 text-[#7FB3D5]" />
              <h2 className="text-[14px] font-semibold text-[#F2F6FA]">
                {recentPhotos.some((p) => p.mediaType === 'video')
                  ? 'Recente media'
                  : 'Recente foto’s'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setActivePage('photos')}
              className="text-[12px] font-medium text-[#7FB3D5] inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Fotoboek</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {recentPhotos.map((p) => {
              const isVideo = p.mediaType === 'video';
              const thumbSrc = safeImageSrc(p.imageUrl);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setActivePage('photos', p.albumId)}
                  className="relative aspect-square rounded-xl overflow-hidden bg-[#0D1626] border border-white/[0.08] cursor-pointer hover:opacity-90 transition-opacity"
                >
                  {thumbSrc ? (
                    <img
                      src={thumbSrc}
                      alt={p.caption || (isVideo ? 'Filmpje' : 'Groepsfoto')}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="h-full w-full flex flex-col items-center justify-center gap-1 bg-gradient-to-br from-[#0F1E34] to-[#08101C]">
                      <Play className="h-4 w-4 text-[#7FB3D5] fill-current ml-0.5" />
                      <span className="text-[9.5px] text-[#98A9BE] truncate max-w-[90%]">
                        {getVideoProviderLabel(p.videoProvider)}
                      </span>
                    </div>
                  )}
                  {isVideo && thumbSrc && (
                    <span className="absolute inset-0 flex items-center justify-center bg-[#09101C]/28">
                      <span className="h-7 w-7 rounded-full bg-[#09101C]/75 border border-white/25 flex items-center justify-center text-[#F2F6FA]">
                        <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                      </span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Compact group info footer tiles (birthday & open pot) */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setActivePage('birthdays')}
          className="glass-panel glass-panel-hover rounded-[20px] p-3.5 flex items-center gap-3 text-left cursor-pointer"
        >
          {nextBirthday ? (
            <MemberAvatar
              name={nextBirthday.member.displayName || nextBirthday.member.name}
              photoUrl={nextBirthday.member.photoUrl}
              size="sm"
            />
          ) : (
            <span className="h-8 w-8 rounded-full bg-[#7FB3D5]/12 flex items-center justify-center text-[#7FB3D5] shrink-0">
              <Cake className="h-4 w-4" />
            </span>
          )}
          <div className="min-w-0">
            <p className="text-[11px] text-[#98A9BE]">Verjaardag</p>
            <p className="text-[13px] font-medium text-[#F2F6FA] truncate">
              {nextBirthday
                ? nextBirthday.days === 0
                  ? `${nextBirthday.member.displayName || nextBirthday.member.name} vandaag`
                  : `${nextBirthday.member.displayName || nextBirthday.member.name} (${nextBirthday.days}d)`
                : 'Nog invullen'}
            </p>
            {nextBirthday && (
              <p className="text-[10.5px] text-[#728499] truncate">
                {formatBirthdayLabel(nextBirthday.member.birthdayDay, nextBirthday.member.birthdayMonth)}
              </p>
            )}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActivePage('pot')}
          className="glass-panel glass-panel-hover rounded-[20px] p-3.5 flex items-center gap-3 text-left cursor-pointer"
        >
          <span className="h-8 w-8 rounded-full bg-[#7FB3D5]/12 flex items-center justify-center text-[#7FB3D5] shrink-0">
            <Wallet className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] text-[#98A9BE]">De Mibombo Pot</p>
            <p className="text-[13px] font-medium text-[#F2F6FA] truncate tabular-nums">
              {openPotCount === 0 ? 'Alles voldaan' : `${openPotCount} open`}
            </p>
            <p className="text-[10.5px] text-[#728499] truncate">Gezamenlijke kosten</p>
          </div>
        </button>
      </div>
    </div>
  );
}
