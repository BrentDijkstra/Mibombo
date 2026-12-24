import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MessageCircle, Send, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { deleteChatMessage, sendChatMessage } from '../lib/db';
import { formatChatTimestamp } from '../lib/helpers';
import { Avatar } from '../components/UI';

export function ChatPage() {
  const { user, currentMember, isAdmin, members, chatMessages, toast } = useApp();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const prevCountRef = useRef(0);

  const memberPhotoByUid = useMemo(() => {
    const map: Record<string, string> = {};
    members.forEach((m) => {
      if (m.claimedUid && m.photoUrl) {
        map[m.claimedUid] = m.photoUrl;
      }
    });
    return map;
  }, [members]);

  useEffect(() => {
    if (chatMessages.length > 0 && chatMessages.length !== prevCountRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: prevCountRef.current === 0 ? 'auto' : 'smooth' });
      prevCountRef.current = chatMessages.length;
    }
  }, [chatMessages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !text.trim() || sending) return;
    setSending(true);
    const outgoing = text;
    setText('');
    try {
      await sendChatMessage({
        text: outgoing,
        authorUid: user.uid,
        authorName: currentMember?.displayName || currentMember?.name || user.displayName || 'Lid',
        authorPhotoUrl: currentMember?.photoUrl || '',
      });
    } catch {
      setText(outgoing);
      toast('Kon bericht niet versturen.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteChatMessage(id);
    } catch {
      toast('Kon bericht niet verwijderen.', 'error');
    }
  };

  return (
    <div className="flex flex-col h-[calc(100dvh-10.5rem-env(safe-area-inset-top))] min-h-[380px]">
      <div className="flex items-center justify-between gap-3 mb-3 px-0.5 shrink-0">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-[#F2F6FA] leading-tight">
            Groepschat
          </h1>
          <p className="text-[12.5px] text-[#98A9BE]">
            Eén centraal gesprek voor de hele groep.
          </p>
        </div>
        <span className="text-[11.5px] text-[#98A9BE] bg-white/[0.04] border border-white/[0.08] px-2.5 py-1 rounded-full shrink-0">
          {members.length} leden
        </span>
      </div>

      {/* Messages Glass Container */}
      <div className="glass-panel flex-1 flex flex-col overflow-hidden p-3 sm:p-4">
        <div className="flex-1 overflow-y-auto space-y-2.5 pr-0.5">
          {chatMessages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6 py-12">
              <div className="w-11 h-11 rounded-2xl bg-[#7FB3D5]/12 border border-[#7FB3D5]/22 flex items-center justify-center text-[#7FB3D5] mb-3">
                <MessageCircle className="w-5 h-5" />
              </div>
              <p className="text-sm font-medium text-[#F2F6FA]">Nog geen berichten</p>
              <p className="text-xs text-[#98A9BE] mt-1 max-w-[240px]">
                Stuur het eerste bericht om de Groepschat te starten.
              </p>
            </div>
          ) : (
            chatMessages.map((msg, idx) => {
              const isMine = msg.authorUid === user?.uid;
              const prev = chatMessages[idx - 1];
              const sameAuthorAsPrev = prev && prev.authorUid === msg.authorUid;
              const canDelete = isAdmin || isMine;
              const photo = memberPhotoByUid[msg.authorUid] || msg.authorPhotoUrl;

              return (
                <div
                  key={msg.id}
                  className={`flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'} ${
                    sameAuthorAsPrev ? 'mt-1' : 'mt-3'
                  }`}
                >
                  {!isMine && (
                    <div className="w-7 shrink-0">
                      {!sameAuthorAsPrev && (
                        <Avatar name={msg.authorName} photoUrl={photo} size="xs" />
                      )}
                    </div>
                  )}

                  <div className={`max-w-[82%] sm:max-w-[74%] flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                    {!isMine && !sameAuthorAsPrev && (
                      <span className="text-[11px] font-medium text-[#98A9BE] mb-1 ml-1">
                        {msg.authorName}
                      </span>
                    )}
                    <div
                      className={`group relative rounded-2xl px-3.5 py-2 text-[13.5px] leading-relaxed break-words border ${
                        isMine
                          ? 'bg-[#7FB3D5]/22 border-[#7FB3D5]/32 text-[#F2F6FA] rounded-br-md'
                          : 'bg-white/[0.05] border-white/[0.09] text-[#E6EEF5] rounded-bl-md'
                      }`}
                    >
                      <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{msg.text}</p>
                      <div
                        className={`flex items-center gap-1.5 mt-1 ${
                          isMine ? 'justify-end' : 'justify-start'
                        }`}
                      >
                        <span className="text-[10px] text-[#98A9BE]">
                          {formatChatTimestamp(msg.createdAt)}
                        </span>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDelete(msg.id)}
                            aria-label="Bericht verwijderen"
                            className="text-[#98A9BE]/70 hover:text-rose-300 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Sticky composer inside card */}
        <form onSubmit={handleSend} className="pt-3 mt-2 border-t border-white/[0.07] flex items-center gap-2 shrink-0">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={1000}
            placeholder="Stuur een bericht naar de groep..."
            className="glass-input flex-1 min-w-0 rounded-xl px-3.5 py-2.5 text-base sm:text-[13.5px]"
          />
          <button
            type="submit"
            disabled={!text.trim() || sending}
            aria-label="Verstuur bericht"
            className="h-10 px-4 rounded-xl liquid-btn-primary text-[13px] font-medium flex items-center gap-1.5 disabled:opacity-40 cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Stuur</span>
          </button>
        </form>
      </div>
    </div>
  );
}
