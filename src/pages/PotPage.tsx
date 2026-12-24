import React, { useState } from 'react';
import { doc, setDoc, updateDoc } from 'firebase/firestore';
import { Wallet, Plus, ExternalLink, CheckCircle2, Trash2, Info } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { db, handleFirestoreError, makeSafeId, OperationType } from '../lib/firebase';
import { createNotification, moveToTrashAndDelete } from '../lib/db';
import { PAYMENT_STATUS_LABELS } from '../lib/constants';
import { formatCurrency, isSafeHttpUrl } from '../lib/helpers';
import { CommentsSection } from '../components/CommentsSection';
import { ConfirmModal, EmptyState, ModalShell, PageHeader } from '../components/UI';
import type { MemberKey, PaymentStatus, PotRequest, PotShare } from '../types';

export function PotPage() {
  const {
    user,
    currentMember,
    members,
    activities,
    potRequests,
    isAdmin,
    siteConfig,
    toast,
  } = useApp();

  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PotRequest | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [paymentLink, setPaymentLink] = useState('');
  const [activityId, setActivityId] = useState('');
  const [splitEqual, setSplitEqual] = useState(true);
  const [selectedKeys, setSelectedKeys] = useState<MemberKey[]>([]);
  const [customAmounts, setCustomAmounts] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const displayName = currentMember?.displayName || currentMember?.name || user?.displayName || 'Lid';

  const openCreate = () => {
    setTitle('');
    setDescription('');
    setTotalAmount('');
    setDueDate('');
    setPaymentLink('');
    setActivityId('');
    setSplitEqual(true);
    setSelectedKeys(members.map((m) => m.memberKey));
    setCustomAmounts({});
    setModalOpen(true);
  };

  const toggleParticipant = (key: MemberKey) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim() || selectedKeys.length === 0) return;
    const total = Number(totalAmount) || 0;
    if (total <= 0) {
      toast('Vul een totaalbedrag groter dan € 0,00 in.', 'error');
      return;
    }

    const cleanLink = paymentLink.trim();
    if (cleanLink && !isSafeHttpUrl(cleanLink)) {
      toast('Gebruik een geldige https:// betaallink of laat het veld leeg.', 'error');
      return;
    }

    setSaving(true);
    const id = makeSafeId('pot');
    const now = new Date().toISOString();
    const shares: Record<string, PotShare> = {};

    selectedKeys.forEach((key) => {
      const m = members.find((x) => x.memberKey === key);
      if (!m) return;
      const amt = splitEqual
        ? Math.round((total / selectedKeys.length) * 100) / 100
        : Math.max(0, Number(customAmounts[key]) || 0);
      shares[key] = {
        name: m.displayName || m.name,
        uid: m.claimedUid || '',
        amount: amt,
        status: 'open',
        updatedAt: now,
      };
    });

    try {
      await setDoc(doc(db, 'potRequests', id), {
        title: title.trim().slice(0, 120),
        description: description.trim().slice(0, 400),
        totalAmount: total,
        dueDate: dueDate || '',
        paymentLink: cleanLink,
        activityId: activityId || '',
        shares,
        creatorUid: user.uid,
        creatorName: displayName,
        createdAt: now,
        updatedAt: now,
      });
      await createNotification({
        type: 'pot',
        title: 'Nieuw betaalverzoek in De Mibombo Pot',
        message: `${displayName} maakte "${title.trim()}" aan (${formatCurrency(total)}).`,
        targetPage: 'pot',
        targetId: id,
        actorUid: user.uid,
        actorName: displayName,
      });
      toast('Betaalverzoek aangemaakt.', 'success');
      setModalOpen(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `potRequests/${id}`);
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateShareStatus = async (
    req: PotRequest,
    memberKey: string,
    nextStatus: PaymentStatus,
  ) => {
    const share = req.shares?.[memberKey];
    if (!share) return;
    const now = new Date().toISOString();
    try {
      await updateDoc(doc(db, 'potRequests', req.id), {
        shares: {
          ...req.shares,
          [memberKey]: { ...share, status: nextStatus, updatedAt: now },
        },
        updatedAt: now,
      });
      toast(`Status bijgewerkt naar ${PAYMENT_STATUS_LABELS[nextStatus]}.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `potRequests/${req.id}`);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !user) return;
    await moveToTrashAndDelete({
      entityType: 'potRequests',
      collectionName: 'potRequests',
      originalId: deleteTarget.id,
      label: deleteTarget.title,
      data: deleteTarget as unknown as Record<string, unknown>,
      deletedByUid: user.uid,
      deletedByName: displayName,
      isAdmin,
    });
    setDeleteTarget(null);
    toast('Betaalverzoek verwijderd.', 'success');
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={siteConfig.pageTitles?.pot || 'De Mibombo Pot'}
        description={
          siteConfig.pageDescriptions?.pot ||
          'Gezamenlijke kosten en betaalverzoeken helder bijgehouden.'
        }
        action={
          <button
            type="button"
            onClick={openCreate}
            className="liquid-btn-primary h-10 px-4 rounded-xl text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Nieuw verzoek</span>
          </button>
        }
      />

      <div className="glass-subtile rounded-2xl px-3.5 py-3 flex items-start gap-2.5 text-xs text-[#98A9BE] leading-relaxed">
        <Info className="h-4 w-4 text-[#7FB3D5] shrink-0 mt-0.5" />
        <p>
          Geen automatische bankkoppeling. Leden melden hun betaling handmatig; de organisator of beheerder bevestigt daarna als betaald.
        </p>
      </div>

      {potRequests.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="Nog geen betaalverzoeken"
          description="Maak een betaalverzoek aan, verdeel gelijk of per persoon en voeg eventueel een Tikkie-link toe."
          actionLabel="Eerste verzoek aanmaken"
          onAction={openCreate}
        />
      ) : (
        <div className="space-y-3.5">
          {potRequests.map((req) => {
            const shareEntries = Object.entries(req.shares || {});
            const paidTotal = shareEntries
              .filter(([, s]) => s.status === 'paid')
              .reduce((sum, [, s]) => sum + (Number(s.amount) || 0), 0);
            const canConfirm = isAdmin || req.creatorUid === user?.uid;
            const linkedActivity = activities.find((a) => a.id === req.activityId);

            return (
              <article key={req.id} className="glass-panel rounded-[24px] p-4 sm:p-5 space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <h3 className="text-base sm:text-lg font-semibold text-[#F2F6FA] leading-snug">
                      {req.title}
                    </h3>
                    <p className="text-xs text-[#98A9BE]">
                      Door {req.creatorName}
                      {req.dueDate ? ` · t/m ${req.dueDate}` : ''}
                      {linkedActivity ? ` · ${linkedActivity.title}` : ''}
                    </p>
                    {req.description && (
                      <p className="text-[13px] text-[#CFDCE9] pt-1 leading-relaxed">
                        {req.description}
                      </p>
                    )}
                  </div>
                  <div className="flex items-start gap-2.5 shrink-0">
                    <div className="text-right">
                      <p className="text-lg font-semibold text-[#F2F6FA] tabular-nums leading-tight">
                        {formatCurrency(req.totalAmount)}
                      </p>
                      <p className="text-[11.5px] text-[#6FB5AE] tabular-nums">
                        {formatCurrency(paidTotal)} betaald
                      </p>
                    </div>
                    {canConfirm && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(req)}
                        aria-label="Betaalverzoek verwijderen"
                        className="text-[#728499] hover:text-rose-300 transition-colors cursor-pointer pt-0.5"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {req.paymentLink && isSafeHttpUrl(req.paymentLink) && (
                  <a
                    href={req.paymentLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7FB3D5] hover:text-[#DCEAF5] transition-colors"
                  >
                    <span>Externe betaallink openen</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}

                <div className="border-t border-white/[0.06] divide-y divide-white/[0.05]">
                  {shareEntries.map(([mKey, share]) => {
                    const isMe = currentMember?.memberKey === mKey;
                    return (
                      <div
                        key={mKey}
                        className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-sm font-medium text-[#F2F6FA] truncate">
                            {share.name}
                          </span>
                          <span className="text-xs tabular-nums text-[#98A9BE]">
                            {formatCurrency(share.amount)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-[11.5px] font-medium ${
                              share.status === 'paid'
                                ? 'text-[#6FB5AE]'
                                : share.status === 'reported'
                                  ? 'text-[#7FB3D5]'
                                  : 'text-[#728499]'
                            }`}
                          >
                            {PAYMENT_STATUS_LABELS[share.status]}
                          </span>
                          {isMe && share.status === 'open' && (
                            <button
                              type="button"
                              onClick={() => handleUpdateShareStatus(req, mKey, 'reported')}
                              className="h-8 px-2.5 rounded-lg bg-[#7FB3D5]/16 text-[#DCEAF5] border border-[#7FB3D5]/30 text-[11.5px] font-medium cursor-pointer hover:bg-[#7FB3D5]/24 transition-colors"
                            >
                              Betaling melden
                            </button>
                          )}
                          {canConfirm && share.status !== 'paid' && (
                            <button
                              type="button"
                              onClick={() => handleUpdateShareStatus(req, mKey, 'paid')}
                              className="h-8 px-2.5 rounded-lg bg-[#6FB5AE]/16 text-[#DCEFE9] border border-[#6FB5AE]/32 text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[#6FB5AE]/24 transition-colors"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Bevestig</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <CommentsSection
                  entityType="pot"
                  entityId={req.id}
                  label="Reacties & vragen"
                  placeholder="Vraag of opmerking over dit verzoek..."
                  notifyTitle={`Reactie bij ${req.title}`}
                  notifyPage="pot"
                />
              </article>
            );
          })}
        </div>
      )}

      <ModalShell
        open={modalOpen}
        title="Nieuw betaalverzoek"
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="space-y-1">
            <label htmlFor="pot-title" className="text-xs font-medium text-[#98A9BE]">
              Omschrijving
            </label>
            <input
              id="pot-title"
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Bijv. Boodschappen weekend weg"
              className="glass-input w-full h-11 rounded-xl px-3.5 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="pot-desc" className="text-xs font-medium text-[#98A9BE]">
              Toelichting (optioneel)
            </label>
            <input
              id="pot-desc"
              type="text"
              maxLength={400}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Korte uitleg..."
              className="glass-input w-full h-11 rounded-xl px-3.5 text-sm"
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="pot-total" className="text-xs font-medium text-[#98A9BE]">
                Totaalbedrag (€)
              </label>
              <input
                id="pot-total"
                type="number"
                required
                min="0.01"
                step="0.01"
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                className="glass-input w-full h-11 rounded-xl px-3.5 text-sm tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="pot-due" className="text-xs font-medium text-[#98A9BE]">
                Vervaldatum (optioneel)
              </label>
              <input
                id="pot-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="glass-input w-full h-11 rounded-xl px-3.5 text-sm"
              />
            </div>
          </div>
          <div className="space-y-1">
            <label htmlFor="pot-link" className="text-xs font-medium text-[#98A9BE]">
              Externe betaallink (bijv. Tikkie, optioneel)
            </label>
            <input
              id="pot-link"
              type="url"
              value={paymentLink}
              onChange={(e) => setPaymentLink(e.target.value)}
              placeholder="https://..."
              className="glass-input w-full h-11 rounded-xl px-3.5 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="pot-act" className="text-xs font-medium text-[#98A9BE]">
              Koppelen aan activiteit (optioneel)
            </label>
            <select
              id="pot-act"
              value={activityId}
              onChange={(e) => setActivityId(e.target.value)}
              className="glass-input w-full h-11 rounded-xl px-3.5 text-sm"
            >
              <option value="">Geen activiteit</option>
              {activities
                .filter((a) => a.status === 'approved')
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))}
            </select>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#98A9BE]">Deelnemers</span>
              <label className="inline-flex items-center gap-2 text-xs text-[#F2F6FA] cursor-pointer">
                <input
                  type="checkbox"
                  checked={splitEqual}
                  onChange={(e) => setSplitEqual(e.target.checked)}
                  className="accent-[#7FB3D5]"
                />
                <span>Gelijk verdelen</span>
              </label>
            </div>
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {members.map((m) => {
                const checked = selectedKeys.includes(m.memberKey);
                return (
                  <div key={m.memberKey} className="flex items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-2.5 text-sm text-[#F2F6FA] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleParticipant(m.memberKey)}
                        className="accent-[#7FB3D5]"
                      />
                      <span>{m.displayName || m.name}</span>
                    </label>
                    {checked && !splitEqual && (
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="€ 0.00"
                        value={customAmounts[m.memberKey] || ''}
                        onChange={(e) =>
                          setCustomAmounts((prev) => ({ ...prev, [m.memberKey]: e.target.value }))
                        }
                        className="glass-input w-24 h-8 rounded-lg px-2 text-xs tabular-nums"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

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
              {saving ? 'Opslaan...' : 'Verzoek plaatsen'}
            </button>
          </div>
        </form>
      </ModalShell>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Betaalverzoek verwijderen"
        description={`Weet je zeker dat je "${deleteTarget?.title}" wilt verwijderen?`}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
