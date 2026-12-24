import React, { useEffect, useState } from 'react';
import { deleteDoc, doc, setDoc, updateDoc } from 'firebase/firestore';
import { LogOut, Save, Shield, Trash2, CalendarCheck, Bell } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { updateOwnNotificationPrefs } from '../lib/db';
import {
  AVAILABILITY_LABELS,
  DEFAULT_NOTIFICATION_PREFS,
  DUTCH_MONTHS,
  DUTCH_WEEKDAYS,
} from '../lib/constants';
import {
  compressImageFile,
  formatBirthdayLabel,
  formatDutchDateTime,
  isSafeHttpUrl,
} from '../lib/helpers';
import { MemberAvatar } from '../components/BrandLogo';
import { PageHeader } from '../components/UI';
import { PWAInstallCard } from '../components/PWAInstallPrompt';
import type { AvailabilityStatus, NotificationPrefs } from '../types';

export function MybomboPage() {
  const {
    user,
    currentMember,
    userPrivate,
    meetups,
    activities,
    availabilityOverrides,
    isAdmin,
    siteConfig,
    logout,
    toast,
  } = useApp();

  const [tab, setTab] = useState<'profile' | 'availability' | 'plans' | 'settings'>('profile');

  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [birthdayDay, setBirthdayDay] = useState('');
  const [birthdayMonth, setBirthdayMonth] = useState('');
  const [recurring, setRecurring] = useState<Record<string, AvailabilityStatus>>({});
  const [saving, setSaving] = useState(false);

  const [overrideDate, setOverrideDate] = useState('');
  const [overrideStatus, setOverrideStatus] = useState<AvailabilityStatus>('unavailable');
  const [overrideNote, setOverrideNote] = useState('');

  const [prefs, setPrefs] = useState<NotificationPrefs>(DEFAULT_NOTIFICATION_PREFS);

  useEffect(() => {
    if (!currentMember) return;
    setDisplayName(currentMember.displayName || currentMember.name || '');
    setBio(currentMember.bio || '');
    setPhotoUrl(currentMember.photoUrl || '');
    setBirthdayDay(currentMember.birthdayDay ? String(currentMember.birthdayDay) : '');
    setBirthdayMonth(currentMember.birthdayMonth ? String(currentMember.birthdayMonth) : '');
    setRecurring(currentMember.recurringAvailability || {});
  }, [currentMember]);

  useEffect(() => {
    if (userPrivate?.notificationPrefs) {
      setPrefs({ ...DEFAULT_NOTIFICATION_PREFS, ...userPrivate.notificationPrefs });
    }
  }, [userPrivate]);

  if (!currentMember || !user) return null;

  const myMeetups = meetups.filter(
    (m) => m.creatorUid === user.uid || m.responses?.[user.uid],
  );
  const myActivities = activities.filter(
    (a) => a.creatorUid === user.uid || a.participation?.[user.uid] || a.votes?.[user.uid],
  );
  const myOverrides = availabilityOverrides
    .filter((o) => o.memberKey === currentMember.memberKey)
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));

  const handlePhotoUpload = async (file?: File | null) => {
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 320, 0.78);
      setPhotoUrl(dataUrl);
      toast('Profielfoto voorbereid. Klik op Opslaan om te bewaren.', 'info');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Kon afbeelding niet laden.', 'error');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const dayNum = birthdayDay ? Number(birthdayDay) : null;
    const monthNum = birthdayMonth ? Number(birthdayMonth) : null;
    const validPhoto =
      photoUrl.startsWith('data:image/') || isSafeHttpUrl(photoUrl.trim()) ? photoUrl.trim() : '';

    try {
      await updateDoc(doc(db, 'members', currentMember.memberKey), {
        displayName: (displayName.trim() || currentMember.name).slice(0, 60),
        bio: bio.trim().slice(0, 280),
        photoUrl: validPhoto,
        birthdayDay: dayNum && dayNum >= 1 && dayNum <= 31 ? dayNum : null,
        birthdayMonth: monthNum && monthNum >= 1 && monthNum <= 12 ? monthNum : null,
        updatedAt: new Date().toISOString(),
      });
      toast('Mybombo-profiel opgeslagen.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `members/${currentMember.memberKey}`);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRecurring = async () => {
    setSaving(true);
    try {
      await updateDoc(doc(db, 'members', currentMember.memberKey), {
        recurringAvailability: recurring,
        updatedAt: new Date().toISOString(),
      });
      toast('Terugkerende beschikbaarheid opgeslagen.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `members/${currentMember.memberKey}`);
    } finally {
      setSaving(false);
    }
  };

  const handleAddOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overrideDate) return;
    const id = `${currentMember.memberKey}_${overrideDate}`;
    try {
      await setDoc(doc(db, 'availabilityOverrides', id), {
        uid: user.uid,
        memberKey: currentMember.memberKey,
        memberName: currentMember.displayName || currentMember.name,
        dateKey: overrideDate,
        status: overrideStatus,
        note: overrideNote.trim().slice(0, 160),
        updatedAt: new Date().toISOString(),
      });
      setOverrideDate('');
      setOverrideNote('');
      toast('Uitzondering opgeslagen in de Groepskalender.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `availabilityOverrides/${id}`);
    }
  };

  const handleDeleteOverride = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'availabilityOverrides', id));
      toast('Uitzondering verwijderd.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `availabilityOverrides/${id}`);
    }
  };

  const handleSavePrefs = async () => {
    await updateOwnNotificationPrefs(user.uid, prefs);
    toast('Meldingsvoorkeuren opgeslagen.', 'success');
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={siteConfig.pageTitles?.mybombo || 'Mybombo'}
        description={
          siteConfig.pageDescriptions?.mybombo ||
          'Je profiel, verjaardag, beschikbaarheid en voorkeuren.'
        }
      />

      {/* Profile Summary */}
      <div className="glass-panel rounded-[24px] p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center gap-3.5">
          <MemberAvatar
            name={currentMember.displayName || currentMember.name}
            photoUrl={photoUrl || currentMember.photoUrl}
            size="lg"
          />
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold text-[#F2F6FA] truncate">
              {currentMember.displayName || currentMember.name}
            </h2>
            <p className="text-xs text-[#98A9BE]">
              {isAdmin ? 'Beheerder' : 'Groepslid'} ·{' '}
              {formatBirthdayLabel(currentMember.birthdayDay, currentMember.birthdayMonth)}
            </p>
            <p className="text-[11px] text-[#728499] truncate mt-0.5">{user.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={logout}
          className="liquid-btn-ghost w-full h-10 px-4 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-2"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Uitloggen</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {([
          ['profile', 'Profiel'],
          ['availability', 'Beschikbaarheid'],
          ['plans', 'Mijn plannen'],
          ['settings', 'Instellingen'],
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

      {tab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="glass-panel rounded-[24px] p-4 sm:p-5 space-y-4">
          <div className="space-y-2">
            <label htmlFor="mb-photo-file" className="text-xs font-medium text-[#98A9BE]">
              Profielfoto kiezen
            </label>
            <label
              htmlFor="mb-photo-file"
              className="liquid-btn-ghost inline-flex h-10 px-4 rounded-xl text-xs font-medium items-center cursor-pointer"
            >
              Foto uit apparaat kiezen
              <input
                id="mb-photo-file"
                type="file"
                accept="image/*"
                onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
                className="sr-only"
              />
            </label>
          </div>

          <div className="space-y-1">
            <label htmlFor="mb-name" className="text-xs font-medium text-[#98A9BE]">
              Schermnaam
            </label>
            <input
              id="mb-name"
              type="text"
              required
              maxLength={60}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="glass-input w-full h-11 rounded-xl px-3.5 text-sm"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="mb-bio" className="text-xs font-medium text-[#98A9BE]">
              Korte bio
            </label>
            <textarea
              id="mb-bio"
              rows={3}
              maxLength={280}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Kort iets over jezelf..."
              className="glass-input w-full rounded-xl p-3 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="mb-bday" className="text-xs font-medium text-[#98A9BE]">
                Verjaardag — dag
              </label>
              <input
                id="mb-bday"
                type="number"
                min={1}
                max={31}
                value={birthdayDay}
                onChange={(e) => setBirthdayDay(e.target.value)}
                placeholder="1 - 31"
                className="glass-input w-full h-11 rounded-xl px-3.5 text-sm tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="mb-bmonth" className="text-xs font-medium text-[#98A9BE]">
                Maand
              </label>
              <select
                id="mb-bmonth"
                value={birthdayMonth}
                onChange={(e) => setBirthdayMonth(e.target.value)}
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

          <button
            type="submit"
            disabled={saving}
            className="liquid-btn-primary w-full h-11 px-5 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-2"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? 'Opslaan...' : 'Profiel opslaan'}</span>
          </button>
        </form>
      )}

      {tab === 'availability' && (
        <div className="space-y-4">
          <section className="glass-panel rounded-[24px] p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center gap-2">
              <CalendarCheck className="h-4 w-4 text-[#7FB3D5]" />
              <h3 className="text-base font-semibold text-[#F2F6FA]">
                Standaardweek
              </h3>
            </div>
            <p className="text-xs text-[#98A9BE] leading-relaxed">
              Stel je vaste dagen in. Losse uitzonderingen kun je hieronder of in de Groepskalender aanpassen.
            </p>
            <div className="space-y-2">
              {DUTCH_WEEKDAYS.map((wd) => {
                const val: AvailabilityStatus = recurring[wd.key] || 'unset';
                return (
                  <div
                    key={wd.key}
                    className="glass-subtile rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <span className="text-xs font-medium text-[#F2F6FA]">{wd.full}</span>
                    <select
                      value={val}
                      onChange={(e) =>
                        setRecurring((prev) => ({
                          ...prev,
                          [wd.key]: e.target.value as AvailabilityStatus,
                        }))
                      }
                      className="glass-input h-8 rounded-lg px-2.5 text-xs"
                    >
                      <option value="unset">{AVAILABILITY_LABELS.unset}</option>
                      <option value="available">{AVAILABILITY_LABELS.available}</option>
                      <option value="unavailable">{AVAILABILITY_LABELS.unavailable}</option>
                    </select>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveRecurring}
              className="liquid-btn-primary w-full h-10 px-5 rounded-xl text-sm font-medium"
            >
              Weekpatroon opslaan
            </button>
          </section>

          <section className="glass-panel rounded-[24px] p-4 sm:p-5 space-y-3.5">
            <h3 className="text-base font-semibold text-[#F2F6FA]">
              Uitzonderingen per datum
            </h3>
            <form onSubmit={handleAddOverride} className="space-y-2.5">
              <input
                type="date"
                required
                value={overrideDate}
                onChange={(e) => setOverrideDate(e.target.value)}
                className="glass-input w-full h-10 rounded-xl px-3 text-sm"
              />
              <select
                value={overrideStatus}
                onChange={(e) => setOverrideStatus(e.target.value as AvailabilityStatus)}
                className="glass-input w-full h-10 rounded-xl px-3 text-sm"
              >
                <option value="available">Beschikbaar</option>
                <option value="unavailable">Niet beschikbaar</option>
                <option value="unset">Nog niet ingevuld</option>
              </select>
              <input
                type="text"
                maxLength={160}
                value={overrideNote}
                onChange={(e) => setOverrideNote(e.target.value)}
                placeholder="Optionele toelichting (bijv. vakantie)"
                className="glass-input w-full h-10 rounded-xl px-3.5 text-sm"
              />
              <button
                type="submit"
                className="liquid-btn-ghost w-full h-10 px-4 rounded-xl text-xs font-medium"
              >
                Uitzondering opslaan
              </button>
            </form>

            <div className="space-y-2 pt-1">
              {myOverrides.length === 0 ? (
                <p className="text-xs text-[#98A9BE]">Geen datum-uitzonderingen ingesteld.</p>
              ) : (
                myOverrides.map((ov) => (
                  <div
                    key={ov.id}
                    className="glass-subtile rounded-xl p-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[#F2F6FA] tabular-nums">
                        {ov.dateKey} · {AVAILABILITY_LABELS[ov.status]}
                      </p>
                      {ov.note && <p className="text-[#98A9BE] truncate">{ov.note}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteOverride(ov.id)}
                      aria-label="Uitzondering verwijderen"
                      className="text-[#728499] hover:text-rose-300 shrink-0 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {tab === 'plans' && (
        <div className="space-y-4">
          <section className="glass-panel rounded-[24px] p-4 sm:p-5 space-y-3">
            <h3 className="text-base font-semibold text-[#F2F6FA]">
              Mijn afspraken ({myMeetups.length})
            </h3>
            {myMeetups.length === 0 ? (
              <p className="text-xs text-[#98A9BE]">Nog geen afspraken waar je bij betrokken bent.</p>
            ) : (
              <div className="space-y-2">
                {myMeetups.map((m) => (
                  <div key={m.id} className="glass-subtile rounded-xl p-3 text-sm">
                    <p className="font-medium text-[#F2F6FA]">{m.title}</p>
                    <p className="text-[11.5px] text-[#98A9BE] tabular-nums">
                      {formatDutchDateTime(m.scheduledAt)} ·{' '}
                      {m.status === 'confirmed'
                        ? 'Doorgegaan'
                        : m.status === 'cancelled'
                          ? 'Niet doorgegaan'
                          : 'Actueel'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="glass-panel rounded-[24px] p-4 sm:p-5 space-y-3">
            <h3 className="text-base font-semibold text-[#F2F6FA]">
              Mijn activiteiten ({myActivities.length})
            </h3>
            {myActivities.length === 0 ? (
              <p className="text-xs text-[#98A9BE]">
                Nog geen activiteiten waar je op gestemd of gereageerd hebt.
              </p>
            ) : (
              <div className="space-y-2">
                {myActivities.map((a) => (
                  <div key={a.id} className="glass-subtile rounded-xl p-3 text-sm">
                    <p className="font-medium text-[#F2F6FA]">{a.title}</p>
                    <p className="text-[11.5px] text-[#98A9BE]">
                      Status:{' '}
                      {a.status === 'approved'
                        ? 'Vastgesteld'
                        : a.status === 'rejected'
                          ? 'Afgewezen'
                          : 'Stemming'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'settings' && (
        <div className="space-y-4">
          <section className="glass-panel rounded-[24px] p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#7FB3D5]" />
              <h3 className="text-base font-semibold text-[#F2F6FA]">
                Interne meldingen
              </h3>
            </div>
            <p className="text-xs text-[#98A9BE] leading-relaxed">
              Kies welke meldingen je binnen Mibombo Connect wilt ontvangen. Externe WhatsApp-meldingen zijn nog niet gekoppeld.
            </p>
            <div className="space-y-2">
              {([
                ['meetups', 'Nieuwe afspraken'],
                ['activities', 'Activiteiten & vaststellingen'],
                ['chat', 'Groepschat & reacties'],
                ['photos', 'Nieuwe foto’s'],
                ['pot', 'Betaalverzoeken'],
                ['announcements', 'Belangrijke mededelingen'],
              ] as Array<[keyof NotificationPrefs, string]>).map(([key, label]) => (
                <label
                  key={key}
                  className="glass-subtile rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs font-medium text-[#F2F6FA] cursor-pointer"
                >
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(prefs[key])}
                    onChange={(e) => setPrefs((p) => ({ ...p, [key]: e.target.checked }))}
                    className="h-4 w-4 accent-[#7FB3D5]"
                  />
                </label>
              ))}
            </div>
            <button
              type="button"
              onClick={handleSavePrefs}
              className="liquid-btn-primary w-full h-10 px-4 rounded-xl text-sm font-medium"
            >
              Voorkeuren opslaan
            </button>
          </section>

          <PWAInstallCard variant="card" />

          <section className="glass-panel rounded-[24px] p-4 sm:p-5 space-y-2">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-[#7FB3D5]" />
              <h3 className="text-base font-semibold text-[#F2F6FA]">
                Beveiliging & account
              </h3>
            </div>
            <p className="text-xs text-[#98A9BE] leading-relaxed">
              Ingelogd als <strong className="text-[#F2F6FA]">{user.email}</strong>. Je e-mailadres is afgeschermd voor andere groepsleden.
            </p>
            <p className="text-xs text-[#98A9BE] leading-relaxed">
              Rol: <strong className="text-[#DCEAF5]">{isAdmin ? 'Beheerder' : 'Groepslid'}</strong>. Rechten worden server-side gecontroleerd.
            </p>
          </section>
        </div>
      )}
    </div>
  );
}
