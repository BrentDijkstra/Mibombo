import React, { useMemo, useState } from 'react';
import { doc, setDoc, updateDoc } from 'firebase/firestore';
import {
  Compass,
  Plus,
  MapPin,
  ExternalLink,
  CheckCircle2,
  XCircle,
  Clock,
  Images,
  Wallet,
  Trash2,
  Edit3,
  ThumbsUp,
  ThumbsDown,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { db, handleFirestoreError, makeSafeId, OperationType } from '../lib/firebase';
import { approveActivityWithLinks, createNotification, moveToTrashAndDelete } from '../lib/db';
import { ASSETS, PARTICIPATION_LABELS } from '../lib/constants';
import {
  formatCurrency,
  formatDutchDate,
  formatDutchShortDate,
  getGoogleMapsDirectionsUrl,
  getGoogleMapsSearchUrl,
  getMemberAvailabilityForDate,
} from '../lib/helpers';
import { ConfirmModal, EmptyState, ModalShell, PageHeader } from '../components/UI';
import { CommentsSection } from '../components/CommentsSection';
import type { Activity, ResponseChoice } from '../types';

export function ActivitiesPage() {
  const {
    user,
    currentMember,
    members,
    activities,
    availabilityOverrides,
    isAdmin,
    siteConfig,
    integrations,
    setActivePage,
    toast,
  } = useApp();

  const [tab, setTab] = useState<'proposals' | 'approved'>('proposals');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Activity | null>(null);
  const [approveTarget, setApproveTarget] = useState<Activity | null>(null);
  const [finalDate, setFinalDate] = useState('');
  const [createPot, setCreatePot] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Activity | null>(null);

  // Form
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [proposedDate, setProposedDate] = useState('');
  const [estimatedCost, setEstimatedCost] = useState('');
  const [locationName, setLocationName] = useState('');
  const [locationAddress, setLocationAddress] = useState('');
  const [extraInfo, setExtraInfo] = useState('');
  const [decisionMode, setDecisionMode] = useState<'majority' | 'admin'>('majority');
  const [saving, setSaving] = useState(false);

  const displayName = currentMember?.displayName || currentMember?.name || user?.displayName || 'Lid';

  const proposals = useMemo(
    () => activities.filter((a) => a.status === 'voting' || a.status === 'extended'),
    [activities],
  );
  const approved = useMemo(
    () => activities.filter((a) => a.status === 'approved'),
    [activities],
  );

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setProposedDate('');
    setEstimatedCost('');
    setLocationName('');
    setLocationAddress('');
    setExtraInfo('');
    setDecisionMode('majority');
    setModalOpen(true);
  };

  const openEdit = (a: Activity) => {
    setEditing(a);
    setTitle(a.title);
    setDescription(a.description || '');
    setProposedDate(a.proposedDate || '');
    setEstimatedCost(a.estimatedCost ? String(a.estimatedCost) : '');
    setLocationName(a.locationName || '');
    setLocationAddress(a.locationAddress || '');
    setExtraInfo(a.extraInfo || '');
    setDecisionMode(a.decisionMode);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim()) return;
    setSaving(true);
    const now = new Date().toISOString();
    const costNum = Number(estimatedCost) || 0;

    try {
      if (editing) {
        const updateData: Record<string, unknown> = {
          title: title.trim().slice(0, 120),
          description: description.trim().slice(0, 1000),
          proposedDate: proposedDate.trim().slice(0, 120),
          estimatedCost: Math.max(0, Math.min(100000, costNum)),
          locationName: locationName.trim().slice(0, 160),
          locationAddress: locationAddress.trim().slice(0, 240),
          extraInfo: extraInfo.trim().slice(0, 600),
          updatedAt: now,
        };
        if (isAdmin) updateData.decisionMode = decisionMode;
        await updateDoc(doc(db, 'activities', editing.id), updateData);
        toast('Activiteit bijgewerkt.', 'success');
      } else {
        const id = makeSafeId('act');
        const votingEndsAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
        await setDoc(doc(db, 'activities', id), {
          title: title.trim().slice(0, 120),
          description: description.trim().slice(0, 1000),
          proposedDate: proposedDate.trim().slice(0, 120),
          finalDate: '',
          estimatedCost: Math.max(0, Math.min(100000, costNum)),
          locationName: locationName.trim().slice(0, 160),
          locationAddress: locationAddress.trim().slice(0, 240),
          extraInfo: extraInfo.trim().slice(0, 600),
          decisionMode: isAdmin ? decisionMode : 'majority',
          votingEndsAt,
          status: 'voting',
          votes: {},
          participation: {},
          albumId: '',
          potRequestId: '',
          creatorUid: user.uid,
          creatorName: displayName,
          createdAt: now,
          updatedAt: now,
        });
        await createNotification({
          type: 'activity',
          title: 'Nieuw activiteitenvoorstel',
          message: `${displayName} stelt "${title.trim()}" voor. De stemming loopt 24 uur.`,
          targetPage: 'activities',
          targetId: id,
          actorUid: user.uid,
          actorName: displayName,
        });
        toast('Voorstel geplaatst! De 24-uurs stemming is gestart.', 'success');
      }
      setModalOpen(false);
    } catch (err) {
      handleFirestoreError(err, editing ? OperationType.UPDATE : OperationType.CREATE, 'activities');
    } finally {
      setSaving(false);
    }
  };

  const handleVote = async (a: Activity, vote: 'yes' | 'no') => {
    if (!user) return;
    const now = new Date().toISOString();
    try {
      await updateDoc(doc(db, 'activities', a.id), {
        votes: {
          ...(a.votes || {}),
          [user.uid]: { name: displayName, vote, updatedAt: now },
        },
        updatedAt: now,
      });
      toast(`Stem opgeslagen: ${vote === 'yes' ? 'Voor' : 'Tegen'}.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `activities/${a.id}`);
    }
  };

  const handleExtendVoting = async (a: Activity) => {
    try {
      await updateDoc(doc(db, 'activities', a.id), {
        status: 'extended',
        votingEndsAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        updatedAt: new Date().toISOString(),
      });
      toast('Stemming met 24 uur verlengd.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `activities/${a.id}`);
    }
  };

  const handleReject = async (a: Activity) => {
    try {
      await updateDoc(doc(db, 'activities', a.id), {
        status: 'rejected',
        updatedAt: new Date().toISOString(),
      });
      toast('Activiteit afgewezen.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `activities/${a.id}`);
    }
  };

  const openApproveModal = (a: Activity) => {
    setApproveTarget(a);
    setFinalDate(a.finalDate || '');
    setCreatePot((a.estimatedCost || 0) > 0);
  };

  const handleConfirmApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approveTarget || !user) return;
    setSaving(true);
    try {
      await approveActivityWithLinks({
        activity: approveTarget,
        finalDate: finalDate || new Date().toISOString().slice(0, 10),
        createPotRequest: createPot,
        potParticipants: members,
        actorUid: user.uid,
        actorName: displayName,
        defaultAlbumCover: ASSETS.albumTrip,
      });
      toast('Activiteit vastgesteld en gekoppeld aan kalender, Fotoboek en pot.', 'success');
      setApproveTarget(null);
      setTab('approved');
    } finally {
      setSaving(false);
    }
  };

  const handleParticipation = async (a: Activity, status: ResponseChoice) => {
    if (!user) return;
    const now = new Date().toISOString();
    try {
      await updateDoc(doc(db, 'activities', a.id), {
        participation: {
          ...(a.participation || {}),
          [user.uid]: { name: displayName, status, updatedAt: now },
        },
        updatedAt: now,
      });
      await createNotification({
        type: 'participation',
        title: 'Deelname bijgewerkt',
        message: `${displayName} gaf "${PARTICIPATION_LABELS[status]}" aan voor ${a.title}.`,
        targetPage: 'activities',
        targetId: a.id,
        actorUid: user.uid,
        actorName: displayName,
      });
      toast(`Deelname opgeslagen: ${PARTICIPATION_LABELS[status]}.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `activities/${a.id}`);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !user) return;
    await moveToTrashAndDelete({
      entityType: 'activities',
      collectionName: 'activities',
      originalId: deleteTarget.id,
      label: deleteTarget.title,
      data: deleteTarget as unknown as Record<string, unknown>,
      deletedByUid: user.uid,
      deletedByName: displayName,
      isAdmin,
    });
    toast('Activiteit verwijderd.', 'success');
    setDeleteTarget(null);
  };

  const availabilityPreview = useMemo(() => {
    if (!finalDate) return [];
    return members.map((m) => ({
      member: m,
      status: getMemberAvailabilityForDate(m, finalDate, availabilityOverrides),
    }));
  }, [finalDate, members, availabilityOverrides]);

  return (
    <div className="space-y-4 animate-fade-in-up">
      <PageHeader
        title={siteConfig.pageTitles?.activities || 'Activiteitenplanner'}
        description={
          siteConfig.pageDescriptions?.activities ||
          'Stel grotere uitjes voor, stem samen en bespreek details.'
        }
        action={
          <button
            type="button"
            onClick={openCreate}
            className="liquid-btn-primary h-10 px-4 rounded-xl text-[13px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Voorstellen</span>
          </button>
        }
      />

      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black/25 border border-white/[0.08]">
        <button
          type="button"
          onClick={() => setTab('proposals')}
          className={`h-9 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
            tab === 'proposals' ? 'bg-white/[0.12] text-[#F2F6FA]' : 'text-[#98A9BE] hover:text-[#F2F6FA]'
          }`}
        >
          Stemming ({proposals.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('approved')}
          className={`h-9 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
            tab === 'approved' ? 'bg-white/[0.12] text-[#F2F6FA]' : 'text-[#98A9BE] hover:text-[#F2F6FA]'
          }`}
        >
          Vastgesteld ({approved.length})
        </button>
      </div>

      {tab === 'proposals' ? (
        proposals.length === 0 ? (
          <EmptyState
            icon={Compass}
            title="Geen openstaande voorstellen"
            description="Stel een dagje uit, weekend weg of vakantie voor. De groep krijgt 24 uur om te stemmen."
            actionLabel="Eerste voorstel plaatsen"
            onAction={openCreate}
          />
        ) : (
          <div className="grid grid-cols-1 gap-3.5">
            {proposals.map((a) => {
              const voteEntries = Object.values(a.votes || {});
              const yesVotes = voteEntries.filter((v) => v.vote === 'yes');
              const noVotes = voteEntries.filter((v) => v.vote === 'no');
              const totalVotes = voteEntries.length;
              const isTieOrLow = totalVotes <= 1 || yesVotes.length === noVotes.length;
              const myVote = user ? a.votes?.[user.uid]?.vote : undefined;
              const canManage = isAdmin || a.creatorUid === user?.uid;
              const votingEnded = Date.now() > new Date(a.votingEndsAt).getTime();

              return (
                <article key={a.id} className="glass-panel rounded-[22px] p-4 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-[16px] font-semibold text-[#F2F6FA]">{a.title}</h3>
                      <p className="text-[12px] text-[#98A9BE] mt-0.5">
                        Door {a.creatorName} ·{' '}
                        {a.decisionMode === 'majority' ? 'Meerderheid beslist' : 'Beheerders beslissen'}
                        {a.proposedDate ? ` · ${a.proposedDate}` : ''}
                      </p>
                    </div>
                    {canManage && (
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEdit(a)}
                          aria-label="Voorstel bewerken"
                          className="h-8 w-8 flex items-center justify-center rounded-lg text-[#98A9BE] hover:text-[#F2F6FA] hover:bg-white/[0.06] cursor-pointer"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(a)}
                          aria-label="Voorstel verwijderen"
                          className="h-8 w-8 flex items-center justify-center rounded-lg text-[#98A9BE] hover:text-rose-300 hover:bg-white/[0.06] cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  {a.description && (
                    <p className="text-[13px] text-[#CFDCE9] leading-relaxed">{a.description}</p>
                  )}

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-[#98A9BE]">
                    {a.estimatedCost ? (
                      <span className="tabular-nums">Geschat: {formatCurrency(a.estimatedCost)}</span>
                    ) : null}
                    {a.locationName && (
                      <a
                        href={getGoogleMapsSearchUrl(a.locationName, a.locationAddress)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#7FB3D5] hover:underline"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        <span>{a.locationName}</span>
                      </a>
                    )}
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="h-3.5 w-3.5" />
                      {votingEnded
                        ? 'Stemming gesloten'
                        : `Sluit ${formatDutchShortDate(a.votingEndsAt)}`}
                    </span>
                  </div>

                  {/* Voting buttons */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleVote(a, 'yes')}
                      className={`h-9 px-3 rounded-xl text-[12.5px] font-medium border transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        myVote === 'yes'
                          ? 'bg-[#6FB5AE]/22 text-[#DCEFE9] border-[#6FB5AE]/45'
                          : 'bg-white/[0.04] text-[#CFDCE9] border-white/[0.08] hover:bg-white/[0.07]'
                      }`}
                    >
                      <ThumbsUp className="h-3.5 w-3.5" />
                      <span>Voor ({yesVotes.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleVote(a, 'no')}
                      className={`h-9 px-3 rounded-xl text-[12.5px] font-medium border transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        myVote === 'no'
                          ? 'bg-rose-500/20 text-rose-100 border-rose-400/38'
                          : 'bg-white/[0.04] text-[#CFDCE9] border-white/[0.08] hover:bg-white/[0.07]'
                      }`}
                    >
                      <ThumbsDown className="h-3.5 w-3.5" />
                      <span>Tegen ({noVotes.length})</span>
                    </button>
                  </div>

                  <div className="text-[11.5px] text-[#98A9BE] space-y-0.5 pt-2 border-t border-white/[0.06]">
                    <p>
                      <strong className="text-[#6FB5AE] font-medium">Voor:</strong>{' '}
                      {yesVotes.length ? yesVotes.map((v) => v.name).join(', ') : 'Nog niemand'}
                    </p>
                    {noVotes.length > 0 && (
                      <p>
                        <strong className="text-rose-300 font-medium">Tegen:</strong>{' '}
                        {noVotes.map((v) => v.name).join(', ')}
                      </p>
                    )}
                    {isTieOrLow && (
                      <p className="text-[#7FB3D5] pt-0.5">
                        Bij gelijkspel of weinig stemmen beslist of verlengt een beheerder.
                      </p>
                    )}
                  </div>

                  {isAdmin && (
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-white/[0.06]">
                      <button
                        type="button"
                        onClick={() => openApproveModal(a)}
                        className="h-9 px-3 rounded-xl bg-[#7FB3D5]/16 text-[#DCEAF5] border border-[#7FB3D5]/32 text-xs font-medium hover:bg-[#7FB3D5]/24 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#7FB3D5]" />
                        <span>Vaststellen</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExtendVoting(a)}
                        className="h-9 px-3 rounded-xl border border-white/[0.1] text-xs text-[#98A9BE] hover:text-[#F2F6FA] cursor-pointer"
                      >
                        +24u verlengen
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReject(a)}
                        className="h-9 px-3 rounded-xl border border-rose-400/25 text-xs text-rose-200 hover:bg-rose-500/10 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Afwijzen</span>
                      </button>
                    </div>
                  )}

                  <CommentsSection
                    entityType="activity"
                    entityId={a.id}
                    label="Reacties & suggesties"
                    placeholder="Stel een vraag of doe een suggestie..."
                    notifyTitle={`Reactie op ${a.title}`}
                    notifyPage="activities"
                  />
                </article>
              );
            })}
          </div>
        )
      ) : approved.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="Nog geen vastgestelde activiteiten"
          description="Zodra Brent of Luc een activiteit goedkeurt verschijnt die hier met deelnemerslijst, automatisch Fotoboek-album en kalenderkoppeling."
        />
      ) : (
        <div className="space-y-4">
          {approved.map((a) => {
            const myPart = user ? a.participation?.[user.uid]?.status : undefined;
            const partEntries = Object.values(a.participation || {});
            const going = partEntries.filter((p) => p.status === 'going').map((p) => p.name);
            const maybe = partEntries.filter((p) => p.status === 'maybe').map((p) => p.name);
            const no = partEntries.filter((p) => p.status === 'no').map((p) => p.name);

            return (
              <article key={a.id} className="glass-panel rounded-[22px] p-4 sm:p-5 space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-[11.5px] font-medium text-[#6FB5AE]">
                      Vastgesteld · {a.finalDate ? formatDutchDate(a.finalDate) : 'Datum volgt'}
                    </p>
                    <h3 className="text-[18px] font-semibold text-[#F2F6FA]">{a.title}</h3>
                    {a.description && (
                      <p className="text-[13px] text-[#CFDCE9] leading-relaxed max-w-2xl">
                        {a.description}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    {a.albumId && (
                      <button
                        type="button"
                        onClick={() => setActivePage('photos', a.albumId)}
                        className="h-9 px-3 rounded-xl bg-white/[0.04] border border-white/[0.09] text-xs font-medium text-[#E6EEF5] hover:bg-white/[0.08] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Images className="h-3.5 w-3.5 text-[#7FB3D5]" />
                        <span>Album</span>
                      </button>
                    )}
                    {a.potRequestId && (
                      <button
                        type="button"
                        onClick={() => setActivePage('pot', a.potRequestId)}
                        className="h-9 px-3 rounded-xl bg-white/[0.04] border border-white/[0.09] text-xs font-medium text-[#E6EEF5] hover:bg-white/[0.08] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Wallet className="h-3.5 w-3.5 text-[#7FB3D5]" />
                        <span>Pot</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Location & Maps links */}
                {(a.locationName || a.locationAddress) && (
                  <div className="flex flex-wrap items-center gap-3 text-[12px] text-[#98A9BE]">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-[#7FB3D5]" />
                      <span>
                        {[a.locationName, a.locationAddress].filter(Boolean).join(' — ')}
                      </span>
                    </span>
                    <a
                      href={getGoogleMapsDirectionsUrl(a.locationName, a.locationAddress)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#7FB3D5] font-medium hover:underline"
                    >
                      <span>Route openen</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                )}

                {/* Participation */}
                <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
                  <p className="text-[11.5px] text-[#98A9BE]">Geef je deelname door:</p>
                  <div className="grid grid-cols-3 gap-2">
                    {(['going', 'maybe', 'no'] as ResponseChoice[]).map((choice) => {
                      const active = myPart === choice;
                      return (
                        <button
                          key={choice}
                          type="button"
                          onClick={() => handleParticipation(a, choice)}
                          className={`h-9 px-2.5 rounded-xl text-[12px] font-medium border transition-colors cursor-pointer ${
                            active
                              ? choice === 'going'
                                ? 'bg-[#6FB5AE]/22 text-[#DCEFE9] border-[#6FB5AE]/45'
                                : choice === 'maybe'
                                  ? 'bg-[#7FB3D5]/22 text-[#DCEAF5] border-[#7FB3D5]/45'
                                  : 'bg-rose-500/20 text-rose-100 border-rose-400/38'
                              : 'bg-white/[0.04] text-[#98A9BE] border-white/[0.08] hover:text-[#F2F6FA]'
                          }`}
                        >
                          {PARTICIPATION_LABELS[choice]}
                        </button>
                      );
                    })}
                  </div>
                  <div className="text-[11.5px] text-[#98A9BE] space-y-0.5">
                    <p>
                      <strong className="text-[#6FB5AE] font-medium">Gaat mee ({going.length}):</strong>{' '}
                      {going.length ? going.join(', ') : 'Nog niemand'}
                    </p>
                    {maybe.length > 0 && (
                      <p>
                        <strong className="text-[#7FB3D5] font-medium">Misschien ({maybe.length}):</strong>{' '}
                        {maybe.join(', ')}
                      </p>
                    )}
                    {no.length > 0 && (
                      <p>
                        <strong className="text-[#98A9BE] font-medium">Kan/wil niet ({no.length}):</strong>{' '}
                        {no.join(', ')}
                      </p>
                    )}
                  </div>
                </div>

                <CommentsSection
                  entityType="activity"
                  entityId={a.id}
                  label="Reacties & afstemming"
                  placeholder="Stel een vraag of bespreek details..."
                  notifyTitle={`Reactie op ${a.title}`}
                  notifyPage="activities"
                />
              </article>
            );
          })}
        </div>
      )}

      {/* Honest Google Maps note */}
      {!integrations.googleMapsConfigured && (
        <p className="text-xs text-[#728499] leading-relaxed">
          Locaties kun je direct invoeren met naam en adres; de knop "Route openen" linkt naar Google Maps.
        </p>
      )}

      {/* Proposal Modal */}
      <ModalShell
        open={modalOpen}
        title={editing ? 'Activiteit bewerken' : 'Activiteit voorstellen'}
        subtitle="Na het plaatsen start automatisch een stemming van 24 uur."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1">
            <label htmlFor="a-title" className="text-xs font-medium text-[#98A9BE]">
              Naam van de activiteit
            </label>
            <input
              id="a-title"
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Bijv. Weekendje Ardennen of dagje pretpark"
              className="glass-input w-full h-11 rounded-xl px-3.5 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="a-desc" className="text-xs font-medium text-[#98A9BE]">
              Beschrijving
            </label>
            <textarea
              id="a-desc"
              rows={3}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="glass-input w-full rounded-xl p-3 text-sm"
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="a-date" className="text-xs font-medium text-[#98A9BE]">
                Mogelijke datum of periode
              </label>
              <input
                id="a-date"
                type="text"
                maxLength={120}
                value={proposedDate}
                onChange={(e) => setProposedDate(e.target.value)}
                placeholder="Bijv. Mei of 14-16 juni"
                className="glass-input w-full h-11 rounded-xl px-3.5 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="a-cost" className="text-xs font-medium text-[#98A9BE]">
                Geschatte totale kosten (€)
              </label>
              <input
                id="a-cost"
                type="number"
                min={0}
                step="0.01"
                value={estimatedCost}
                onChange={(e) => setEstimatedCost(e.target.value)}
                placeholder="0.00"
                className="glass-input w-full h-11 rounded-xl px-3.5 text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="a-loc" className="text-xs font-medium text-[#98A9BE]">
                Locatie
              </label>
              <input
                id="a-loc"
                type="text"
                maxLength={160}
                value={locationName}
                onChange={(e) => setLocationName(e.target.value)}
                placeholder="Naam van plek"
                className="glass-input w-full h-11 rounded-xl px-3.5 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="a-addr" className="text-xs font-medium text-[#98A9BE]">
                Adres (optioneel)
              </label>
              <input
                id="a-addr"
                type="text"
                maxLength={240}
                value={locationAddress}
                onChange={(e) => setLocationAddress(e.target.value)}
                placeholder="Straat, stad"
                className="glass-input w-full h-11 rounded-xl px-3.5 text-sm"
              />
            </div>
          </div>
          <div className="space-y-1">
            <label htmlFor="a-extra" className="text-xs font-medium text-[#98A9BE]">
              Extra informatie
            </label>
            <textarea
              id="a-extra"
              rows={2}
              maxLength={600}
              value={extraInfo}
              onChange={(e) => setExtraInfo(e.target.value)}
              className="glass-input w-full rounded-xl p-3 text-sm"
            />
          </div>
          {isAdmin && (
            <div className="space-y-1">
              <label htmlFor="a-mode" className="text-xs font-medium text-[#98A9BE]">
                Beslisregel (beheerderskeuze)
              </label>
              <select
                id="a-mode"
                value={decisionMode}
                onChange={(e) => setDecisionMode(e.target.value as 'majority' | 'admin')}
                className="glass-input w-full h-11 rounded-xl px-3.5 text-sm"
              >
                <option value="majority">Meerderheid van de stemmen beslist</option>
                <option value="admin">Beheerders nemen de uiteindelijke beslissing</option>
              </select>
            </div>
          )}
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="liquid-btn-ghost h-10 px-4 rounded-xl text-sm"
            >
              Annuleren
            </button>
            <button
              type="submit"
              disabled={saving}
              className="liquid-btn-primary h-10 px-5 rounded-xl text-sm font-medium disabled:opacity-50"
            >
              {saving ? 'Opslaan...' : editing ? 'Opslaan' : 'Voorstel plaatsen'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Approve & Link Modal (Admin) */}
      <ModalShell
        open={Boolean(approveTarget)}
        title="Activiteit vaststellen"
        subtitle="Maakt automatisch een Fotoboek-album aan en koppelt aan Groepskalender en Groepshub."
        onClose={() => setApproveTarget(null)}
      >
        {approveTarget && (
          <form onSubmit={handleConfirmApprove} className="space-y-4">
            <p className="text-base font-semibold text-[#F2F6FA]">
              {approveTarget.title}
            </p>
            <div className="space-y-1">
              <label htmlFor="final-date" className="text-xs font-medium text-[#98A9BE]">
                Definitieve datum
              </label>
              <input
                id="final-date"
                type="date"
                required
                value={finalDate}
                onChange={(e) => setFinalDate(e.target.value)}
                className="glass-input w-full h-11 rounded-xl px-3.5 text-sm"
              />
            </div>

            {finalDate && (
              <div className="glass-subtile rounded-xl p-3.5 space-y-2">
                <p className="text-xs font-medium text-[#98A9BE]">
                  Beschikbaarheid op {formatDutchDate(finalDate)}:
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-xs">
                  {availabilityPreview.map(({ member, status }) => (
                    <div key={member.memberKey} className="flex items-center justify-between gap-2">
                      <span className="text-[#F2F6FA] truncate">
                        {member.displayName || member.name}
                      </span>
                      <span
                        className={
                          status === 'available'
                            ? 'text-[#6FB5AE]'
                            : status === 'unavailable'
                              ? 'text-rose-200'
                              : 'text-[#728499]'
                        }
                      >
                        {status === 'available' ? 'Vrij' : status === 'unavailable' ? 'Niet' : '?'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(approveTarget.estimatedCost || 0) > 0 && (
              <label className="flex items-center gap-3 text-sm text-[#F2F6FA] cursor-pointer">
                <input
                  type="checkbox"
                  checked={createPot}
                  onChange={(e) => setCreatePot(e.target.checked)}
                  className="h-4 w-4 accent-[#7FB3D5]"
                />
                <span>
                  Direct betaalverzoek aanmaken in De Mibombo Pot (
                  {formatCurrency(approveTarget.estimatedCost || 0)})
                </span>
              </label>
            )}

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setApproveTarget(null)}
                className="liquid-btn-ghost h-10 px-4 rounded-xl text-sm"
              >
                Annuleren
              </button>
              <button
                type="submit"
                disabled={saving}
                className="liquid-btn-primary h-10 px-5 rounded-xl text-sm font-medium"
              >
                {saving ? 'Vaststellen...' : 'Definitief vaststellen'}
              </button>
            </div>
          </form>
        )}
      </ModalShell>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Activiteit verwijderen"
        description={`Weet je zeker dat je "${deleteTarget?.title}" wilt verwijderen?`}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
