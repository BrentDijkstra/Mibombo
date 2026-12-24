import React, { useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { EyeOff, Gift, Send, Trash2, ChevronDown, ChevronUp } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { addBirthdayMessage, deleteBirthdayMessage } from '../lib/db';
import { formatChatTimestamp } from '../lib/helpers';
import { useApp } from '../context/AppContext';
import { Avatar } from './UI';
import type { BirthdayMessage, Member } from '../types';

interface BirthdayMessagesSectionProps {
  member: Member;
  defaultOpen?: boolean;
}

export function BirthdayMessagesSection({
  member,
  defaultOpen = false,
}: BirthdayMessagesSectionProps) {
  const { user, currentMember, isAdmin, members, toast } = useApp();
  const [open, setOpen] = useState(defaultOpen);
  const [messages, setMessages] = useState<BirthdayMessage[]>([]);
  const [text, setText] = useState('');
  const isOwnBirthday = currentMember?.memberKey === member.memberKey;
  const [visibleToBirthdayPerson, setVisibleToBirthdayPerson] = useState(true);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!user || !currentMember) return;

    // Server-side rules strictly hide messages with visibleToBirthdayPerson == false from the birthday person.
    // Querying with the matching filter guarantees Firestore never returns or exposes hidden messages.
    const constraints = isOwnBirthday
      ? [
          where('targetMemberKey', '==', member.memberKey),
          where('visibleToBirthdayPerson', '==', true),
          limit(60),
        ]
      : [where('targetMemberKey', '==', member.memberKey), limit(60)];

    const q = query(collection(db, 'birthdayMessages'), ...constraints);
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as BirthdayMessage)
          .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
        setMessages(list);
      },
      (err) =>
        handleFirestoreError(err, OperationType.LIST, `birthdayMessages/${member.memberKey}`),
    );
    return unsub;
  }, [user, currentMember, member.memberKey, isOwnBirthday]);

  const memberPhotoByUid = useMemo(() => {
    const map: Record<string, string> = {};
    members.forEach((m) => {
      if (m.claimedUid && m.photoUrl) {
        map[m.claimedUid] = m.photoUrl;
      }
    });
    return map;
  }, [members]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !text.trim() || sending) return;
    setSending(true);
    try {
      await addBirthdayMessage({
        targetMemberKey: member.memberKey,
        targetName: member.displayName || member.name,
        text,
        visibleToBirthdayPerson: isOwnBirthday ? true : visibleToBirthdayPerson,
        authorUid: user.uid,
        authorName: currentMember?.displayName || currentMember?.name || user.displayName || 'Lid',
        authorPhotoUrl: currentMember?.photoUrl || '',
      });
      setText('');
      setVisibleToBirthdayPerson(true);
      setOpen(true);
      toast(
        isOwnBirthday || visibleToBirthdayPerson
          ? 'Verjaardagsbericht geplaatst.'
          : 'Bericht geplaatst (verborgen voor de jarige).',
        'success',
      );
    } catch {
      toast('Kon bericht niet plaatsen.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (msg: BirthdayMessage) => {
    try {
      await deleteBirthdayMessage(msg.id);
    } catch {
      toast('Kon bericht niet verwijderen.', 'error');
    }
  };

  return (
    <div className="pt-2.5 border-t border-white/[0.06]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-2 text-left text-xs font-medium text-[#98A9BE] hover:text-[#F2F6FA] transition-colors cursor-pointer py-1"
      >
        <span className="inline-flex items-center gap-1.5">
          <Gift className="w-3.5 h-3.5 text-[#7FB3D5]" />
          <span>Verjaardagsberichten</span>
          {messages.length > 0 && (
            <span className="text-[11px] font-semibold text-[#7FB3D5] bg-[#7FB3D5]/12 px-1.5 py-0.5 rounded-full">
              {messages.length}
            </span>
          )}
        </span>
        {open ? (
          <ChevronUp className="w-3.5 h-3.5 text-[#728499]" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 text-[#728499]" />
        )}
      </button>

      {open && (
        <div className="mt-2.5 space-y-2.5">
          {messages.length === 0 ? (
            <p className="text-[11.5px] text-[#728499] py-1">
              Nog geen berichten voor {member.displayName || member.name}.
            </p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
              {messages.map((m) => {
                const canDelete = isAdmin || m.authorUid === user?.uid;
                const photo = memberPhotoByUid[m.authorUid] || m.authorPhotoUrl;
                return (
                  <div
                    key={m.id}
                    className={`flex items-start gap-2 rounded-xl px-2.5 py-2 border ${
                      m.visibleToBirthdayPerson
                        ? 'bg-white/[0.03] border-white/[0.06]'
                        : 'bg-[#7FB3D5]/[0.06] border-[#7FB3D5]/20'
                    }`}
                  >
                    <Avatar name={m.authorName} photoUrl={photo} size="xs" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                          <span className="text-[12px] font-medium text-[#F2F6FA] truncate">
                            {m.authorName}
                          </span>
                          {!m.visibleToBirthdayPerson && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#B8D4E6] bg-[#7FB3D5]/15 px-1.5 py-0.5 rounded-md">
                              <EyeOff className="w-2.5 h-2.5" />
                              Verborgen voor jarige
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[10px] text-[#728499]">
                            {formatChatTimestamp(m.createdAt)}
                          </span>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDelete(m)}
                              aria-label="Bericht verwijderen"
                              className="text-[#728499] hover:text-rose-300 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-[12.5px] text-[#CFDCE9] leading-relaxed break-words mt-0.5">
                        {m.text}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-2 pt-0.5">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={600}
                placeholder={`Schrijf iets voor ${member.displayName || member.name}...`}
                className="glass-input flex-1 px-3 py-2 text-[12.5px]"
              />
              <button
                type="submit"
                disabled={!text.trim() || sending}
                aria-label="Verstuur verjaardagsbericht"
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-[#7FB3D5]/20 border border-[#7FB3D5]/30 text-[#DCEAF5] hover:bg-[#7FB3D5]/30 disabled:opacity-40 transition-colors cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>

            {!isOwnBirthday && (
              <label className="inline-flex items-center gap-2 text-[11.5px] text-[#98A9BE] cursor-pointer select-none pl-0.5">
                <input
                  type="checkbox"
                  checked={visibleToBirthdayPerson}
                  onChange={(e) => setVisibleToBirthdayPerson(e.target.checked)}
                  className="w-3.5 h-3.5 rounded border-white/25 bg-white/5 accent-[#7FB3D5] cursor-pointer"
                />
                <span>Jarige Job kan dit bericht zien</span>
              </label>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
