import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, X, CheckCircle2, Info } from 'lucide-react';
import { getInitials, safeImageSrc } from '../lib/helpers';

export function AmbientBackdrop() {
  return (
    <div className="liquid-ambient" aria-hidden="true">
      <div className="liquid-orb liquid-orb-teal" />
      <div className="liquid-orb liquid-orb-blue" />
      <div className="liquid-orb liquid-orb-cyan" />
    </div>
  );
}

export function Avatar({
  name,
  photoUrl,
  size = 'sm',
}: {
  name?: string;
  photoUrl?: string;
  size?: 'xs' | 'sm' | 'md';
}) {
  const safeSrc = safeImageSrc(photoUrl);
  const dim =
    size === 'xs' ? 'w-7 h-7 text-[10px]' : size === 'md' ? 'w-10 h-10 text-xs' : 'w-8 h-8 text-[11px]';

  if (safeSrc) {
    return (
      <img
        src={safeSrc}
        alt={name || 'Lid'}
        className={`${dim} rounded-full object-cover border border-white/15 shrink-0 bg-[#0D1626]`}
      />
    );
  }
  return (
    <div
      className={`${dim} rounded-full bg-[#7FB3D5]/18 border border-[#7FB3D5]/28 text-[#DCEAF5] font-semibold flex items-center justify-center shrink-0`}
    >
      {getInitials(name)}
    </div>
  );
}

export function ErrorBoundaryFallback({ error, onReset }: { error: Error; onReset: () => void }) {
  return (
    <div className="min-h-screen text-[#F2F6FA] flex items-center justify-center p-6 relative">
      <AmbientBackdrop />
      <div className="glass-panel rounded-[24px] max-w-lg w-full p-6 space-y-4 relative z-10">
        <div className="flex items-center gap-3 text-[#7FB3D5]">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <h1 className="text-lg font-semibold">Er ging iets mis</h1>
        </div>
        <p className="text-sm text-[#98A9BE] leading-relaxed">
          Mibombo Connect kwam een onverwachte fout tegen bij het laden of opslaan.
        </p>
        <p className="text-xs font-mono text-[#98A9BE] bg-[#070E18]/70 border border-white/10 rounded-xl p-3 break-words">
          {error.message.slice(0, 260)}
        </p>
        <div className="flex flex-wrap gap-2.5 pt-1">
          <button
            type="button"
            onClick={onReset}
            className="liquid-btn-primary px-4 py-2 rounded-xl text-sm font-medium cursor-pointer"
          >
            Opnieuw proberen
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="liquid-btn-ghost px-4 py-2 rounded-xl text-sm font-medium cursor-pointer"
          >
            Pagina herladen
          </button>
        </div>
      </div>
    </div>
  );
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('App ErrorBoundary:', error);
  }

  render() {
    if (this.state.error) {
      return (
        <ErrorBoundaryFallback
          error={this.state.error}
          onReset={() => this.setState({ error: null })}
        />
      );
    }
    return this.props.children;
  }
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = 'Verwijderen',
  cancelLabel = 'Annuleren',
  danger = true,
  onConfirm,
  onCancel,
  children,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
  children?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onCancel]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-[#03070F]/65 backdrop-blur-sm p-0 sm:p-4 animate-backdrop-in"
      role="dialog"
      aria-modal="true"
      onClick={onCancel}
    >
      <div
        className="glass-panel rounded-t-[26px] sm:rounded-[24px] w-full sm:max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6 space-y-4 animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto -mt-1 mb-1" />
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-[17px] font-semibold text-[#F2F6FA]">{title}</h2>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Sluiten"
            className="h-8 w-8 flex items-center justify-center rounded-full text-[#98A9BE] hover:text-[#F2F6FA] hover:bg-white/[0.06] transition-colors shrink-0 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="text-[13.5px] text-[#98A9BE] leading-relaxed">{description}</p>
        {children}
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="liquid-btn-ghost h-10 px-4 rounded-xl text-[13px] font-medium whitespace-nowrap cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`h-10 px-4 rounded-xl text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
              danger
                ? 'bg-rose-500/80 text-white hover:bg-rose-500'
                : 'liquid-btn-primary'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function ModalShell({
  open,
  title,
  subtitle,
  onClose,
  maxWidth = 'max-w-xl',
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-[#03070F]/68 backdrop-blur-sm p-0 sm:p-4 pt-[max(1rem,env(safe-area-inset-top))] animate-backdrop-in"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className={`glass-panel rounded-t-[26px] sm:rounded-[24px] w-full ${maxWidth} max-h-[90dvh] sm:max-h-[86dvh] flex flex-col animate-sheet-up overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1 rounded-full bg-white/22 mx-auto mt-2.5 shrink-0" />
        <div className="flex items-start justify-between gap-4 px-5 pt-3.5 pb-3 border-b border-white/[0.08] shrink-0">
          <div className="min-w-0">
            <h2 className="text-[17px] font-semibold text-[#F2F6FA] truncate">{title}</h2>
            {subtitle && (
              <p className="text-[12px] text-[#98A9BE] mt-0.5 leading-relaxed">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Sluiten"
            className="h-8 w-8 flex items-center justify-center rounded-full text-[#98A9BE] hover:text-[#F2F6FA] hover:bg-white/[0.06] transition-colors shrink-0 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5 overflow-y-auto overscroll-contain flex-1">
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
      <div className="min-w-0">
        <h1 className="text-[22px] sm:text-[24px] font-semibold tracking-tight text-[#F2F6FA] leading-tight">
          {title}
        </h1>
        {description && (
          <p className="text-[13px] text-[#98A9BE] mt-1 leading-relaxed max-w-xl">
            {description}
          </p>
        )}
      </div>
      {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="glass-panel rounded-[22px] p-7 text-center flex flex-col items-center gap-2.5">
      <div className="h-10 w-10 rounded-2xl bg-[#7FB3D5]/12 border border-[#7FB3D5]/22 flex items-center justify-center text-[#7FB3D5]">
        <Icon className="h-5 w-5" />
      </div>
      <div className="max-w-sm space-y-1">
        <h3 className="text-[15px] font-medium text-[#F2F6FA]">{title}</h3>
        <p className="text-[12.5px] text-[#98A9BE] leading-relaxed">{description}</p>
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="liquid-btn-primary mt-1.5 h-10 px-4 rounded-xl text-[13px] font-medium cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2 w-[calc(100%-32px)] max-w-md pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto glass-pill-bar rounded-2xl px-3.5 py-2.5 flex items-start gap-2.5 animate-fade-in-up"
        >
          {t.type === 'success' && (
            <CheckCircle2 className="h-4 w-4 text-[#6FB5AE] shrink-0 mt-0.5" />
          )}
          {t.type === 'error' && (
            <AlertTriangle className="h-4 w-4 text-rose-300 shrink-0 mt-0.5" />
          )}
          {t.type === 'info' && (
            <Info className="h-4 w-4 text-[#7FB3D5] shrink-0 mt-0.5" />
          )}
          <p className="text-[13px] text-[#F2F6FA] flex-1 leading-snug">{t.text}</p>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            aria-label="Sluit melding"
            className="text-[#98A9BE] hover:text-[#F2F6FA] shrink-0 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
