import React, { useState } from 'react';
import { ShieldCheck, KeyRound, Mail, LogOut, ArrowRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ASSETS } from '../lib/constants';
import { BrandLogo } from './BrandLogo';
import { AmbientBackdrop } from './UI';

export function LoadingScreen() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 gap-5 relative">
      <AmbientBackdrop />
      <div className="relative z-10 flex flex-col items-center gap-4">
        <img
          src={ASSETS.logoEmblem}
          alt="Mibombo Connect"
          className="h-24 w-auto object-contain opacity-95"
        />
        <p className="text-xs text-[#98A9BE] tracking-wide">
          Verbinding maken met de groep...
        </p>
      </div>
    </div>
  );
}

export function LoginScreen() {
  const { siteConfig, loginWithGoogle, loginWithEmail, pendingInviteToken } = useApp();
  const [mode, setMode] = useState<'google' | 'email'>('google');
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleGoogle = async () => {
    setBusy(true);
    setError('');
    const err = await loginWithGoogle();
    if (err) setError(err);
    setBusy(false);
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || password.length < 6) {
      setError('Vul een geldig e-mailadres en een wachtwoord van minimaal 6 tekens in.');
      return;
    }
    setBusy(true);
    setError('');
    const err = await loginWithEmail(email, password, isRegister);
    if (err) setError(err);
    setBusy(false);
  };

  return (
    <div className="min-h-screen relative flex items-center justify-center p-4 sm:p-8 overflow-hidden">
      <AmbientBackdrop />

      <div className="relative z-10 w-full max-w-[420px] flex flex-col gap-6 items-center">
        {/* Centered brand header with real Mibombo Connect logo */}
        <div className="space-y-2.5 text-center flex flex-col items-center">
          <BrandLogo appName={siteConfig.appName} logoUrl={siteConfig.logoUrl} size="lg" />
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#7FB3D5] tracking-wide">
              {siteConfig.slogan}
            </p>
            <h1 className="text-[20px] font-semibold text-[#F2F6FA] leading-snug text-balance">
              Onze centrale plek om af te spreken, te praten en herinneringen te delen.
            </h1>
          </div>
        </div>

        {/* Calm Liquid glass login card */}
        <div className="w-full glass-panel rounded-[26px] p-6 space-y-5">
          <div className="space-y-1">
            <h2 className="text-[19px] font-semibold text-[#F2F6FA]">Welkom terug</h2>
            <p className="text-[13px] text-[#98A9BE]">
              {pendingInviteToken
                ? 'Log in om je persoonlijke aanmeldpagina te openen.'
                : 'Alleen voor uitgenodigde leden van de groep.'}
            </p>
          </div>

          {pendingInviteToken && (
            <div className="rounded-2xl bg-[#7FB3D5]/12 border border-[#7FB3D5]/26 px-3.5 py-2.5 text-xs text-[#E6EEF5] flex items-center gap-2.5">
              <KeyRound className="h-4 w-4 text-[#7FB3D5] shrink-0" />
              <span>Persoonlijke uitnodiging gedetecteerd. Na het inloggen stel je direct je profiel in.</span>
            </div>
          )}

          {/* Switch between Google & Email */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black/25 border border-white/[0.08]">
            <button
              type="button"
              onClick={() => {
                setMode('google');
                setError('');
              }}
              className={`h-9 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'google'
                  ? 'bg-white/[0.12] text-[#F2F6FA]'
                  : 'text-[#98A9BE] hover:text-[#F2F6FA]'
              }`}
            >
              Google
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('email');
                setError('');
              }}
              className={`h-9 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'email'
                  ? 'bg-white/[0.12] text-[#F2F6FA]'
                  : 'text-[#98A9BE] hover:text-[#F2F6FA]'
              }`}
            >
              E-mail & wachtwoord
            </button>
          </div>

          {mode === 'google' ? (
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogle}
                className="liquid-btn-primary w-full h-11 px-4 rounded-xl text-[13.5px] font-medium disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{busy ? 'Bezig met inloggen...' : 'Verdergaan met Google'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <p className="text-[11.5px] text-[#899CB2] text-center leading-relaxed">
                Aanbevolen. Je e-mailadres wordt direct geverifieerd.
              </p>
            </div>
          ) : (
            <form onSubmit={handleEmailSubmit} className="space-y-3">
              <div className="space-y-1">
                <label htmlFor="login-email" className="text-xs font-medium text-[#98A9BE]">
                  E-mailadres
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="jij@voorbeeld.nl"
                  className="glass-input w-full h-11 rounded-xl px-3.5 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="login-password" className="text-xs font-medium text-[#98A9BE]">
                  Wachtwoord
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimaal 6 tekens"
                  className="glass-input w-full h-11 rounded-xl px-3.5 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="liquid-btn-primary w-full h-11 px-4 rounded-xl text-[13.5px] font-medium disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Mail className="h-4 w-4" />
                <span>
                  {busy
                    ? 'Bezig...'
                    : isRegister
                      ? 'Registratie starten'
                      : 'Inloggen'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsRegister((prev) => !prev);
                  setError('');
                }}
                className="w-full text-xs text-[#7FB3D5] hover:underline py-1 cursor-pointer"
              >
                {isRegister
                  ? 'Heb je al een account? Log in'
                  : 'Nieuw met een uitnodiging? Registreer hier'}
              </button>
            </form>
          )}

          {error && (
            <div className="rounded-xl bg-rose-500/12 border border-rose-400/28 px-3.5 py-2.5 text-xs text-rose-100 leading-relaxed">
              {error}
            </div>
          )}

          <div className="pt-3 border-t border-white/[0.08] flex items-start gap-2.5 text-[11.5px] text-[#899CB2]">
            <ShieldCheck className="h-4 w-4 text-[#7FB3D5] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Registratie geeft geen automatische toegang. Alleen beheerders verstrekken persoonlijke uitnodigingslinks.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function InviteGateScreen() {
  const { user, pendingInviteToken, redeemInvite, logout, siteConfig, accessState } = useApp();
  const [token, setToken] = useState(pendingInviteToken);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const res = await redeemInvite(token);
    if (!res.ok) setError(res.error || 'Kon uitnodiging niet activeren.');
    setBusy(false);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 relative">
      <AmbientBackdrop />
      <div className="glass-panel rounded-[26px] max-w-md w-full p-6 sm:p-7 space-y-5 relative z-10">
        <div className="flex justify-center">
          <BrandLogo appName={siteConfig.appName} logoUrl={siteConfig.logoUrl} size="lg" />
        </div>

        {accessState === 'unverified' ? (
          <div className="space-y-2.5 text-center">
            <h1 className="text-lg font-semibold text-[#F2F6FA]">
              E-mailadres nog niet geverifieerd
            </h1>
            <p className="text-[13px] text-[#98A9BE] leading-relaxed">
              Je bent ingelogd als <strong className="text-[#F2F6FA]">{user?.email}</strong>, maar je e-mailadres is nog niet bevestigd. Log in met Google of bevestig eerst je e-mailadres.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1 text-center">
              <h1 className="text-lg font-semibold text-[#F2F6FA]">
                Persoonlijke uitnodiging
              </h1>
              <p className="text-[13px] text-[#98A9BE] leading-relaxed">
                Ingelogd als <strong className="text-[#F2F6FA]">{user?.email}</strong>. Vul je unieke uitnodigingscode in om verder te gaan.
              </p>
            </div>

            <form onSubmit={handleClaim} className="space-y-3">
              <div className="space-y-1">
                <label htmlFor="invite-code" className="text-xs font-medium text-[#98A9BE]">
                  Uitnodigingscode
                </label>
                <input
                  id="invite-code"
                  type="text"
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Plak hier je persoonlijke code"
                  className="glass-input w-full h-11 rounded-xl px-3.5 text-sm font-mono"
                />
              </div>
              <button
                type="submit"
                disabled={busy || !token.trim()}
                className="liquid-btn-primary w-full min-h-[50px] rounded-2xl text-sm font-semibold disabled:opacity-60"
              >
                {busy ? 'Controleren...' : 'Uitnodiging activeren & profiel instellen'}
              </button>
            </form>

            {error && (
              <div className="rounded-2xl bg-rose-500/15 border border-rose-400/35 px-4 py-3 text-xs text-rose-100 leading-relaxed">
                {error}
              </div>
            )}
          </div>
        )}

        <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between">
          <span className="text-xs text-[#728499]">Ander account kiezen?</span>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#98A9BE] hover:text-[#F2F6FA] py-2 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Uitloggen</span>
          </button>
        </div>
      </div>
    </div>
  );
}
