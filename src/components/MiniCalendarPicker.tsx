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
import { ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import { toDateKey } from '../lib/helpers';

interface MiniCalendarPickerProps {
  /** Selected date in 'YYYY-MM-DD' */
  dateKey: string;
  /** Selected time in 'HH:mm' */
  timeValue: string;
  onChangeDate: (dateKey: string) => void;
  onChangeTime: (timeValue: string) => void;
  /** Optional map of dateKey -> event dot count */
  dotCounts?: Record<string, number>;
}

export function MiniCalendarPicker({
  dateKey,
  timeValue,
  onChangeDate,
  onChangeTime,
  dotCounts = {},
}: MiniCalendarPickerProps) {
  const initialMonth = useMemo(() => {
    if (dateKey && /^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
      const [y, m, d] = dateKey.split('-').map(Number);
      return new Date(y, m - 1, d);
    }
    return new Date();
  }, [dateKey]);

  const [cursorMonth, setCursorMonth] = useState<Date>(initialMonth);
  const today = new Date();

  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursorMonth), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(cursorMonth), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [cursorMonth]);

  return (
    <div className="glass-subtile rounded-[20px] p-3.5 space-y-3">
      {/* Month header */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setCursorMonth((d) => subMonths(d, 1))}
          aria-label="Vorige maand"
          className="h-8 w-8 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] flex items-center justify-center text-[#F2F6FA] transition-colors cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <p className="text-[13.5px] font-semibold text-[#F2F6FA] capitalize">
          {format(cursorMonth, 'MMMM yyyy', { locale: nl })}
        </p>
        <button
          type="button"
          onClick={() => setCursorMonth((d) => addMonths(d, 1))}
          aria-label="Volgende maand"
          className="h-8 w-8 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] flex items-center justify-center text-[#F2F6FA] transition-colors cursor-pointer"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Weekday headers */}
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium tracking-wider text-[#899CB2] uppercase">
        {['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo'].map((wd) => (
          <div key={wd} className="py-0.5">
            {wd}
          </div>
        ))}
      </div>

      {/* Compact day grid */}
      <div className="grid grid-cols-7 gap-1">
        {days.map((day) => {
          const dk = toDateKey(day);
          const isSelected = dk === dateKey;
          const isToday = isSameDay(day, today);
          const inMonth = isSameMonth(day, cursorMonth);
          const dots = dotCounts[dk] || 0;

          return (
            <button
              key={dk}
              type="button"
              onClick={() => onChangeDate(dk)}
              className={`h-8 w-full rounded-full flex flex-col items-center justify-center relative text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                isSelected
                  ? 'liquid-day-selected font-semibold'
                  : isToday
                    ? 'bg-white/[0.08] text-[#9DC5E0] border border-[#7FB3D5]/35'
                    : inMonth
                      ? 'text-[#E6EEF5] hover:bg-white/[0.08]'
                      : 'text-[#728499]/50 hover:bg-white/[0.04]'
              }`}
            >
              <span>{format(day, 'd')}</span>
              {dots > 0 && !isSelected && (
                <span className="h-1 w-1 rounded-full bg-[#7FB3D5] absolute bottom-0.5" />
              )}
            </button>
          );
        })}
      </div>

      {/* Compact time row */}
      <div className="pt-2.5 border-t border-white/[0.07] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-[#98A9BE]">
          <Clock className="h-3.5 w-3.5 text-[#7FB3D5]" />
          <span className="tabular-nums font-medium text-[#F2F6FA]">{dateKey}</span>
        </div>
        <input
          type="time"
          required
          value={timeValue}
          onChange={(e) => onChangeTime(e.target.value)}
          aria-label="Tijdstip kiezen"
          className="glass-input h-9 rounded-xl px-3 text-xs font-medium tabular-nums"
        />
      </div>
    </div>
  );
}
