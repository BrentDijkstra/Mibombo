import React, { useState } from 'react';
import { deleteDoc, doc, setDoc, updateDoc } from 'firebase/firestore';
import {
  Shield,
  KeyRound,
  Copy,
  Check,
  Trash2,
  RotateCcw,
  History,
  UserCheck,
  UserX,
  UserPlus,
  ImagePlus,
  RefreshCw,
  ArrowLeftRight,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { db, handleFirestoreError, makeSafeId, OperationType } from '../lib/firebase';
import {
  addGroupMemberWithInvite,
  deleteHomePhoto,
  grantOrRevokeLucAdmin,
  logAdminAction,
  reassignHomePhoto,
  saveHomePhoto,
  unlinkMemberAccount,
} from '../lib/db';
import { DUTCH_MONTHS } from '../lib/constants';
import { compressImageFile, formatRelativeDutch, safeImageSrc } from '../lib/helpers';
import { MemberAvatar } from '../components/BrandLogo';
import { ConfirmModal, ModalShell, PageHeader } from '../components/UI';
import type { HomePhoto, Member, MemberKey, TrashItem } from '../types';

export function AdminPage() {
  const {
    user,
    currentMember,
    isAdmin,
    members,
    homePhotos,
    invites,
    auditLogs,
    trash,
    toast,
  } = useApp();

  const [tab, setTab] = useState<'members' | 'homephotos' | 'invites' | 'logs' | 'trash'>('members');

  // Invite creation
  const [inviteMemberKey, setInviteMemberKey] = useState<MemberKey>('luc');

  // Homefoto's management (admin-only, isolated from profile photos & Fotoboek)
  const [hpMemberKey, setHpMemberKey] = useState<MemberKey>('');
  const [hpPreviewUrl, setHpPreviewUrl] = useState('');
  const [hpSaving, setHpSaving] = useState(false);
  const [hpPreparing, setHpPreparing] = useState(false);
  const [hpReassignTargets, setHpReassignTargets] = useState<Record<string, MemberKey>>({});
  const [hpDeleteTarget, setHpDeleteTarget] = useState<HomePhoto | null>(null);
  const [hpDeleting, setHpDeleting] = useState(false);
  const [hpBusyKey, setHpBusyKey] = useState('');

  // Add member modal
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newBdayDay, setNewBdayDay] = useState('');
  const [newBdayMonth, setNewBdayMonth] = useState('');
  const [addingMember, setAddingMember] = useState(false);
  const [generatedInvite, setGeneratedInvite] = useState<{ name: string; url: string } | null>(
    null,
  );
  const [copiedNew, setCopiedNew] = useState(false);

  // Unlink member modal
  const [unlinkTarget, setUnlinkTarget] = useState<Member | null>(null);
  const [resetProfile, setResetProfile] = useState(false);
  const [unlinking, setUnlinking] = useState(false);

  if (!isAdmin || !user) {
    return (
      <div className="glass-panel rounded-[24px] p-6 text-center space-y-2">
        <Shield className="h-8 w-8 text-[#98A9BE] mx-auto" />
        <h1 className="text-lg font-semibold text-[#F2F6FA]">Geen toegang</h1>
        <p className="text-sm text-[#98A9BE]">
          Alleen beheerders kunnen Websitebeheer openen.
        </p>
      </div>
    );
  }

  const actorName = currentMember?.displayName || currentMember?.name || 'Beheerder';

  const handleOpenAddMember = () => {
    setNewName('');
    setNewBdayDay('');
    setNewBdayMonth('');
    setGeneratedInvite(null);
    setCopiedNew(false);
    setAddOpen(true);
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || addingMember) return;
    setAddingMember(true);
    try {
      const dayNum = newBdayDay ? Number(newBdayDay) : null;
      const monthNum = newBdayMonth ? Number(newBdayMonth) : null;
      const res = await addGroupMemberWithInvite({
        name: newName.trim(),
        birthdayDay: dayNum && dayNum >= 1 && dayNum <= 31 ? dayNum : null,
        birthdayMonth: monthNum && monthNum >= 1 && monthNum <= 12 ? monthNum : null,
        actorUid: user.uid,
        actorName,
        existingKeys: members.map((m) => m.memberKey),
      });
      setGeneratedInvite({ name: newName.trim(), url: res.inviteUrl });
      toast(`${newName.trim()} toegevoegd met persoonlijke uitnodigingslink.`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Kon lid niet toevoegen.', 'error');
    } finally {
      setAddingMember(false);
    }
  };

  const copyText = async (url: string, label = 'Uitnodigingslink gekopieerd.') => {
    try {
      await navigator.clipboard.writeText(url);
      toast(label, 'success');
      return true;
    } catch {
      toast('Kopiëren mislukt; selecteer de link handmatig.', 'info');
      return false;
    }
  };

  const handleCreateInvite = async () => {
    const target = members.find((m) => m.memberKey === inviteMemberKey);
    if (!target) return;
    const token = makeSafeId(`inv_${inviteMemberKey}`);
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'invites', token), {
        token,
        memberKey: target.memberKey,
        memberName: target.name,
        role: target.memberKey === 'luc' || target.memberKey === 'brent' ? 'admin' : 'member',
        status: 'open',
        createdByUid: user.uid,
        createdAt: now,
      });
      await logAdminAction({
        actorUid: user.uid,
        actorName,
        action: 'uitnodiging_aangemaakt',
        entityType: 'invites',
        entityId: token,
        summary: `Persoonlijke uitnodigingslink aangemaakt voor ${target.name}.`,
      });
      toast(`Uitnodigingslink aangemaakt voor ${target.name}.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `invites/${token}`);
    }
  };

  const copyInviteLink = async (token: string) => {
    const url = `${window.location.origin}/?invite=${encodeURIComponent(token)}`;
    await copyText(url);
  };

  const revokeInvite = async (token: string) => {
    try {
      await updateDoc(doc(db, 'invites', token), { status: 'revoked' });
      toast('Uitnodiging ingetrokken.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `invites/${token}`);
    }
  };

  const handleToggleLucAdmin = async (makeAdmin: boolean) => {
    const luc = members.find((m) => m.memberKey === 'luc');
    if (!luc?.claimedUid) {
      toast(
        'Luc moet eerst zijn persoonlijke uitnodiging activeren voordat beheerdersrechten kunnen worden gekoppeld.',
        'info',
      );
      return;
    }
    await grantOrRevokeLucAdmin({
      lucUid: luc.claimedUid,
      makeAdmin,
      actorUid: user.uid,
      actorName,
    });
    toast(
      makeAdmin ? 'Luc is nu Beheerder.' : 'Beheerdersrechten van Luc ingetrokken.',
      'success',
    );
  };

  const handleConfirmUnlink = async () => {
    if (!unlinkTarget || unlinking) return;
    setUnlinking(true);
    try {
      const oldInviteIds = invites
        .filter((inv) => inv.memberKey === unlinkTarget.memberKey && inv.status !== 'revoked')
        .map((inv) => inv.id);

      await unlinkMemberAccount({
        member: unlinkTarget,
        resetProfile,
        oldInviteIds,
        actorUid: user.uid,
        actorName,
      });
      toast(
        `${unlinkTarget.name} is losgekoppeld en kan met een nieuwe uitnodiging opnieuw inloggen.`,
        'success',
      );
      setUnlinkTarget(null);
      setResetProfile(false);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Kon lid niet loskoppelen.', 'error');
    } finally {
      setUnlinking(false);
    }
  };

  const handleRestoreTrash = async (item: TrashItem) => {
    try {
      await setDoc(doc(db, item.entityType, item.originalId), {
        ...item.data,
        updatedAt: new Date().toISOString(),
      });
      await deleteDoc(doc(db, 'trash', item.id));
      await logAdminAction({
        actorUid: user.uid,
        actorName,
        action: 'item_hersteld',
        entityType: item.entityType,
        entityId: item.originalId,
        summary: `Hersteld uit prullenbak: ${item.label}`,
      });
      toast(`"${item.label}" hersteld.`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Kon item niet herstellen.', 'error');
    }
  };

  const handlePermanentDeleteTrash = async (item: TrashItem) => {
    try {
      await deleteDoc(doc(db, 'trash', item.id));
      toast('Definitief verwijderd uit prullenbak.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `trash/${item.id}`);
    }
  };

  const selectedHpMemberKey = hpMemberKey || members[0]?.memberKey || '';

  const handleHpFileSelect = async (file?: File | null) => {
    if (!file) return;
    setHpPreparing(true);
    try {
      const dataUrl = await compressImageFile(file, 720, 0.8);
      setHpPreviewUrl(dataUrl);
      toast('Foto voorbereid. Kies een naam en tik op Opslaan.', 'info');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Kon foto niet laden.', 'error');
    } finally {
      setHpPreparing(false);
    }
  };

  const handleSaveHp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHpMemberKey || !hpPreviewUrl || hpSaving) return;
    const member = members.find((m) => m.memberKey === selectedHpMemberKey);
    if (!member) return;
    const isReplace = homePhotos.some((h) => h.memberKey === member.memberKey);
    setHpSaving(true);
    try {
      await saveHomePhoto({
        memberKey: member.memberKey,
        memberName: member.displayName || member.name,
        imageUrl: hpPreviewUrl,
        actorUid: user.uid,
        actorName,
        isReplace,
      });
      setHpPreviewUrl('');
      toast(
        isReplace
          ? `Homefoto van ${member.displayName || member.name} vervangen.`
          : `Homefoto gekoppeld aan ${member.displayName || member.name}.`,
        'success',
      );
    } catch {
      toast('Kon de homefoto niet opslaan.', 'error');
    } finally {
      setHpSaving(false);
    }
  };

  const handleQuickReplaceHp = async (photo: HomePhoto, file?: File | null) => {
    if (!file) return;
    setHpBusyKey(photo.memberKey);
    try {
      const dataUrl = await compressImageFile(file, 720, 0.8);
      await saveHomePhoto({
        memberKey: photo.memberKey,
        memberName: photo.memberName,
        imageUrl: dataUrl,
        actorUid: user.uid,
        actorName,
        isReplace: true,
      });
      toast(`Homefoto van ${photo.memberName} vervangen.`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Kon foto niet vervangen.', 'error');
    } finally {
      setHpBusyKey('');
    }
  };

  const handleReassignHp = async (photo: HomePhoto) => {
    const targetKey = hpReassignTargets[photo.memberKey];
    if (!targetKey || targetKey === photo.memberKey) return;
    const targetMember = members.find((m) => m.memberKey === targetKey);
    if (!targetMember) return;
    setHpBusyKey(photo.memberKey);
    try {
      const willSwap = homePhotos.some((h) => h.memberKey === targetKey);
      await reassignHomePhoto({
        fromMemberKey: photo.memberKey,
        fromMemberName: photo.memberName,
        toMemberKey: targetMember.memberKey,
        toMemberName: targetMember.displayName || targetMember.name,
        existingPhotos: homePhotos,
        actorUid: user.uid,
        actorName,
      });
      setHpReassignTargets((prev) => {
        const next = { ...prev };
        delete next[photo.memberKey];
        return next;
      });
      toast(
        willSwap
          ? `Homefoto’s gewisseld tussen ${photo.memberName} en ${targetMember.displayName || targetMember.name}.`
          : `Homefoto gekoppeld aan ${targetMember.displayName || targetMember.name}.`,
        'success',
      );
    } catch {
      toast('Kon koppeling niet wijzigen.', 'error');
    } finally {
      setHpBusyKey('');
    }
  };

  const handleConfirmDeleteHp = async () => {
    if (!hpDeleteTarget || hpDeleting) return;
    setHpDeleting(true);
    try {
      await deleteHomePhoto({
        memberKey: hpDeleteTarget.memberKey,
        memberName: hpDeleteTarget.memberName,
        actorUid: user.uid,
        actorName,
      });
      toast(`Homefoto van ${hpDeleteTarget.memberName} verwijderd.`, 'info');
      setHpDeleteTarget(null);
    } catch {
      toast('Kon homefoto niet verwijderen.', 'error');
    } finally {
      setHpDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Beheer"
        description="Beheer groepsleden, homefoto’s, eenmalige uitnodigingen, logboek en prullenbak."
      />

      {/* Calm Tab Strip */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {([
          ['members', `Leden (${members.length})`],
          ['homephotos', `Homefoto’s (${homePhotos.length})`],
          ['invites', `Uitnodigingen (${invites.length})`],
          ['logs', `Logboek (${auditLogs.length})`],
          ['trash', `Prullenbak (${trash.length})`],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`h-9 px-3.5 rounded-xl text-xs font-medium whitespace-nowrap transition-colors border cursor-pointer ${
              tab === id
                ? 'bg-[#7FB3D5]/18 text-[#DCEAF5] border-[#7FB3D5]/35'
                : 'bg-white/[0.04] text-[#98A9BE] border-white/[0.08] hover:text-[#F2F6FA]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Members */}
      {tab === 'members' && (
        <section className="glass-panel rounded-[24px] p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#F2F6FA]">
                Groepsleden ({members.length})
              </h2>
              <p className="text-xs text-[#98A9BE] mt-0.5">
                Voeg nieuwe leden toe of koppel een bestaand account los om het te resetten.
              </p>
            </div>
            <button
              type="button"
              onClick={handleOpenAddMember}
              className="liquid-btn-primary h-10 px-4 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 shrink-0"
            >
              <UserPlus className="h-4 w-4" />
              <span>+ Lid toevoegen</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {members.map((m) => {
              const isSelf = m.claimedUid === user.uid;
              return (
                <div key={m.memberKey} className="glass-subtile rounded-2xl p-3 space-y-2.5">
                  <div className="flex items-center gap-3">
                    <MemberAvatar name={m.displayName || m.name} photoUrl={m.photoUrl} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#F2F6FA] truncate">
                        {m.displayName || m.name} {isSelf ? '(jij)' : ''}
                      </p>
                      <p className="text-[11.5px] text-[#98A9BE]">
                        {m.isAdmin ? 'Beheerder' : 'Groepslid'} ·{' '}
                        {m.claimed ? 'Account actief' : 'Wacht op uitnodiging'}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {m.memberKey === 'luc' && m.claimed && (
                      <button
                        type="button"
                        onClick={() => handleToggleLucAdmin(!m.isAdmin)}
                        className="h-8 px-3 rounded-xl bg-[#7FB3D5]/14 text-[#DCEAF5] border border-[#7FB3D5]/28 text-[11.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        <span>{m.isAdmin ? 'Rechten intrekken' : 'Maak Luc beheerder'}</span>
                      </button>
                    )}
                    {m.claimed && !isSelf && (
                      <button
                        type="button"
                        onClick={() => {
                          setUnlinkTarget(m);
                          setResetProfile(false);
                        }}
                        className="h-8 px-3 rounded-xl bg-rose-500/12 text-rose-100 border border-rose-400/28 text-[11.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <UserX className="h-3.5 w-3.5" />
                        <span>Loskoppelen / Reset</span>
                      </button>
                    )}
                    {!m.claimed && (
                      <button
                        type="button"
                        onClick={() => {
                          setInviteMemberKey(m.memberKey);
                          setTab('invites');
                        }}
                        className="liquid-btn-ghost h-8 px-3 rounded-xl text-[11.5px] font-medium"
                      >
                        Uitnodigen
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Homefoto's (Admin-only, isolated from profile photos & Fotoboek) */}
      {tab === 'homephotos' && (
        <div className="space-y-4">
          <form onSubmit={handleSaveHp} className="glass-panel rounded-[24px] p-4 sm:p-5 space-y-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <ImagePlus className="h-4 w-4 text-[#7FB3D5]" />
                <h2 className="text-base font-semibold text-[#F2F6FA]">
                  Homefoto uploaden of vervangen
                </h2>
              </div>
              <p className="text-xs text-[#98A9BE] leading-relaxed">
                Alleen beheerders kunnen deze foto’s aanpassen. Ze zijn uitsluitend bedoeld voor de weergave op de homepagina en veranderen niets aan profielfoto’s of het Fotoboek.
              </p>
            </div>

            <div className="space-y-1">
              <label htmlFor="hp-member-select" className="text-xs font-medium text-[#98A9BE]">
                Koppel aan groepslid
              </label>
              <select
                id="hp-member-select"
                value={selectedHpMemberKey}
                onChange={(e) => setHpMemberKey(e.target.value as MemberKey)}
                className="glass-input w-full h-11 rounded-xl px-3.5 text-sm"
              >
                {members.map((m) => {
                  const hasPhoto = homePhotos.some((h) => h.memberKey === m.memberKey);
                  return (
                    <option key={m.memberKey} value={m.memberKey}>
                      {m.displayName || m.name}
                      {hasPhoto ? ' (heeft al een homefoto — wordt vervangen)' : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="hp-file-upload"
                className="liquid-btn-ghost w-full h-11 px-4 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Upload className="h-4 w-4 text-[#7FB3D5]" />
                <span>{hpPreparing ? 'Foto voorbereiden...' : 'Foto kiezen'}</span>
                <input
                  id="hp-file-upload"
                  type="file"
                  accept="image/*"
                  disabled={hpPreparing || hpSaving}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    handleHpFileSelect(file);
                  }}
                  className="sr-only"
                />
              </label>

              {hpPreviewUrl && (
                <div className="glass-subtile rounded-2xl p-3 flex items-center gap-3">
                  <div className="h-16 w-16 rounded-xl overflow-hidden border border-white/15 shrink-0 bg-[#0D1626]">
                    <img
                      src={hpPreviewUrl}
                      alt="Voorbeeld van geselecteerde homefoto"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-xs font-medium text-[#F2F6FA]">Voorbeeld klaar</p>
                    <button
                      type="button"
                      onClick={() => setHpPreviewUrl('')}
                      className="text-[11px] text-[#98A9BE] hover:text-rose-200 cursor-pointer"
                    >
                      Keuze annuleren
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={!hpPreviewUrl || !selectedHpMemberKey || hpSaving || hpPreparing}
              className="liquid-btn-primary w-full h-11 px-5 rounded-xl text-sm font-medium disabled:opacity-45 cursor-pointer"
            >
              {hpSaving
                ? 'Opslaan...'
                : homePhotos.some((h) => h.memberKey === selectedHpMemberKey)
                  ? 'Bestaande homefoto vervangen'
                  : 'Homefoto koppelen & opslaan'}
            </button>
          </form>

          <section className="glass-panel rounded-[24px] p-4 sm:p-5 space-y-3">
            <h3 className="text-base font-semibold text-[#F2F6FA]">
              Gekoppelde homefoto’s ({homePhotos.length})
            </h3>
            {homePhotos.length === 0 ? (
              <p className="text-xs text-[#98A9BE] py-2 leading-relaxed">
                Nog geen homefoto’s ingesteld. Tot die tijd toont de homepagina automatisch de nieuwste echte foto uit het Fotoboek.
              </p>
            ) : (
              <div className="space-y-3">
                {homePhotos.map((photo) => {
                  const busy = hpBusyKey === photo.memberKey;
                  const targetKey = hpReassignTargets[photo.memberKey] || '';
                  const memberLabel =
                    members.find((m) => m.memberKey === photo.memberKey)?.displayName ||
                    photo.memberName;
                  const targetHasPhoto = targetKey
                    ? homePhotos.some((h) => h.memberKey === targetKey)
                    : false;

                  return (
                    <div key={photo.memberKey} className="glass-subtile rounded-2xl p-3 space-y-3">
                      <div className="flex items-center gap-3">
                        <div className="h-16 w-16 rounded-xl overflow-hidden border border-white/12 shrink-0 bg-[#0D1626]">
                          <img
                            src={safeImageSrc(photo.imageUrl)}
                            alt={`Homefoto van ${memberLabel}`}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="text-sm font-semibold text-[#F2F6FA] truncate">
                            {memberLabel}
                          </p>
                          <p className="text-[11px] text-[#98A9BE]">
                            Bijgewerkt {formatRelativeDutch(photo.updatedAt)}
                          </p>
                        </div>
                      </div>

                      {/* Reassign / swap member name */}
                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`Koppel homefoto van ${memberLabel} aan andere naam`}
                          value={targetKey}
                          disabled={busy}
                          onChange={(e) =>
                            setHpReassignTargets((prev) => ({
                              ...prev,
                              [photo.memberKey]: e.target.value as MemberKey,
                            }))
                          }
                          className="glass-input flex-1 min-w-0 h-9 rounded-xl px-2.5 text-xs"
                        >
                          <option value="">Koppel aan andere naam...</option>
                          {members
                            .filter((m) => m.memberKey !== photo.memberKey)
                            .map((m) => (
                              <option key={m.memberKey} value={m.memberKey}>
                                {m.displayName || m.name}
                                {homePhotos.some((h) => h.memberKey === m.memberKey)
                                  ? ' (wisselen)'
                                  : ''}
                              </option>
                            ))}
                        </select>
                        <button
                          type="button"
                          disabled={!targetKey || busy}
                          onClick={() => handleReassignHp(photo)}
                          className="h-9 px-3 rounded-xl bg-[#7FB3D5]/14 text-[#DCEAF5] border border-[#7FB3D5]/28 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40 shrink-0 cursor-pointer"
                        >
                          <ArrowLeftRight className="h-3.5 w-3.5" />
                          <span>{targetHasPhoto ? 'Wissel' : 'Koppel'}</span>
                        </button>
                      </div>

                      {/* Replace & delete actions */}
                      <div className="flex items-center gap-2">
                        <label
                          htmlFor={`hp-replace-${photo.memberKey}`}
                          className={`liquid-btn-ghost flex-1 h-9 px-3 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                            busy ? 'opacity-50 pointer-events-none' : ''
                          }`}
                        >
                          <RefreshCw className="h-3.5 w-3.5 text-[#7FB3D5]" />
                          <span>{busy ? 'Bezig...' : 'Vervangen'}</span>
                          <input
                            id={`hp-replace-${photo.memberKey}`}
                            type="file"
                            accept="image/*"
                            disabled={busy}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              handleQuickReplaceHp(photo, file);
                            }}
                            className="sr-only"
                          />
                        </label>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setHpDeleteTarget(photo)}
                          className="h-9 px-3.5 rounded-xl border border-rose-400/28 text-xs font-medium text-rose-100 inline-flex items-center gap-1.5 hover:bg-rose-500/12 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Verwijderen</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Invites */}
      {tab === 'invites' && (
        <div className="space-y-4">
          <section className="glass-panel rounded-[24px] p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#7FB3D5]" />
              <h2 className="text-base font-semibold text-[#F2F6FA]">
                Uitnodigingslink maken
              </h2>
            </div>
            <p className="text-xs text-[#98A9BE] leading-relaxed">
              Elke link is persoonlijk en eenmalig geldig voor het gekozen groepslid.
            </p>
            <div className="space-y-2.5">
              <select
                value={inviteMemberKey}
                onChange={(e) => setInviteMemberKey(e.target.value as MemberKey)}
                className="glass-input w-full h-11 rounded-xl px-3.5 text-sm"
              >
                {members.map((m) => (
                  <option key={m.memberKey} value={m.memberKey}>
                    {m.name} {m.claimed ? '(al actief)' : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleCreateInvite}
                className="liquid-btn-primary w-full h-11 px-5 rounded-xl text-sm font-medium"
              >
                Unieke link genereren
              </button>
            </div>
          </section>

          <section className="glass-panel rounded-[24px] p-4 sm:p-5 space-y-2.5">
            {invites.length === 0 ? (
              <p className="text-xs text-[#98A9BE] py-2">Nog geen uitnodigingen aangemaakt.</p>
            ) : (
              invites.map((inv) => (
                <div key={inv.id} className="glass-subtile rounded-2xl p-3 space-y-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#F2F6FA]">
                      {inv.memberName}{' '}
                      <span className="font-normal text-[11.5px] text-[#98A9BE]">
                        ·{' '}
                        {inv.status === 'open'
                          ? 'Open'
                          : inv.status === 'used'
                            ? 'Gebruikt'
                            : 'Ingetrokken'}
                      </span>
                    </p>
                    <p className="text-[11px] font-mono text-[#728499] truncate mt-0.5">
                      {inv.token}
                    </p>
                  </div>
                  {inv.status === 'open' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => copyInviteLink(inv.token)}
                        className="h-8 px-3 rounded-xl bg-[#7FB3D5]/14 text-[#DCEAF5] border border-[#7FB3D5]/28 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>Kopieer link</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => revokeInvite(inv.token)}
                        className="h-8 px-3 rounded-xl border border-rose-400/28 text-xs text-rose-100 cursor-pointer"
                      >
                        Intrekken
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {/* Audit Logs */}
      {tab === 'logs' && (
        <section className="glass-panel rounded-[24px] p-4 sm:p-5 space-y-2.5">
          {auditLogs.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#98A9BE] flex flex-col items-center gap-2">
              <History className="h-6 w-6 text-[#7FB3D5]" />
              <p>Nog geen beheerdersacties gelogd.</p>
            </div>
          ) : (
            auditLogs.map((log) => (
              <div key={log.id} className="glass-subtile rounded-2xl p-3 space-y-1">
                <p className="text-xs font-medium text-[#F2F6FA] leading-snug">{log.summary}</p>
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#98A9BE]">
                  <span className="truncate">
                    {log.actorName} · {log.action}
                  </span>
                  <span className="tabular-nums whitespace-nowrap shrink-0">
                    {formatRelativeDutch(log.createdAt)}
                  </span>
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {/* Trash / Restore */}
      {tab === 'trash' && (
        <section className="glass-panel rounded-[24px] p-4 sm:p-5 space-y-2.5">
          {trash.length === 0 ? (
            <p className="p-6 text-center text-xs text-[#98A9BE]">
              De prullenbak is leeg.
            </p>
          ) : (
            trash.map((item) => (
              <div key={item.id} className="glass-subtile rounded-2xl p-3 space-y-2.5">
                <div>
                  <p className="text-sm font-semibold text-[#F2F6FA]">{item.label}</p>
                  <p className="text-[11px] text-[#98A9BE]">
                    {item.entityType} · Door {item.deletedByName} ·{' '}
                    {formatRelativeDutch(item.deletedAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleRestoreTrash(item)}
                    className="h-8 px-3 rounded-xl bg-[#7FB3D5]/14 text-[#DCEAF5] border border-[#7FB3D5]/28 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Herstellen</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePermanentDeleteTrash(item)}
                    aria-label="Definitief verwijderen"
                    className="h-8 px-3 rounded-xl border border-rose-400/28 text-rose-100 inline-flex items-center gap-1.5 text-xs cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Verwijder</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {/* + Lid toevoegen Modal */}
      <ModalShell
        open={addOpen}
        title="Lid toevoegen"
        subtitle="Maak een nieuw groepslid aan en deel direct de persoonlijke uitnodigingslink."
        onClose={() => setAddOpen(false)}
      >
        {!generatedInvite ? (
          <form onSubmit={handleAddMember} className="space-y-4">
            <div className="space-y-1">
              <label htmlFor="new-member-name" className="text-xs font-medium text-[#98A9BE]">
                Naam van het nieuwe lid
              </label>
              <input
                id="new-member-name"
                type="text"
                required
                maxLength={40}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Bijv. Daan"
                className="glass-input w-full h-11 rounded-xl px-3.5 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="new-member-day" className="text-xs font-medium text-[#98A9BE]">
                  Verjaardag dag (optioneel)
                </label>
                <input
                  id="new-member-day"
                  type="number"
                  min={1}
                  max={31}
                  value={newBdayDay}
                  onChange={(e) => setNewBdayDay(e.target.value)}
                  placeholder="1 - 31"
                  className="glass-input w-full h-11 rounded-xl px-3.5 text-sm tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="new-member-month" className="text-xs font-medium text-[#98A9BE]">
                  Maand (optioneel)
                </label>
                <select
                  id="new-member-month"
                  value={newBdayMonth}
                  onChange={(e) => setNewBdayMonth(e.target.value)}
                  className="glass-input w-full h-11 rounded-xl px-3 text-sm"
                >
                  <option value="">Niet ingevuld</option>
                  {DUTCH_MONTHS.map((m, i) => (
                    <option key={m} value={i + 1}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="liquid-btn-ghost h-10 px-4 rounded-xl text-sm"
              >
                Annuleren
              </button>
              <button
                type="submit"
                disabled={addingMember || !newName.trim()}
                className="liquid-btn-primary h-10 px-5 rounded-xl text-sm font-medium disabled:opacity-50"
              >
                {addingMember ? 'Aanmaken...' : 'Toevoegen & link maken'}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="glass-subtile rounded-2xl p-3.5 space-y-2">
              <p className="text-sm font-medium text-[#F2F6FA]">
                {generatedInvite.name} is toegevoegd aan de groep
              </p>
              <p className="text-xs text-[#98A9BE] leading-relaxed">
                Deel deze eenmalige uitnodigingslink met {generatedInvite.name}. Na het openen en inloggen wordt het account automatisch gekoppeld.
              </p>
              <div className="rounded-xl bg-[#09101C]/70 border border-white/[0.08] p-2.5 text-[11.5px] font-mono text-[#CFDCE9] break-all">
                {generatedInvite.url}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="liquid-btn-ghost h-10 px-4 rounded-xl text-sm"
              >
                Sluiten
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyText(generatedInvite.url);
                  if (ok) setCopiedNew(true);
                }}
                className="liquid-btn-primary h-10 px-5 rounded-xl text-sm font-medium inline-flex items-center gap-1.5"
              >
                {copiedNew ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                <span>{copiedNew ? 'Gekopieerd' : 'Kopieer link'}</span>
              </button>
            </div>
          </div>
        )}
      </ModalShell>

      {/* Unlink / Reset confirmation modal */}
      <ConfirmModal
        open={Boolean(unlinkTarget)}
        title={unlinkTarget ? `${unlinkTarget.name} loskoppelen?` : 'Lid loskoppelen'}
        description={`Het account van ${unlinkTarget?.name || ''} wordt direct losgekoppeld en oude uitnodigingen worden ingetrokken. Daarna kan dit lid met een nieuwe uitnodigingslink opnieuw inloggen.`}
        confirmLabel={unlinking ? 'Bezig...' : 'Loskoppelen'}
        danger
        onConfirm={handleConfirmUnlink}
        onCancel={() => {
          setUnlinkTarget(null);
          setResetProfile(false);
        }}
      >
        <label className="glass-subtile rounded-2xl p-3 flex items-start gap-2.5 cursor-pointer text-xs text-[#F2F6FA]">
          <input
            type="checkbox"
            checked={resetProfile}
            onChange={(e) => setResetProfile(e.target.checked)}
            className="h-4 w-4 accent-[#7FB3D5] mt-0.5 shrink-0"
          />
          <span className="leading-relaxed">
            Ook profielgegevens (foto, bio, verjaardag, beschikbaarheid) resetten
          </span>
        </label>
      </ConfirmModal>

      {/* Delete Homephoto confirmation modal */}
      <ConfirmModal
        open={Boolean(hpDeleteTarget)}
        title={hpDeleteTarget ? `Homefoto van ${hpDeleteTarget.memberName} verwijderen?` : 'Homefoto verwijderen'}
        description="De foto wordt alleen van de homepagina verwijderd. Profielfoto’s en het Fotoboek blijven ongewijzigd."
        confirmLabel={hpDeleting ? 'Bezig...' : 'Verwijderen'}
        danger
        onConfirm={handleConfirmDeleteHp}
        onCancel={() => setHpDeleteTarget(null)}
      />
    </div>
  );
}
