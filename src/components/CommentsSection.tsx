import React, { useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { MessageSquare, Send, Trash2, ChevronDown, ChevronUp } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { addItemComment, deleteItemComment } from '../lib/db';
import { formatChatTimestamp } from '../lib/helpers';
import { useApp } from '../context/AppContext';
import { Avatar } from './UI';
import type { CommentEntityType, ItemComment, PageId } from '../types';

interface CommentsSectionProps {
  entityType: CommentEntityType;
  entityId: string;
  label?: string;
  placeholder?: string;
  defaultOpen?: boolean;
  compact?: boolean;
  notifyTitle?: string;
  notifyPage?: PageId;
}

export function CommentsSection({
  entityType,
  entityId,
  label = 'Reacties',
  placeholder = 'Schrijf een reactie...',
  defaultOpen = false,
  compact = false,
  notifyTitle,
  notifyPage,
}: CommentsSectionProps) {
  const { user, currentMember, isAdmin, members, toast } = useApp();
  const [open, setOpen] = useState(defaultOpen);
  const [comments, setComments] = useState<ItemComment[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!user || !entityId) return;
    const q = query(
      collection(db, 'comments'),
      where('entityType', '==', entityType),
      where('entityId', '==', entityId),
      limit(80),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as ItemComment)
          .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
        setComments(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `comments/${entityType}/${entityId}`),
    );
    return unsub;
  }, [user, entityType, entityId]);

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
      await addItemComment({
        entityType,
        entityId,
        text,
        authorUid: user.uid,
        authorName: currentMember?.displayName || currentMember?.name || user.displayName || 'Lid',
        authorPhotoUrl: currentMember?.photoUrl || '',
        notifyTitle,
        notifyPage,
      });
      setText('');
      setOpen(true);
    } catch {
      toast('Kon reactie niet plaatsen.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (comment: ItemComment) => {
    try {
      await deleteItemComment(comment.id);
    } catch {
      toast('Kon reactie niet verwijderen.', 'error');
    }
  };

  return (
    <div className={compact ? 'pt-2.5 border-t border-white/[0.06]' : 'pt-3 border-t border-white/[0.06]'}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-2 text-left text-xs font-medium text-[#98A9BE] hover:text-[#F2F6FA] transition-colors cursor-pointer py-1"
      >
        <span className="inline-flex items-center gap-1.5">
          <MessageSquare className="w-3.5 h-3.5 text-[#7FB3D5]" />
          <span>{label}</span>
          {comments.length > 0 && (
            <span className="text-[11px] font-semibold text-[#7FB3D5] bg-[#7FB3D5]/12 px-1.5 py-0.5 rounded-full">
              {comments.length}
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
          {comments.length === 0 ? (
            <p className="text-[11.5px] text-[#728499] py-1">
              Nog geen reacties. Begin het gesprek.
            </p>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto pr-0.5">
              {comments.map((c) => {
                const canDelete = isAdmin || c.authorUid === user?.uid;
                const photo = memberPhotoByUid[c.authorUid] || c.authorPhotoUrl;
                return (
                  <div
                    key={c.id}
                    className="flex items-start gap-2 rounded-xl bg-white/[0.03] border border-white/[0.06] px-2.5 py-2"
                  >
                    <Avatar name={c.authorName} photoUrl={photo} size="xs" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[12px] font-medium text-[#F2F6FA] truncate">
                          {c.authorName}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[10px] text-[#728499]">
                            {formatChatTimestamp(c.createdAt)}
                          </span>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDelete(c)}
                              aria-label="Reactie verwijderen"
                              className="text-[#728499] hover:text-rose-300 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-[12.5px] text-[#CFDCE9] leading-relaxed break-words mt-0.5">
                        {c.text}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex items-center gap-2 pt-0.5">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={600}
              placeholder={placeholder}
              className="glass-input flex-1 px-3 py-2 text-[12.5px]"
            />
            <button
              type="submit"
              disabled={!text.trim() || sending}
              aria-label="Verstuur reactie"
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-[#7FB3D5]/20 border border-[#7FB3D5]/30 text-[#DCEAF5] hover:bg-[#7FB3D5]/30 disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
