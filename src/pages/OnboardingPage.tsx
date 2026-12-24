import React, { useEffect, useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { ArrowRight, Bell, Cake, CalendarCheck, Camera, Check, LogOut } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { updateOwnNotificationPrefs } from '../lib/db';
import {
  DEFAULT_NOTIFICATION_PREFS,
  DUTCH_MONTHS,
  DUTCH_WEEKDAYS,
} from '../lib/constants';
import { compressImageFile } from '../lib/helpers';
import { BrandLogo, MemberAvatar } from '../components/BrandLogo';
import { AmbientBackdrop } from '../components/UI';
import type { AvailabilityStatus, NotificationPrefs } from '../types';

export function OnboardingPage() {
  const { user, currentMember, userPrivate, siteConfig, logout, toast } = useApp();

  const [displayName, setDisplayName] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [bio, setBio] = useState('');
  const [birthdayDay, setBirthdayDay] = useState('');
  const [birthdayMonth, setBirthdayMonth] = useState('');
  const [recurring, setRecurring] = useState<Record<string, AvailabilityStatus>>({});
  const [prefs, setPrefs] = useState<NotificationPrefs>(DEFAULT_NOTIFICATION_PREFS);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!currentMember) return;
    setDisplayName(currentMember.displayName || currentMember.name || '');
    setPhotoUrl(currentMember.photoUrl || user?.photoURL || '');
    setBio(currentMember.bio || '');
    setBirthdayDay(currentMember.birthdayDay ? String(currentMember.birthdayDay) : '');
    setBirthdayMonth(currentMember.birthdayMonth ? String(currentMember.birthdayMonth) : '');
    setRecurring(currentMember.recurringAvailability || {});
  }, [currentMember, user?.photoURL]);

  useEffect(() => {
    if (userPrivate?.notificationPrefs) {
      setPrefs({ ...DEFAULT_NOTIFICATION_PREFS, ...userPrivate.notificationPrefs });
    }
  }, [userPrivate]);

  if (!user || !currentMember) return null;

  const handlePhotoUpload = async (file?: File | null) => {
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 320, 0.78);
      setPhotoUrl(dataUrl);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Kon afbeelding niet laden.', 'error');
    }
  };

  const cycleDay = (key: string) => {
    const cur: AvailabilityStatus = recurring[key] || 'unset';
    const next: AvailabilityStatus =
      cur === 'unset' ? 'available' : cur === 'available' ? 'unavailable' : 'unset';
    setRecurring((prev) => ({ ...prev, [key]: next }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const dayNum = birthdayDay ? Number(birthdayDay) : null;
    const monthNum = birthdayMonth ? Number(birthdayMonth) : null;
    const validPhoto = photoUrl.startsWith('data:image/') ? photoUrl : currentMember.photoUrl || '';

    try {
      await updateDoc(doc(db, 'members', currentMember.memberKey), {
        displayName: (displayName.trim() || currentMember.name).slice(0, 60),
        photoUrl: validPhoto,
        bio: bio.trim().slice(0, 280),
        birthdayDay: dayNum && dayNum >= 1 && dayNum <= 31 ? dayNum : null,
        birthdayMonth: monthNum && monthNum >= 1 && monthNum <= 12 ? monthNum : null,
        recurringAvailability: recurring,
        onboardingCompleted: true,
        updatedAt: new Date().toISOString(),
      });
      await updateOwnNotificationPrefs(user.uid, prefs);
      toast(`Welkom bij Mibombo Connect, ${displayName.trim() || currentMember.name}!`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `members/${currentMember.memberKey}`);
    } finally {
      setSaving(false);
    }
  };

  const handleSkip = async () => {
    setSaving(true);
    try {
      await updateDoc(doc(db, 'members', currentMember.memberKey), {
        onboardingCompleted: true,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `members/${currentMember.memberKey}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen relative py-8 px-4 sm:px-6 flex items-center justify-center">
      <AmbientBackdrop />
      <div className="relative z-10 w-full max-w-2xl space-y-5">
        <div className="flex items-center justify-between gap-4">
          <BrandLogo appName={siteConfig.appName} logoUrl={siteConfig.logoUrl} size="md" />
          <button
            type="button"
            onClick={logout}
            className="liquid-btn-ghost h-9 px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Uitloggen</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="glass-panel rounded-[28px] p-5 sm:p-7 space-y-6">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#7FB3D5]">
              Welkom, {currentMember.name}
            </p>
            <h1 className="text-2xl font-semibold text-[#F2F6FA] text-balance">
              Maak je profiel compleet
            </h1>
            <p className="text-sm text-[#98A9BE] leading-relaxed">
              Stel kort je naam, foto, verjaardag en vaste dagen in. Later kun je dit altijd wijzigen in Mybombo.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-2xl glass-subtile">
            <div className="relative shrink-0 self-start">
              <MemberAvatar
                name={displayName || currentMember.name}
                photoUrl={photoUrl}
                size="xl"
              />
              <label
                htmlFor="onb-photo"
                className="absolute -bottom-1 -right-1 h-8 w-8 rounded-full liquid-btn-primary flex items-center justify-center cursor-pointer"
                title="Foto kiezen"
              >
                <Camera className="h-4 w-4" />
                <input
                  id="onb-photo"
                  type="file"
                  accept="image/*"
                  onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
                  className="sr-only"
                />
              </label>
            </div>
            <div className="flex-1 space-y-1">
              <label htmlFor="onb-name" className="text-xs font-medium text-[#98A9BE]">
                Schermnaam binnen de groep
              </label>
              <input
                id="onb-name"
                type="text"
                required
                maxLength={60}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="glass-input w-full h-11 rounded-xl px-3.5 text-sm"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="onb-bio" className="text-xs font-medium text-[#98A9BE]">
              Korte bio (optioneel)
            </label>
            <textarea
              id="onb-bio"
              rows={2}
              maxLength={280}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Bijv. Altijd in voor een potje voetbal of een avondje hangen."
              className="glass-input w-full rounded-xl p-3 text-sm"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-medium text-[#F2F6FA]">
              <Cake className="h-4 w-4 text-[#7FB3D5]" />
              <span>Verjaardag (zonder jaartal)</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                min={1}
                max={31}
                value={birthdayDay}
                onChange={(e) => setBirthdayDay(e.target.value)}
                placeholder="Dag (1-31)"
                className="glass-input h-11 rounded-xl px-3.5 text-sm tabular-nums"
              />
              <select
                value={birthdayMonth}
                onChange={(e) => setBirthdayMonth(e.target.value)}
                className="glass-input h-11 rounded-xl px-3.5 text-sm"
              >
                <option value="">Maand kiezen</option>
                {DUTCH_MONTHS.map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-medium text-[#F2F6FA]">
              <CalendarCheck className="h-4 w-4 text-[#7FB3D5]" />
              <span>Wanneer kun je meestal?</span>
            </div>
            <p className="text-xs text-[#98A9BE]">
              Tik per dag om te wisselen: vrij, bezet of niet ingevuld.
            </p>
            <div className="grid grid-cols-7 gap-1.5">
              {DUTCH_WEEKDAYS.map((wd) => {
                const status: AvailabilityStatus = recurring[wd.key] || 'unset';
                return (
                  <button
                    key={wd.key}
                    type="button"
                    onClick={() => cycleDay(wd.key)}
                    className={`h-13 rounded-xl flex flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors border cursor-pointer ${
                      status === 'available'
                        ? 'bg-[#6FB5AE]/20 border-[#6FB5AE]/42 text-[#DCEFE9]'
                        : status === 'unavailable'
                          ? 'bg-rose-500/18 border-rose-400/35 text-rose-100'
                          : 'bg-white/[0.04] border-white/[0.08] text-[#98A9BE]'
                    }`}
                  >
                    <span>{wd.short}</span>
                    <span className="text-[9.5px] font-normal">
                      {status === 'available' ? 'Vrij' : status === 'unavailable' ? 'Bezet' : '—'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-medium text-[#F2F6FA]">
              <Bell className="h-4 w-4 text-[#7FB3D5]" />
              <span>Meldingen</span>
            </div>
            <div className="grid sm:grid-cols-2 gap-2">
              {([
                ['meetups', 'Nieuwe afspraken'],
                ['activities', 'Activiteiten & uitjes'],
                ['chat', 'Groepschat & reacties'],
                ['photos', 'Nieuwe foto’s'],
                ['pot', 'De Mibombo Pot'],
                ['announcements', 'Mededelingen'],
              ] as Array<[keyof NotificationPrefs, string]>).map(([key, label]) => {
                const enabled = Boolean(prefs[key]);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPrefs((p) => ({ ...p, [key]: !enabled }))}
                    className={`h-10 px-3.5 rounded-xl flex items-center justify-between text-xs font-medium border transition-colors cursor-pointer ${
                      enabled
                        ? 'bg-[#7FB3D5]/14 border-[#7FB3D5]/32 text-[#F2F6FA]'
                        : 'bg-white/[0.03] border-white/[0.08] text-[#98A9BE]'
                    }`}
                  >
                    <span>{label}</span>
                    <span
                      className={`h-4.5 w-4.5 rounded-full flex items-center justify-center ${
                        enabled ? 'bg-[#7FB3D5] text-[#09101C]' : 'bg-white/[0.08] text-transparent'
                      }`}
                    >
                      <Check className="h-3 w-3" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-white/[0.06]">
            <button
              type="button"
              disabled={saving}
              onClick={handleSkip}
              className="text-xs font-medium text-[#98A9BE] hover:text-[#F2F6FA] py-2 cursor-pointer"
            >
              Overslaan en later invullen
            </button>
            <button
              type="submit"
              disabled={saving}
              className="liquid-btn-primary h-11 px-6 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <span>{saving ? 'Opslaan...' : 'Opslaan & doorgaan'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
