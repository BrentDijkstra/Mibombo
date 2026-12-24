import React, { useEffect, useMemo, useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import {
  CalendarClock,
  Plus,
  History,
  CheckCircle2,
  Trash2,
  Edit3,
  Users,
  MapPin,
  ExternalLink,
  Repeat,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { moveToTrashAndDelete } from '../lib/db';
import { RESPONSE_LABELS } from '../lib/constants';
import { formatDutchDateTime, isMeetupExpired, toDateKey } from '../lib/helpers';
import { ConfirmModal, EmptyState, ModalShell, PageHeader } from '../components/UI';
import { MeetupCreateModal } from '../components/MeetupCreateModal';
import { CommentsSection } from '../components/CommentsSection';
import type { Meetup, ResponseChoice } from '../types';

export function MeetupsPage() {
  const {
    user,
    currentMember,
    members,
    meetups,
    isAdmin,
    siteConfig,
    selectedTargetId,
    clearSelectedTarget,
    toast,
  } = useApp();

  const [tab, setTab] = useState<'active' | 'history'>('active');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Meetup | null>(null);
  const [confirmMeetup, setConfirmMeetup] = useState<Meetup | null>(null);
  const [selectedAttendees, setSelectedAttendees] = useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<Meetup | null>(null);

  const displayName =
    currentMember?.displayName || currentMember?.name || user?.displayName || 'Lid';

  // Floating '+' button passes targetId === 'new'
  useEffect(() => {
    if (selectedTargetId === 'new') {
      setEditing(null);
      setModalOpen(true);
      clearSelectedTarget();
    }
  }, [selectedTargetId, clearSelectedTarget]);

  const activeMeetups = useMemo(
    () => meetups.filter((m) => m.status === 'active' && !isMeetupExpired(m.scheduledAt)),
    [meetups],
  );

  const pendingConfirmation = useMemo(
    () => meetups.filter((m) => m.status === 'active' && isMeetupExpired(m.scheduledAt)),
    [meetups],
  );

  const historyMeetups = useMemo(
    () =>
      meetups
        .filter((m) => m.status === 'confirmed')
        .sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt)),
    [meetups],
  );

  const dotCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    meetups
      .filter((m) => m.status !== 'cancelled')
      .forEach((m) => {
        const dk = toDateKey(new Date(m.scheduledAt));
        counts[dk] = (counts[dk] || 0) + 1;
      });
    return counts;
  }, [meetups]);

  const openCreateModal = () => {
    setEditing(null);
    setModalOpen(true);
  };

  const openEditModal = (m: Meetup) => {
    setEditing(m);
    setModalOpen(true);
  };

  const handleRespond = async (m: Meetup, choice: ResponseChoice) => {
    if (!user) return;
    const now = new Date().toISOString();
    const updatedResponses = {
      ...(m.responses || {}),
      [user.uid]: {
        name: displayName,
        status: choice,
        updatedAt: now,
      },
    };
    try {
      await updateDoc(doc(db, 'meetups', m.id), {
        responses: updatedResponses,
        updatedAt: now,
      });
      toast(`Reactie opgeslagen: ${RESPONSE_LABELS[choice]}.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `meetups/${m.id}`);
    }
  };

  const openConfirmHistory = (m: Meetup) => {
    const preselected = Object.values(m.responses || {})
      .filter((r) => r.status === 'going')
      .map((r) => r.name);
    setSelectedAttendees(preselected);
    setConfirmMeetup(m);
  };

  const handleConfirmHappened = async (happened: boolean) => {
    if (!confirmMeetup) return;
    try {
      await updateDoc(doc(db, 'meetups', confirmMeetup.id), {
        status: happened ? 'confirmed' : 'cancelled',
        actualAttendees: happened ? selectedAttendees : [],
        updatedAt: new Date().toISOString(),
      });
      toast(
        happened
          ? 'Afspraak opgeslagen in de geschiedenis.'
          : 'Gemarkeerd als niet doorgegaan.',
        'success',
      );
      setConfirmMeetup(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `meetups/${confirmMeetup.id}`);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !user) return;
    await moveToTrashAndDelete({
      entityType: 'meetups',
      collectionName: 'meetups',
      originalId: deleteTarget.id,
      label: deleteTarget.title,
      data: deleteTarget as unknown as Record<string, unknown>,
      deletedByUid: user.uid,
      deletedByName: displayName,
      isAdmin,
    });
    toast('Afspraak verwijderd.', 'success');
    setDeleteTarget(null);
  };

  const getMapsLink = (m: Meetup) => {
    if (typeof m.locationLat === 'number' && typeof m.locationLng === 'number') {
      return `https://www.google.com/maps/search/?api=1&query=${m.locationLat},${m.locationLng}`;
    }
    if (m.locationAddress) {
      return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(m.locationAddress)}`;
    }
    if (m.locationName) {
      return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(m.locationName)}`;
    }
    return '';
  };

  return (
    <div className="space-y-4 animate-fade-in-up">
      <PageHeader
        title={siteConfig.pageTitles?.meetups || 'Afspreekplanner'}
        description={
          siteConfig.pageDescriptions?.meetups ||
          'Snel een afspraak maken, reageren en direct bespreken.'
        }
        action={
          <button
            type="button"
            onClick={openCreateModal}
            className="liquid-btn-primary h-10 px-4 rounded-xl text-[13px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Afspraak maken</span>
          </button>
        }
      />

      {/* Tabs */}
      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black/25 border border-white/[0.08]">
        <button
          type="button"
          onClick={() => setTab('active')}
          className={`h-9 px-3 rounded-lg text-xs font-medium transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer ${
            tab === 'active'
              ? 'bg-white/[0.12] text-[#F2F6FA]'
              : 'text-[#98A9BE] hover:text-[#F2F6FA]'
          }`}
        >
          <CalendarClock className="h-3.5 w-3.5" />
          <span>Actueel ({activeMeetups.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('history')}
          className={`h-9 px-3 rounded-lg text-xs font-medium transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer ${
            tab === 'history'
              ? 'bg-white/[0.12] text-[#F2F6FA]'
              : 'text-[#98A9BE] hover:text-[#F2F6FA]'
          }`}
        >
          <History className="h-3.5 w-3.5" />
          <span>Geschiedenis ({historyMeetups.length})</span>
        </button>
      </div>

      {tab === 'active' ? (
        <div className="space-y-3.5">
          {pendingConfirmation.filter((m) => isAdmin || m.creatorUid === user?.uid).length > 0 && (
            <section className="glass-panel rounded-[22px] p-4 space-y-2.5">
              <h2 className="text-[13.5px] font-semibold text-[#7FB3D5]">
                Bevestigen voor geschiedenis
              </h2>
              <div className="divide-y divide-white/[0.06]">
                {pendingConfirmation
                  .filter((m) => isAdmin || m.creatorUid === user?.uid)
                  .map((m) => (
                    <div key={m.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-medium text-[#F2F6FA] truncate">{m.title}</p>
                        <p className="text-[11px] text-[#98A9BE] tabular-nums">
                          {formatDutchDateTime(m.scheduledAt)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openConfirmHistory(m)}
                        className="h-9 px-3 rounded-xl bg-[#7FB3D5]/16 text-[#DCEAF5] border border-[#7FB3D5]/30 text-xs font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#7FB3D5]" />
                        <span>Bevestig</span>
                      </button>
                    </div>
                  ))}
              </div>
            </section>
          )}

          {activeMeetups.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="Geen actuele afspraken"
              description="Plan samen voetballen, gamen of chillen in een paar seconden."
              actionLabel="Afspraak maken"
              onAction={openCreateModal}
            />
          ) : (
            <div className="space-y-3.5">
              {activeMeetups.map((m) => {
                const myChoice = user ? m.responses?.[user.uid]?.status : undefined;
                const entries = Object.values(m.responses || {});
                const going = entries.filter((r) => r.status === 'going').map((r) => r.name);
                const maybe = entries.filter((r) => r.status === 'maybe').map((r) => r.name);
                const declined = entries.filter((r) => r.status === 'no').map((r) => r.name);
                const canManage = isAdmin || m.creatorUid === user?.uid;
                const mapsLink = getMapsLink(m);

                return (
                  <article key={m.id} className="glass-panel rounded-[22px] p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-[16px] font-semibold text-[#F2F6FA] leading-snug">
                          {m.title}
                        </h3>
                        <p className="text-[12px] text-[#98A9BE] mt-0.5 tabular-nums">
                          {formatDutchDateTime(m.scheduledAt)} · {m.creatorName}
                        </p>
                      </div>
                      {canManage && (
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditModal(m)}
                            aria-label="Afspraak bewerken"
                            className="h-8 w-8 flex items-center justify-center rounded-lg text-[#98A9BE] hover:text-[#F2F6FA] hover:bg-white/[0.06] cursor-pointer"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(m)}
                            aria-label="Afspraak verwijderen"
                            className="h-8 w-8 flex items-center justify-center rounded-lg text-[#98A9BE] hover:text-rose-300 hover:bg-white/[0.06] cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    {(m.locationName || m.locationAddress || (m.recurrenceRule && m.recurrenceRule !== 'none')) && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
                        {(m.locationName || m.locationAddress) && (
                          <div className="inline-flex items-center gap-1.5 text-[#7FB3D5] min-w-0">
                            <MapPin className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate max-w-[260px]">
                              {m.locationName || m.locationAddress}
                            </span>
                            {mapsLink && (
                              <a
                                href={mapsLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label="Open in Google Maps"
                                className="inline-flex items-center gap-0.5 text-[11px] hover:underline shrink-0"
                              >
                                <span>Route</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        )}
                        {m.recurrenceRule && m.recurrenceRule !== 'none' && (
                          <span className="inline-flex items-center gap-1 text-[#98A9BE]">
                            <Repeat className="h-3 w-3" />
                            <span>
                              {m.recurrenceRule === 'daily'
                                ? 'Dagelijks'
                                : m.recurrenceRule === 'weekly'
                                  ? 'Wekelijks'
                                  : m.recurrenceRule === 'biweekly'
                                    ? 'Om de 2 wk'
                                    : 'Maandelijks'}
                            </span>
                          </span>
                        )}
                      </div>
                    )}

                    {m.description && (
                      <p className="text-[12.5px] text-[#CFDCE9] leading-relaxed">{m.description}</p>
                    )}

                    {/* Response selector */}
                    <div className="grid grid-cols-3 gap-2">
                      {(['going', 'maybe', 'no'] as ResponseChoice[]).map((choice) => {
                        const active = myChoice === choice;
                        const shortLabel =
                          choice === 'going' ? 'Erbij' : choice === 'maybe' ? 'Misschien' : 'Kan niet';
                        return (
                          <button
                            key={choice}
                            type="button"
                            onClick={() => handleRespond(m, choice)}
                            className={`h-9 px-2 rounded-xl text-[12px] font-medium transition-colors border cursor-pointer ${
                              active
                                ? choice === 'going'
                                  ? 'bg-[#6FB5AE]/22 text-[#DCEFE9] border-[#6FB5AE]/45'
                                  : choice === 'maybe'
                                    ? 'bg-[#7FB3D5]/22 text-[#DCEAF5] border-[#7FB3D5]/45'
                                    : 'bg-rose-500/20 text-rose-100 border-rose-400/38'
                                : 'bg-white/[0.04] text-[#98A9BE] border-white/[0.08] hover:text-[#F2F6FA]'
                            }`}
                          >
                            {shortLabel}
                          </button>
                        );
                      })}
                    </div>

                    <div className="pt-2 border-t border-white/[0.06] space-y-0.5 text-[11.5px] text-[#98A9BE]">
                      <p>
                        <strong className="text-[#6FB5AE] font-medium">Erbij ({going.length}):</strong>{' '}
                        {going.length > 0 ? going.join(', ') : 'Nog niemand'}
                      </p>
                      {maybe.length > 0 && (
                        <p>
                          <strong className="text-[#7FB3D5] font-medium">Misschien ({maybe.length}):</strong>{' '}
                          {maybe.join(', ')}
                        </p>
                      )}
                      {declined.length > 0 && (
                        <p>
                          <strong className="text-[#98A9BE] font-medium">Kan niet ({declined.length}):</strong>{' '}
                          {declined.join(', ')}
                        </p>
                      )}
                    </div>

                    {canManage && (
                      <button
                        type="button"
                        onClick={() => openConfirmHistory(m)}
                        className="text-[11.5px] font-medium text-[#7FB3D5] hover:underline self-start cursor-pointer"
                      >
                        Afronden & verplaatsen naar geschiedenis
                      </button>
                    )}

                    {/* Universal Comments under every meetup */}
                    <CommentsSection
                      entityType="meetup"
                      entityId={m.id}
                      label="Reacties"
                      placeholder="Stel een vraag of reageer op deze afspraak..."
                      notifyTitle={`Reactie op ${m.title}`}
                      notifyPage="meetups"
                    />
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : historyMeetups.length === 0 ? (
        <EmptyState
          icon={History}
          title="Nog geen bevestigde afspraken"
          description="Alleen afspraken waarvan de organisator bevestigt dat ze doorgingen komen hier te staan."
        />
      ) : (
        <div className="space-y-3">
          {historyMeetups.map((m) => (
            <article key={m.id} className="glass-panel rounded-[22px] p-4 space-y-2.5">
              <div>
                <h3 className="text-[15.5px] font-semibold text-[#F2F6FA]">{m.title}</h3>
                <p className="text-[12px] text-[#98A9BE] tabular-nums">
                  {formatDutchDateTime(m.scheduledAt)} · {m.creatorName}
                </p>
              </div>
              <div className="flex items-start gap-2 text-[12px] text-[#98A9BE]">
                <Users className="h-4 w-4 text-[#7FB3D5] shrink-0 mt-0.5" />
                <span>
                  <strong className="text-[#F2F6FA] font-medium">Aanwezig:</strong>{' '}
                  {m.actualAttendees?.length ? m.actualAttendees.join(', ') : 'Geen aanwezigen genoteerd'}
                </span>
              </div>
              <CommentsSection
                entityType="meetup"
                entityId={m.id}
                compact
                label="Reacties"
                placeholder="Reageer op deze herinnering..."
              />
            </article>
          ))}
        </div>
      )}

      {/* Shared Create/Edit modal with MiniCalendarPicker, recurrence, and Google Maps */}
      <MeetupCreateModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        editing={editing}
        dotCounts={dotCounts}
      />

      {/* Confirm History Modal */}
      <ModalShell
        open={Boolean(confirmMeetup)}
        title="Afspraak bevestigen"
        subtitle="Alleen doorgegane afspraken komen in de geschiedenis."
        onClose={() => setConfirmMeetup(null)}
      >
        {confirmMeetup && (
          <div className="space-y-4">
            <p className="text-sm font-semibold text-[#F2F6FA]">{confirmMeetup.title}</p>
            <div className="grid grid-cols-3 gap-2">
              {members.map((m) => {
                const name = m.displayName || m.name;
                const checked = selectedAttendees.includes(name);
                return (
                  <button
                    key={m.memberKey}
                    type="button"
                    onClick={() =>
                      setSelectedAttendees((prev) =>
                        prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name],
                      )
                    }
                    className={`h-10 px-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                      checked
                        ? 'bg-[#6FB5AE]/22 text-[#DCEFE9] border-[#6FB5AE]/45'
                        : 'bg-white/[0.04] text-[#98A9BE] border-white/[0.08]'
                    }`}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => handleConfirmHappened(false)}
                className="h-10 px-4 rounded-xl border border-rose-400/30 text-xs font-medium text-rose-200 cursor-pointer"
              >
                Niet doorgegaan
              </button>
              <button
                type="button"
                onClick={() => handleConfirmHappened(true)}
                className="liquid-btn-primary h-10 px-5 rounded-xl text-[13px] font-medium cursor-pointer"
              >
                Bevestigen
              </button>
            </div>
          </div>
        )}
      </ModalShell>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Afspraak verwijderen"
        description={`Weet je zeker dat je "${deleteTarget?.title}" wilt verwijderen?`}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
