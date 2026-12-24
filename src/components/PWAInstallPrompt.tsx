import React, { useEffect, useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, WifiOff, CheckCircle2 } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { ModalShell } from './UI';

export function OfflineIndicator() {
  const [offline, setOffline] = useState(
    () => (typeof navigator !== 'undefined' ? !navigator.onLine : false),
  );

  useEffect(() => {
    const onOffline = () => setOffline(true);
    const onOnline = () => setOffline(false);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-amber-500/12 border-b border-amber-400/25 px-4 sm:px-6 py-2 text-[12px] text-amber-100 flex items-center justify-center gap-2"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Geen internetverbinding. Sommige wijzigingen worden pas verstuurd zodra je weer online bent.</span>
    </div>
  );
}

interface PWAInstallCardProps {
  variant?: 'menu' | 'card';
  onAfterAction?: () => void;
}

export function PWAInstallCard({ variant = 'card', onAfterAction }: PWAInstallCardProps) {
  const { isInstalled, isIOS, canPromptInstall, promptInstall } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  if (variant === 'menu') {
    if (isInstalled) return null;

    const handleClick = async () => {
      if (canPromptInstall) {
        await promptInstall();
        onAfterAction?.();
        return;
      }
      setGuideOpen(true);
    };

    return (
      <>
        <button
          type="button"
          onClick={handleClick}
          className="min-h-[54px] px-3 py-2 rounded-2xl flex items-center gap-2.5 text-left transition-all active:scale-[0.98] cursor-pointer border glass-subtile border-[#7FB3D5]/22 text-[#E6EEF5] hover:bg-[#7FB3D5]/10 col-span-2"
        >
          <span className="h-8 w-8 rounded-xl bg-[#7FB3D5]/15 flex items-center justify-center shrink-0 text-[#7FB3D5]">
            <Download className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-medium truncate leading-tight">Installeer als app</p>
            <p className="text-[10.5px] text-[#98A9BE] truncate mt-0.5 leading-tight">
              Open Mibombo zonder adresbalk vanaf je beginscherm
            </p>
          </div>
        </button>

        <InstallGuideModal open={guideOpen} isIOS={isIOS} onClose={() => setGuideOpen(false)} />
      </>
    );
  }

  return (
    <>
      <section className="glass-panel rounded-[24px] p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Smartphone className="h-4 w-4 text-[#7FB3D5]" />
          <h3 className="text-base font-semibold text-[#F2F6FA]">App op je telefoon</h3>
        </div>

        {isInstalled ? (
          <div className="glass-subtile rounded-xl p-3 flex items-center gap-2.5 text-xs text-[#DCEAF5]">
            <CheckCircle2 className="h-4 w-4 text-[#6FB5AE] shrink-0" />
            <span>Mibombo Connect is geïnstalleerd en opent zonder adresbalk.</span>
          </div>
        ) : (
          <>
            <p className="text-xs text-[#98A9BE] leading-relaxed">
              Zet Mibombo Connect als zelfstandige app op je beginscherm. Zo opent de site direct op volledig scherm zonder adresbalk.
            </p>
            <button
              type="button"
              onClick={async () => {
                if (canPromptInstall) {
                  await promptInstall();
                  return;
                }
                setGuideOpen(true);
              }}
              className="liquid-btn-primary w-full h-10 px-4 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>{canPromptInstall ? 'Installeer als app' : 'Bekijk hoe je installeert'}</span>
            </button>
            <p className="text-[11px] text-[#728499] leading-relaxed">
              Had je Mibombo eerder al op je beginscherm gezet? Verwijder die oude snelkoppeling eenmalig en voeg hem daarna opnieuw toe.
            </p>
          </>
        )}
      </section>

      <InstallGuideModal open={guideOpen} isIOS={isIOS} onClose={() => setGuideOpen(false)} />
    </>
  );
}

function InstallGuideModal({
  open,
  isIOS,
  onClose,
}: {
  open: boolean;
  isIOS: boolean;
  onClose: () => void;
}) {
  return (
    <ModalShell
      open={open}
      title="Mibombo als app installeren"
      subtitle="Zo opent de site op volledig scherm, zonder adresbalk."
      onClose={onClose}
    >
      <div className="space-y-3">
        {isIOS ? (
          <div className="space-y-2.5 text-xs text-[#CFDCE9]">
            <div className="glass-subtile rounded-2xl p-3.5 flex items-start gap-3">
              <span className="h-7 w-7 rounded-xl bg-[#7FB3D5]/16 text-[#7FB3D5] flex items-center justify-center shrink-0">
                <Share className="h-3.5 w-3.5" />
              </span>
              <div className="space-y-0.5">
                <p className="font-medium text-[#F2F6FA]">1. Open in Safari en tik op Deel</p>
                <p className="text-[#98A9BE] leading-relaxed">
                  Onderaan het scherm vind je het deel-icoon (vierkant met pijltje omhoog).
                </p>
              </div>
            </div>
            <div className="glass-subtile rounded-2xl p-3.5 flex items-start gap-3">
              <span className="h-7 w-7 rounded-xl bg-[#7FB3D5]/16 text-[#7FB3D5] flex items-center justify-center shrink-0">
                <PlusSquare className="h-3.5 w-3.5" />
              </span>
              <div className="space-y-0.5">
                <p className="font-medium text-[#F2F6FA]">2. Kies ‘Zet op beginscherm’</p>
                <p className="text-[#98A9BE] leading-relaxed">
                  Tik rechtsboven op ‘Voeg toe’. Open daarna Mibombo vanaf je beginscherm zonder adresbalk.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5 text-xs text-[#CFDCE9]">
            <div className="glass-subtile rounded-2xl p-3.5 space-y-1">
              <p className="font-medium text-[#F2F6FA]">Android (Chrome)</p>
              <p className="text-[#98A9BE] leading-relaxed">
                Tik rechtsboven op de drie puntjes (⋮) en kies ‘App installeren’ of ‘Toevoegen aan startscherm’.
              </p>
            </div>
            <div className="glass-subtile rounded-2xl p-3.5 space-y-1">
              <p className="font-medium text-[#F2F6FA]">iPhone / iPad (Safari)</p>
              <p className="text-[#98A9BE] leading-relaxed">
                Open Mibombo in Safari, tik op het Deel-icoon en kies ‘Zet op beginscherm’.
              </p>
            </div>
          </div>
        )}

        <p className="text-[11px] text-[#728499] leading-relaxed px-1">
          Let op: stond Mibombo eerder al op je beginscherm? Verwijder die oude snelkoppeling dan eerst eenmalig en voeg hem opnieuw toe.
        </p>

        <button
          type="button"
          onClick={onClose}
          className="liquid-btn-primary w-full h-10 rounded-xl text-sm font-medium cursor-pointer"
        >
          Begrepen
        </button>
      </div>
    </ModalShell>
  );
}
