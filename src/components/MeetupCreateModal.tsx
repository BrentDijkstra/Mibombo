import React, { useEffect, useState } from 'react';
import { addDays, addMonths, addWeeks } from 'date-fns';
import { doc, updateDoc, writeBatch } from 'firebase/firestore';
import { Repeat } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { db, handleFirestoreError, makeSafeId, OperationType } from '../lib/firebase';
import { createNotification } from '../lib/db';
import { formatDutchDateTime, toDateKey } from '../lib/helpers';
import { ModalShell } from './UI';
import { MiniCalendarPicker } from './MiniCalendarPicker';
import { LocationMapPicker, type SelectedLocation } from './LocationMapPicker';
import type { Meetup, RecurrenceRule } from '../types';

interface MeetupCreateModalProps {
  open: boolean;
  onClose: () => void;
  editing?: Meetup | null;
  initialDateKey?: string;
  /** Optional dots on the mini calendar picker */
  dotCounts?: Record<string, number>;
}

const RECURRENCE_LABELS: Record<RecurrenceRule, string> = {
  none: 'Eenmalig',
  daily: 'Elke dag',
  weekly: 'Elke week',
  biweekly: 'Om de 2 weken',
  monthly: 'Elke maand',
};

function computeOccurrences(startDate: Date, rule: RecurrenceRule, count: number): Date[] {
  const safeCount = rule === 'none' ? 1 : Math.min(Math.max(count, 2), 12);
  const dates: Date[] = [];
  for (let i = 0; i < safeCount; i++) {
    if (i === 0) {
      dates.push(startDate);
    } else if (rule === 'daily') {
      dates.push(addDays(startDate, i));
    } else if (rule === 'weekly') {
      dates.push(addWeeks(startDate, i));
    } else if (rule === 'biweekly') {
      dates.push(addWeeks(startDate, i * 2));
    } else if (rule === 'monthly') {
      dates.push(addMonths(startDate, i));
    }
  }
  return dates;
}

export function MeetupCreateModal({
  open,
  onClose,
  editing = null,
  initialDateKey,
  dotCounts = {},
}: MeetupCreateModalProps) {
  const { user, currentMember, toast } = useApp();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dateKey, setDateKey] = useState(toDateKey(new Date()));
  const [timeValue, setTimeValue] = useState('20:00');
  const [organizerAttending, setOrganizerAttending] = useState(true);
  const [recurrenceRule, setRecurrenceRule] = useState<RecurrenceRule>('none');
  const [recurrenceCount, setRecurrenceCount] = useState(4);
  const [location, setLocation] = useState<SelectedLocation>({
    name: '',
    address: '',
    lat: null,
    lng: null,
    placeId: '',
  });
  const [saving, setSaving] = useState(false);
  const [showCalendar, setShowCalendar] = useState(false);
  const [showRecurrence, setShowRecurrence] = useState(false);

  const displayName =
    currentMember?.displayName || currentMember?.name || user?.displayName || 'Lid';

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setTitle(editing.title);
      setDescription(editing.description || '');
      const d = new Date(editing.scheduledAt);
      setDateKey(toDateKey(d));
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      setTimeValue(`${hh}:${mm}`);
      setOrganizerAttending(editing.organizerAttending);
      setRecurrenceRule(editing.recurrenceRule || 'none');
      setRecurrenceCount(editing.recurrenceCount || 4);
      setLocation({
        name: editing.locationName || '',
        address: editing.locationAddress || '',
        lat: typeof editing.locationLat === 'number' ? editing.locationLat : null,
        lng: typeof editing.locationLng === 'number' ? editing.locationLng : null,
        placeId: editing.locationPlaceId || '',
      });
      setShowCalendar(false);
      setShowRecurrence(false);
    } else {
      setTitle('');
      setDescription('');
      const base = new Date(Date.now() + 2 * 60 * 60 * 1000);
      base.setMinutes(0, 0, 0);
      setDateKey(initialDateKey || toDateKey(base));
      setTimeValue(`${String(base.getHours()).padStart(2, '0')}:00`);
      setOrganizerAttending(true);
      setRecurrenceRule('none');
      setRecurrenceCount(4);
      setLocation({ name: '', address: '', lat: null, lng: null, placeId: '' });
      setShowCalendar(false);
      setShowRecurrence(false);
    }
  }, [open, editing, initialDateKey]);

  const todayKey = toDateKey(new Date());
  const tomorrowKey = toDateKey(addDays(new Date(), 1));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim() || !dateKey || !timeValue) return;
    setSaving(true);

    const [y, m, d] = dateKey.split('-').map(Number);
    const [hh, mm] = timeValue.split(':').map(Number);
    const baseDate = new Date(y, m - 1, d, hh || 0, mm || 0, 0, 0);
    const now = new Date().toISOString();

    try {
      if (editing) {
        await updateDoc(doc(db, 'meetups', editing.id), {
          title: title.trim().slice(0, 120),
          description: description.trim().slice(0, 600),
          scheduledAt: baseDate.toISOString(),
          organizerAttending,
          locationName: location.name.trim().slice(0, 160),
          locationAddress: location.address.trim().slice(0, 240),
          locationLat: location.lat,
          locationLng: location.lng,
          locationPlaceId: location.placeId.slice(0, 256),
          updatedAt: now,
        });
        toast('Afspraak bijgewerkt.', 'success');
      } else {
        const occurrences = computeOccurrences(baseDate, recurrenceRule, recurrenceCount);
        const seriesId = occurrences.length > 1 ? makeSafeId('series') : '';
        const batch = writeBatch(db);
        const firstId = makeSafeId('meetup');

        occurrences.forEach((dt, idx) => {
          const id = idx === 0 ? firstId : makeSafeId('meetup');
          const initialResponses: Meetup['responses'] = organizerAttending
            ? {
                [user.uid]: {
                  name: displayName,
                  status: 'going',
                  updatedAt: now,
                },
              }
            : {};

          batch.set(doc(db, 'meetups', id), {
            title: title.trim().slice(0, 120),
            description: description.trim().slice(0, 600),
            scheduledAt: dt.toISOString(),
            organizerAttending,
            creatorUid: user.uid,
            creatorName: displayName,
            responses: initialResponses,
            status: 'active',
            actualAttendees: [],
            pollId: '',
            locationName: location.name.trim().slice(0, 160),
            locationAddress: location.address.trim().slice(0, 240),
            locationLat: location.lat,
            locationLng: location.lng,
            locationPlaceId: location.placeId.slice(0, 256),
            recurrenceSeriesId: seriesId,
            recurrenceRule,
            recurrenceCount: occurrences.length,
            createdAt: now,
            updatedAt: now,
          });
        });

        await batch.commit();

        const extraLabel =
          occurrences.length > 1
            ? ` (${RECURRENCE_LABELS[recurrenceRule].toLowerCase()}, ${occurrences.length}×)`
            : '';

        await createNotification({
          type: 'meetup',
          title: occurrences.length > 1 ? 'Nieuwe herhalende afspraak' : 'Nieuwe afspraak',
          message: `${displayName} plant "${title.trim()}" vanaf ${formatDutchDateTime(
            baseDate.toISOString(),
          )}${extraLabel}${location.name ? ` · ${location.name}` : ''}.`,
          targetPage: 'meetups',
          targetId: firstId,
          actorUid: user.uid,
          actorName: displayName,
        });
        toast(
          occurrences.length > 1
            ? `${occurrences.length} afspraken toegevoegd.`
            : 'Afspraak geplaatst.',
          'success',
        );
      }
      onClose();
    } catch (err) {
      handleFirestoreError(err, editing ? OperationType.UPDATE : OperationType.CREATE, 'meetups');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      open={open}
      title={editing ? 'Afspraak bewerken' : 'Afspraak maken'}
      subtitle="Snel en simpel iets plannen met de groep."
      onClose={onClose}
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="m-title" className="text-xs font-medium text-[#98A9BE]">
            Wat gaan we doen?
          </label>
          <input
            id="m-title"
            type="text"
            required
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Bijv. Voetballen, gamen of chillen"
            className="glass-input w-full h-11 rounded-xl px-3.5 text-[13.5px]"
          />
        </div>

        {/* Fast date & time row + optional expandable mini calendar */}
        <div className="space-y-2">
          <span className="text-xs font-medium text-[#98A9BE] block">Wanneer?</span>
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setDateKey(todayKey);
                setShowCalendar(false);
              }}
              className={`h-8 px-3 rounded-full text-xs font-medium transition-colors cursor-pointer border ${
                dateKey === todayKey && !showCalendar
                  ? 'bg-[#7FB3D5]/22 border-[#7FB3D5]/40 text-[#F2F6FA]'
                  : 'bg-white/[0.04] border-white/[0.09] text-[#98A9BE] hover:text-[#F2F6FA]'
              }`}
            >
              Vandaag
            </button>
            <button
              type="button"
              onClick={() => {
                setDateKey(tomorrowKey);
                setShowCalendar(false);
              }}
              className={`h-8 px-3 rounded-full text-xs font-medium transition-colors cursor-pointer border ${
                dateKey === tomorrowKey && !showCalendar
                  ? 'bg-[#7FB3D5]/22 border-[#7FB3D5]/40 text-[#F2F6FA]'
                  : 'bg-white/[0.04] border-white/[0.09] text-[#98A9BE] hover:text-[#F2F6FA]'
              }`}
            >
              Morgen
            </button>
            <button
              type="button"
              onClick={() => setShowCalendar((v) => !v)}
              className={`h-8 px-3 rounded-full text-xs font-medium transition-colors cursor-pointer border ${
                showCalendar || (dateKey !== todayKey && dateKey !== tomorrowKey)
                  ? 'bg-[#7FB3D5]/22 border-[#7FB3D5]/40 text-[#F2F6FA]'
                  : 'bg-white/[0.04] border-white/[0.09] text-[#98A9BE] hover:text-[#F2F6FA]'
              }`}
            >
              {showCalendar ? 'Verberg kalender' : 'Kies datum'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="date"
              required
              value={dateKey}
              onChange={(e) => setDateKey(e.target.value)}
              aria-label="Datum kiezen"
              className="glass-input h-10 rounded-xl px-3 text-[13px] tabular-nums"
            />
            <input
              type="time"
              required
              value={timeValue}
              onChange={(e) => setTimeValue(e.target.value)}
              aria-label="Tijdstip kiezen"
              className="glass-input h-10 rounded-xl px-3 text-[13px] tabular-nums"
            />
          </div>

          {showCalendar && (
            <div className="pt-1">
              <MiniCalendarPicker
                dateKey={dateKey}
                timeValue={timeValue}
                onChangeDate={setDateKey}
                onChangeTime={setTimeValue}
                dotCounts={dotCounts}
              />
            </div>
          )}
        </div>

        {/* Real Google Maps location picker */}
        <LocationMapPicker value={location} onChange={setLocation} />

        <div className="space-y-1.5">
          <label htmlFor="m-desc" className="text-xs font-medium text-[#98A9BE]">
            Extra informatie (optioneel)
          </label>
          <textarea
            id="m-desc"
            rows={2}
            maxLength={600}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Bijv. schoenen meenemen of verzamelpunt..."
            className="glass-input w-full rounded-xl p-3 text-[13.5px]"
          />
        </div>

        {/* Optional collapsible recurrence */}
        {!editing && (
          <div>
            <button
              type="button"
              onClick={() => setShowRecurrence((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#98A9BE] hover:text-[#F2F6FA] transition-colors cursor-pointer"
            >
              <Repeat className="h-3.5 w-3.5 text-[#7FB3D5]" />
              <span>
                {recurrenceRule === 'none'
                  ? 'Afspraak herhalen (optioneel)'
                  : `Herhaling: ${RECURRENCE_LABELS[recurrenceRule]} (${recurrenceCount}×)`}
              </span>
            </button>
            {showRecurrence && (
              <div className="mt-2 glass-subtile rounded-xl p-3 grid sm:grid-cols-2 gap-2.5">
                <select
                  value={recurrenceRule}
                  onChange={(e) => setRecurrenceRule(e.target.value as RecurrenceRule)}
                  className="glass-input h-10 rounded-lg px-3 text-[13px]"
                >
                  {(Object.keys(RECURRENCE_LABELS) as RecurrenceRule[]).map((key) => (
                    <option key={key} value={key}>
                      {RECURRENCE_LABELS[key]}
                    </option>
                  ))}
                </select>
                {recurrenceRule !== 'none' && (
                  <div className="flex items-center gap-2">
                    <label htmlFor="m-rec-count" className="text-xs text-[#98A9BE] whitespace-nowrap">
                      Aantal:
                    </label>
                    <input
                      id="m-rec-count"
                      type="number"
                      min={2}
                      max={12}
                      value={recurrenceCount}
                      onChange={(e) => setRecurrenceCount(Number(e.target.value) || 2)}
                      className="glass-input h-10 w-20 rounded-lg px-3 text-[13px] tabular-nums text-center"
                    />
                    <span className="text-xs text-[#98A9BE]">keer</span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <label className="flex items-center gap-2.5 text-[13px] text-[#E6EEF5] cursor-pointer">
          <input
            type="checkbox"
            checked={organizerAttending}
            onChange={(e) => setOrganizerAttending(e.target.checked)}
            className="h-4 w-4 accent-[#7FB3D5]"
          />
          <span>Ik kan zelf ook meedoen</span>
        </label>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="liquid-btn-ghost h-10 px-4 rounded-xl text-[13px] font-medium cursor-pointer"
          >
            Annuleren
          </button>
          <button
            type="submit"
            disabled={saving}
            className="liquid-btn-primary h-10 px-5 rounded-xl text-[13px] font-medium disabled:opacity-60 cursor-pointer"
          >
            {saving
              ? 'Opslaan...'
              : editing
                ? 'Opslaan'
                : recurrenceRule !== 'none'
                  ? `Plan ${Math.min(Math.max(recurrenceCount, 2), 12)}×`
                  : 'Afspraak plaatsen'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
