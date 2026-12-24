import React, { useMemo, useState } from 'react';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import { nl } from 'date-fns/locale';
import { doc, deleteDoc, setDoc } from 'firebase/firestore';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Check,
  X,
  RotateCcw,
  MapPin,
  Repeat,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { getMemberAvailabilityForDate, toDateKey } from '../lib/helpers';
import { MeetupCreateModal } from '../components/MeetupCreateModal';
import { CommentsSection } from '../components/CommentsSection';
import { PageHeader } from '../components/UI';
import type { AvailabilityStatus, PageId } from '../types';

type EventKind = 'meetup' | 'activity' | 'birthday';

interface CalendarEntry {
  id: string;
  dateKey: string;
  kind: EventKind;
  title: string;
  subtitle?: string;
  location?: string;
  recurring?: boolean;
  targetPage: PageId;
  targetId?: string;
}

export function CalendarPage() {
  const {
    user,
    currentMember,
    meetups,
    activities,
    members,
    availabilityOverrides,
    siteConfig,
    setActivePage,
    toast,
  } = useApp();

  const [cursorDate, setCursorDate] = useState(new Date());
  const [selectedDay, setSelectedDay] = useState<string>(toDateKey(new Date()));
  const [quickMeetupOpen, setQuickMeetupOpen] = useState(false);
  const [savingAvail, setSavingAvail] = useState(false);

  const today = new Date();

  const daysToDisplay = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursorDate), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(cursorDate), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [cursorDate]);

  const eventsByDay = useMemo(() => {
    const map: Record<string, CalendarEntry[]> = {};
    const push = (entry: CalendarEntry) => {
      if (!map[entry.dateKey]) map[entry.dateKey] = [];
      map[entry.dateKey].push(entry);
    };

    meetups
      .filter((m) => m.status !== 'cancelled')
      .forEach((m) => {
        const dk = toDateKey(new Date(m.scheduledAt));
        push({
          id: `m_${m.id}`,
          dateKey: dk,
          kind: 'meetup',
          title: m.title,
          subtitle: format(new Date(m.scheduledAt), 'HH:mm') + ` · ${m.creatorName}`,
          location: m.locationName || m.locationAddress || '',
          recurring: Boolean(m.recurrenceRule && m.recurrenceRule !== 'none'),
          targetPage: 'meetups',
          targetId: m.id,
        });
      });

    activities
      .filter((a) => a.status === 'approved' && a.finalDate)
      .forEach((a) => {
        push({
          id: `a_${a.id}`,
          dateKey: a.finalDate!.slice(0, 10),
          kind: 'activity',
          title: a.title,
          subtitle: 'Vastgestelde activiteit',
          location: a.locationName || '',
          targetPage: 'activities',
          targetId: a.id,
        });
      });

    const year = cursorDate.getFullYear();
    members.forEach((m) => {
      if (m.birthdayDay && m.birthdayMonth) {
        const dk = `${year}-${String(m.birthdayMonth).padStart(2, '0')}-${String(
          m.birthdayDay,
        ).padStart(2, '0')}`;
        push({
          id: `b_${m.memberKey}_${year}`,
          dateKey: dk,
          kind: 'birthday',
          title: `Verjaardag ${m.displayName || m.name}`,
          subtitle: 'Verjaardag',
          targetPage: 'birthdays',
        });
      }
    });

    return map;
  }, [activities, cursorDate, meetups, members]);

  const dotCounts = useMemo(() => {
    const out: Record<string, number> = {};
    Object.entries(eventsByDay).forEach(([dk, list]) => {
      out[dk] = list.length;
    });
    return out;
  }, [eventsByDay]);

  const selectedDayEntries = eventsByDay[selectedDay] || [];

  const myOverride = useMemo(() => {
    if (!currentMember) return null;
    return (
      availabilityOverrides.find(
        (o) => o.memberKey === currentMember.memberKey && o.dateKey === selectedDay,
      ) || null
    );
  }, [availabilityOverrides, currentMember, selectedDay]);

  const myEffectiveStatus: AvailabilityStatus = currentMember
    ? getMemberAvailabilityForDate(currentMember, selectedDay, availabilityOverrides)
    : 'unset';

  const groupAvailability = members.map((m) => ({
    member: m,
    status: getMemberAvailabilityForDate(m, selectedDay, availabilityOverrides),
  }));

  const monthMeetupCount = useMemo(
    () =>
      meetups.filter(
        (m) =>
          m.status !== 'cancelled' &&
          isSameMonth(new Date(m.scheduledAt), cursorDate),
      ).length,
    [cursorDate, meetups],
  );
  const monthActivityCount = useMemo(
    () =>
      activities.filter(
        (a) =>
          a.status === 'approved' &&
          a.finalDate &&
          isSameMonth(new Date(a.finalDate), cursorDate),
      ).length,
    [activities, cursorDate],
  );
  const monthBirthdayCount = useMemo(
    () =>
      members.filter(
        (m) => m.birthdayMonth && m.birthdayMonth === cursorDate.getMonth() + 1,
      ).length,
    [cursorDate, members],
  );

  const handleSetMyAvailability = async (status: AvailabilityStatus | 'reset') => {
    if (!user || !currentMember) return;
    setSavingAvail(true);
    const id = `${currentMember.memberKey}_${selectedDay}`;
    try {
      if (status === 'reset') {
        await deleteDoc(doc(db, 'availabilityOverrides', id));
        toast('Uitzondering gewist (standaardweek geldt weer).', 'info');
      } else {
        await setDoc(doc(db, 'availabilityOverrides', id), {
          uid: user.uid,
          memberKey: currentMember.memberKey,
          memberName: currentMember.displayName || currentMember.name,
          dateKey: selectedDay,
          status,
          note: '',
          updatedAt: new Date().toISOString(),
        });
        toast(
          status === 'available'
            ? `Op ${selectedDay} sta je op Beschikbaar.`
            : `Op ${selectedDay} sta je op Niet beschikbaar.`,
          'success',
        );
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `availabilityOverrides/${id}`);
    } finally {
      setSavingAvail(false);
    }
  };

  const handleDayClick = (dk: string) => {
    if (dk === selectedDay) {
      setQuickMeetupOpen(true);
    } else {
      setSelectedDay(dk);
    }
  };

  const selectedDateObj = useMemo(() => {
    const [y, m, d] = selectedDay.split('-').map(Number);
    return new Date(y, m - 1, d);
  }, [selectedDay]);

  return (
    <div className="space-y-4">
      <PageHeader
        title={siteConfig.pageTitles?.calendar || 'Groepskalender'}
        description="Bekijk beschikbaarheid, plannen en reacties per dag."
      />

      {/* Calm Liquid Glass Calendar */}
      <section className="glass-panel rounded-[26px] p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-semibold text-[#F2F6FA] capitalize leading-tight">
              {format(cursorDate, 'MMMM', { locale: nl })}
            </h2>
            <p className="text-xs text-[#98A9BE] font-medium tabular-nums">
              {format(cursorDate, 'yyyy')}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setCursorDate(now);
                setSelectedDay(toDateKey(now));
              }}
              className="liquid-btn-ghost h-8 px-3 rounded-xl text-[11.5px] font-medium"
            >
              Vandaag
            </button>
            <button
              type="button"
              onClick={() => setCursorDate((d) => subMonths(d, 1))}
              aria-label="Vorige maand"
              className="h-8 w-8 rounded-xl bg-white/[0.05] border border-white/[0.08] flex items-center justify-center text-[#98A9BE] hover:text-[#F2F6FA] transition-colors cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setCursorDate((d) => addMonths(d, 1))}
              aria-label="Volgende maand"
              className="h-8 w-8 rounded-xl bg-white/[0.05] border border-white/[0.08] flex items-center justify-center text-[#98A9BE] hover:text-[#F2F6FA] transition-colors cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Weekday labels */}
        <div className="grid grid-cols-7 gap-1 text-center text-[10.5px] font-medium tracking-wider text-[#728499] uppercase">
          {['M', 'D', 'W', 'D', 'V', 'Z', 'Z'].map((wd, i) => (
            <div key={`${wd}_${i}`} className="py-1">
              {wd}
            </div>
          ))}
        </div>

        {/* Days grid */}
        <div className="grid grid-cols-7 gap-1">
          {daysToDisplay.map((day) => {
            const dk = toDateKey(day);
            const entries = eventsByDay[dk] || [];
            const isSelected = dk === selectedDay;
            const isToday = isSameDay(day, today);
            const inMonth = isSameMonth(day, cursorDate);
            const myStat = currentMember
              ? getMemberAvailabilityForDate(currentMember, dk, availabilityOverrides)
              : 'unset';

            return (
              <button
                key={dk}
                type="button"
                onClick={() => handleDayClick(dk)}
                className={`h-10 sm:h-11 w-full rounded-2xl flex flex-col items-center justify-center relative transition-colors tabular-nums cursor-pointer ${
                  isSelected
                    ? 'liquid-day-selected font-semibold text-sm'
                    : isToday
                      ? 'bg-[#7FB3D5]/14 text-[#DCEAF5] border border-[#7FB3D5]/35 font-semibold text-sm'
                      : inMonth
                        ? 'text-[#F2F6FA] hover:bg-white/[0.06] font-normal text-sm'
                        : 'text-[#728499]/40 font-normal text-sm'
                }`}
              >
                <span>{format(day, 'd')}</span>
                <div className="flex items-center gap-0.5 absolute bottom-1">
                  {entries.some((e) => e.kind === 'meetup') && (
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isSelected ? 'bg-[#09101C]' : 'bg-[#7FB3D5]'
                      }`}
                    />
                  )}
                  {entries.some((e) => e.kind === 'activity') && (
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isSelected ? 'bg-[#09101C]' : 'bg-[#6FB5AE]'
                      }`}
                    />
                  )}
                  {entries.some((e) => e.kind === 'birthday') && (
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isSelected ? 'bg-[#09101C]' : 'bg-[#D6B97E]'
                      }`}
                    />
                  )}
                  {!isSelected && entries.length === 0 && myStat === 'available' && (
                    <span className="h-1 w-1 rounded-full bg-[#6FB5AE]/70" />
                  )}
                  {!isSelected && entries.length === 0 && myStat === 'unavailable' && (
                    <span className="h-1 w-1 rounded-full bg-rose-300/60" />
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Compact monthly summary */}
        <div className="grid grid-cols-3 gap-2 pt-1 border-t border-white/[0.06]">
          <div className="pt-2.5 text-center">
            <p className="text-lg font-semibold text-[#F2F6FA] tabular-nums leading-none">
              {monthMeetupCount}
            </p>
            <p className="text-[11px] text-[#98A9BE] mt-1">Afspraken</p>
          </div>
          <div className="pt-2.5 text-center border-x border-white/[0.06]">
            <p className="text-lg font-semibold text-[#F2F6FA] tabular-nums leading-none">
              {monthActivityCount}
            </p>
            <p className="text-[11px] text-[#98A9BE] mt-1">Activiteiten</p>
          </div>
          <div className="pt-2.5 text-center">
            <p className="text-lg font-semibold text-[#F2F6FA] tabular-nums leading-none">
              {monthBirthdayCount}
            </p>
            <p className="text-[11px] text-[#98A9BE] mt-1">Jarigen</p>
          </div>
        </div>
      </section>

      {/* Selected Day Details */}
      <section className="glass-panel rounded-[26px] p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium text-[#728499] uppercase tracking-wider">
              Geselecteerde dag
            </p>
            <h3 className="text-lg font-semibold text-[#F2F6FA] capitalize">
              {format(selectedDateObj, 'EEEE d MMMM', { locale: nl })}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setQuickMeetupOpen(true)}
            className="liquid-btn-primary h-9 px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Afspraak</span>
          </button>
        </div>

        {/* 1-tap availability */}
        <div className="glass-subtile rounded-2xl p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#F2F6FA]">Mijn beschikbaarheid</p>
            {myOverride && (
              <button
                type="button"
                disabled={savingAvail}
                onClick={() => handleSetMyAvailability('reset')}
                className="text-[11px] text-[#98A9BE] hover:text-[#F2F6FA] inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={savingAvail}
              onClick={() => handleSetMyAvailability('available')}
              className={`h-10 px-3 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                myEffectiveStatus === 'available'
                  ? 'bg-[#6FB5AE]/20 border-[#6FB5AE]/45 text-[#DCEFE9]'
                  : 'bg-white/[0.04] border-white/[0.08] text-[#98A9BE] hover:text-[#F2F6FA]'
              }`}
            >
              <Check className="h-3.5 w-3.5" />
              <span>Beschikbaar</span>
            </button>
            <button
              type="button"
              disabled={savingAvail}
              onClick={() => handleSetMyAvailability('unavailable')}
              className={`h-10 px-3 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                myEffectiveStatus === 'unavailable'
                  ? 'bg-rose-500/18 border-rose-400/38 text-rose-100'
                  : 'bg-white/[0.04] border-white/[0.08] text-[#98A9BE] hover:text-[#F2F6FA]'
              }`}
            >
              <X className="h-3.5 w-3.5" />
              <span>Niet beschikbaar</span>
            </button>
          </div>
        </div>

        {/* Events */}
        <div className="space-y-2">
          {selectedDayEntries.length === 0 ? (
            <p className="text-xs text-[#98A9BE] py-1">
              Geen plannen op deze dag. Tik nogmaals op de datum of op <span className="text-[#F2F6FA]">+ Afspraak</span> om iets toe te voegen.
            </p>
          ) : (
            selectedDayEntries.map((ev) => (
              <button
                key={ev.id}
                type="button"
                onClick={() => setActivePage(ev.targetPage, ev.targetId || '')}
                className="w-full text-left glass-subtile rounded-2xl p-3 hover:bg-white/[0.06] transition-colors flex items-start justify-between gap-3 cursor-pointer"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-medium text-[#F2F6FA] flex items-center gap-1.5">
                    <span className="truncate">{ev.title}</span>
                    {ev.recurring && <Repeat className="h-3 w-3 text-[#7FB3D5] shrink-0" />}
                  </p>
                  <p className="text-[11.5px] text-[#98A9BE] tabular-nums">{ev.subtitle}</p>
                  {ev.location && (
                    <p className="text-[11.5px] text-[#7FB3D5] inline-flex items-center gap-1 truncate max-w-full">
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span className="truncate">{ev.location}</span>
                    </p>
                  )}
                </div>
                <span
                  className={`h-2 w-2 rounded-full shrink-0 mt-1.5 ${
                    ev.kind === 'activity'
                      ? 'bg-[#6FB5AE]'
                      : ev.kind === 'meetup'
                        ? 'bg-[#7FB3D5]'
                        : 'bg-[#D6B97E]'
                  }`}
                />
              </button>
            ))
          )}
        </div>

        {/* Group availability */}
        <div className="pt-3 border-t border-white/[0.06] space-y-2">
          <p className="text-xs font-medium text-[#98A9BE]">Groepsbeschikbaarheid</p>
          <div className="grid grid-cols-3 gap-1.5 text-[11.5px]">
            {groupAvailability.map(({ member, status }) => (
              <div
                key={member.memberKey}
                className={`px-2 py-1.5 rounded-xl border text-center truncate ${
                  status === 'available'
                    ? 'bg-[#6FB5AE]/14 border-[#6FB5AE]/30 text-[#DCEFE9]'
                    : status === 'unavailable'
                      ? 'bg-rose-500/12 border-rose-400/25 text-rose-100'
                      : 'bg-white/[0.03] border-white/[0.06] text-[#728499]'
                }`}
              >
                {member.displayName || member.name}
              </div>
            ))}
          </div>
        </div>

        {/* Comments for selected day */}
        <CommentsSection
          entityType="calendar"
          entityId={selectedDay}
          label="Reacties bij deze dag"
          placeholder={`Vraag of opmerking over ${format(selectedDateObj, 'd MMMM', { locale: nl })}...`}
          notifyTitle={`Reactie op ${format(selectedDateObj, 'd MMMM', { locale: nl })}`}
          notifyPage="calendar"
        />
      </section>

      <MeetupCreateModal
        open={quickMeetupOpen}
        onClose={() => setQuickMeetupOpen(false)}
        initialDateKey={selectedDay}
        dotCounts={dotCounts}
      />
    </div>
  );
}
