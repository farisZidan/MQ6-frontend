import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, KeyRound, Lock, LogOut, Save } from 'lucide-react';
import {
  fetchAuthStatus,
  fetchSettings,
  loginAdminPasscode,
  saveSettings,
  setAuthToken,
  setupAdminPasscode,
} from '../lib/api';
import {
  DEFAULT_SETTINGS,
  validateSettingsInput,
  type SystemSettings,
} from '../shared/telemetry';

interface SettingsViewProps {
  onSettingsUpdated: (settings: SystemSettings) => void;
}

export function SettingsView({ onSettingsUpdated }: SettingsViewProps) {
  const [authLoading, setAuthLoading] = useState(true);
  const [authSource, setAuthSource] = useState<'env' | 'claimed' | 'unclaimed'>('unclaimed');
  const [authenticated, setAuthenticated] = useState(false);

  // Auth form state
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Settings form state
  const [form, setForm] = useState<SystemSettings>(DEFAULT_SETTINGS);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saveBanner, setSaveBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadSettings = useCallback(async () => {
    setSettingsLoading(true);
    try {
      const data = await fetchSettings();
      setForm(data);
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (status === 401) {
        setAuthToken(null);
        setAuthenticated(false);
      } else {
        setSaveBanner({
          type: 'error',
          text: err instanceof Error ? err.message : 'Gagal memuat konfigurasi sistem.',
        });
      }
    } finally {
      setSettingsLoading(false);
    }
  }, []);

  const checkAuth = useCallback(async () => {
    setAuthLoading(true);
    try {
      const status = await fetchAuthStatus();
      setAuthSource(status.source);
      setAuthenticated(status.authenticated);
      if (status.authenticated) {
        await loadSettings();
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Gagal memeriksa status autentikasi.');
    } finally {
      setAuthLoading(false);
    }
  }, [loadSettings]);

  useEffect(() => {
    void checkAuth();
  }, [checkAuth]);

  async function handleSetupSubmit(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);
    if (passcode.trim().length < 6) {
      setAuthError('Passcode minimal 6 karakter.');
      return;
    }
    if (passcode !== confirmPasscode) {
      setAuthError('Konfirmasi passcode tidak cocok.');
      return;
    }
    setAuthSubmitting(true);
    try {
      await setupAdminPasscode(passcode);
      setPasscode('');
      setConfirmPasscode('');
      setAuthenticated(true);
      setAuthSource('claimed');
      await loadSettings();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Gagal menyimpan passcode admin.');
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function handleLoginSubmit(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);
    if (!passcode.trim()) {
      setAuthError('Passcode wajib diisi.');
      return;
    }
    setAuthSubmitting(true);
    try {
      await loginAdminPasscode(passcode);
      setPasscode('');
      setAuthenticated(true);
      await loadSettings();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Passcode salah.');
    } finally {
      setAuthSubmitting(false);
    }
  }

  function handleLogout() {
    setAuthToken(null);
    setAuthenticated(false);
    setSaveBanner(null);
  }

  async function handleSettingsSubmit(e: FormEvent) {
    e.preventDefault();
    setSaveBanner(null);
    setFieldErrors({});

    const validation = validateSettingsInput(form);
    if (!validation.ok) {
      setFieldErrors(validation.errors);
      setSaveBanner({
        type: 'error',
        text: 'Periksa kembali nilai parameter ambang batas.',
      });
      return;
    }

    setSaving(true);
    try {
      const updated = await saveSettings(validation.data);
      setForm(updated);
      onSettingsUpdated(updated);
      setSaveBanner({
        type: 'success',
        text: 'Konfigurasi ambang batas berhasil disimpan dan diterapkan secara real-time.',
      });
    } catch (err) {
      const apiErr = err as { status?: number; errors?: Record<string, string>; message?: string };
      if (apiErr.status === 401) {
        setAuthToken(null);
        setAuthenticated(false);
        return;
      }
      if (apiErr.errors) {
        setFieldErrors(apiErr.errors);
      }
      setSaveBanner({
        type: 'error',
        text: apiErr.message || 'Gagal menyimpan pengaturan.',
      });
    } finally {
      setSaving(false);
    }
  }

  if (authLoading) {
    return (
      <div className="max-w-xl bg-white/90 border border-[#185E45]/12 border-t-[3px] border-t-[#359B5E] rounded-2xl p-6 animate-pulse h-56" />
    );
  }

  if (!authenticated) {
    const isUnclaimed = authSource === 'unclaimed';

    return (
      <div className="max-w-md mx-auto sm:mx-0 bg-white/95 backdrop-blur-sm border border-[#185E45]/12 border-t-[3px] border-t-[#359B5E] rounded-2xl p-6 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#185E45] text-white flex items-center justify-center shrink-0">
            {isUnclaimed ? <KeyRound size={18} /> : <Lock size={18} />}
          </div>
          <div>
            <h2 className="text-base font-semibold text-[#186A50]">
              {isUnclaimed ? 'Setup Passcode Admin Awal' : 'Autentikasi Konfigurasi Sistem'}
            </h2>
            <p className="text-xs text-[#5A6D65] mt-0.5">
              {isUnclaimed
                ? 'Endpoint /api/v1/settings dilindungi. Buat passcode admin pertama untuk mengklaim akses.'
                : 'Masukkan passcode admin untuk mengakses /api/v1/settings.'}
            </p>
          </div>
        </div>

        {isUnclaimed ? (
          <form onSubmit={handleSetupSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="setup-passcode" className="block text-xs font-semibold text-[#186A50] mb-1.5">
                Passcode Admin Baru (min. 6 karakter)
              </label>
              <input
                id="setup-passcode"
                type="password"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Masukkan passcode..."
                className="w-full min-h-[44px] px-3 rounded-lg border border-[#185E45]/20 bg-white text-sm text-[#1E2B26] focus:outline-none focus:ring-2 focus:ring-[#359B5E]"
              />
            </div>

            <div>
              <label htmlFor="setup-confirm" className="block text-xs font-semibold text-[#186A50] mb-1.5">
                Konfirmasi Passcode
              </label>
              <input
                id="setup-confirm"
                type="password"
                value={confirmPasscode}
                onChange={(e) => setConfirmPasscode(e.target.value)}
                placeholder="Ulangi passcode..."
                className="w-full min-h-[44px] px-3 rounded-lg border border-[#185E45]/20 bg-white text-sm text-[#1E2B26] focus:outline-none focus:ring-2 focus:ring-[#359B5E]"
              />
            </div>

            {authError && (
              <p role="alert" className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full min-h-[44px] px-4 py-2 rounded-lg bg-[#185E45] text-white text-sm font-semibold hover:bg-[#144D38] disabled:opacity-60 transition-colors"
            >
              {authSubmitting ? 'Menyimpan...' : 'Simpan & Buka Pengaturan'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleLoginSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="login-passcode" className="block text-xs font-semibold text-[#186A50] mb-1.5">
                Passcode Admin
              </label>
              <input
                id="login-passcode"
                type="password"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Masukkan passcode admin..."
                className="w-full min-h-[44px] px-3 rounded-lg border border-[#185E45]/20 bg-white text-sm text-[#1E2B26] focus:outline-none focus:ring-2 focus:ring-[#359B5E]"
              />
            </div>

            {authError && (
              <p role="alert" className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full min-h-[44px] px-4 py-2 rounded-lg bg-[#185E45] text-white text-sm font-semibold hover:bg-[#144D38] disabled:opacity-60 transition-colors"
            >
              {authSubmitting ? 'Memverifikasi...' : 'Masuk ke Pengaturan'}
            </button>
          </form>
        )}
      </div>
    );
  }

  const adcMax = Math.max(100, form.adcMaxValue || 1023);
  const warnPercent = Math.min(100, Math.max(0, (form.warningThreshold / adcMax) * 100));
  const dangerPercent = Math.min(100, Math.max(warnPercent, (form.dangerThreshold / adcMax) * 100));

  return (
    <div className="max-w-2xl space-y-5">
      <section className="bg-white/95 backdrop-blur-sm border border-[#185E45]/12 border-t-[3px] border-t-[#359B5E] rounded-2xl p-5 sm:p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#185E45]/12">
          <div>
            <h2 className="text-base font-semibold text-[#186A50]">
              Konfigurasi Ambang Batas & Kalibrasi ADC (/api/v1/settings)
            </h2>
            <p className="text-xs text-[#5A6D65] mt-0.5">
              Mengatur parameter evaluasi status gas dan margin hysteresis di server.
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#185E45]/20 bg-[#EBF3EE] text-xs font-semibold text-[#185E45] hover:bg-[#DCE9E1] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <LogOut size={14} />
            <span>Kunci Sesi</span>
          </button>
        </div>

        {/* Visual Threshold Calibration Bar */}
        <div className="mt-5 p-4 rounded-xl bg-[#EBF3EE] border border-[#185E45]/12">
          <p className="text-xs font-semibold text-[#186A50] mb-2.5">
            Pratinjau Rentang Kalibrasi ADC (0 – {form.adcMaxValue})
          </p>
          <div className="h-3.5 w-full rounded-full overflow-hidden flex bg-[#D4E3DA]">
            <div
              className="bg-[#359B5E] h-full transition-all"
              style={{ width: `${warnPercent}%` }}
              title={`Normal: 0 - ${form.warningThreshold - 1}`}
            />
            <div
              className="bg-amber-500 h-full transition-all"
              style={{ width: `${Math.max(0, dangerPercent - warnPercent)}%` }}
              title={`Warning: ${form.warningThreshold} - ${form.dangerThreshold - 1}`}
            />
            <div
              className="bg-rose-600 h-full transition-all"
              style={{ width: `${Math.max(0, 100 - dangerPercent)}%` }}
              title={`Danger: >= ${form.dangerThreshold}`}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] font-mono text-[#233830]">
            <span>NORMAL (&lt;{form.warningThreshold})</span>
            <span>WARNING ({form.warningThreshold}–{form.dangerThreshold - 1})</span>
            <span>DANGER (≥{form.dangerThreshold})</span>
          </div>
        </div>

        {settingsLoading ? (
          <div className="mt-5 space-y-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-12 bg-[#EBF3EE] rounded-lg animate-pulse" />
            ))}
          </div>
        ) : (
          <form onSubmit={handleSettingsSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="warningThreshold" className="block text-xs font-semibold text-[#186A50] mb-1.5">
                  Ambang Batas Peringatan (warningThreshold)
                </label>
                <input
                  id="warningThreshold"
                  type="number"
                  value={form.warningThreshold}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, warningThreshold: Number(e.target.value) }))
                  }
                  className="w-full min-h-[44px] px-3 rounded-lg border border-[#185E45]/20 bg-white text-sm font-mono text-[#1E2B26] focus:outline-none focus:ring-2 focus:ring-[#359B5E]"
                />
                {fieldErrors.warningThreshold && (
                  <p className="mt-1 text-xs text-rose-700">{fieldErrors.warningThreshold}</p>
                )}
              </div>

              <div>
                <label htmlFor="dangerThreshold" className="block text-xs font-semibold text-[#186A50] mb-1.5">
                  Ambang Batas Bahaya (dangerThreshold)
                </label>
                <input
                  id="dangerThreshold"
                  type="number"
                  value={form.dangerThreshold}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, dangerThreshold: Number(e.target.value) }))
                  }
                  className="w-full min-h-[44px] px-3 rounded-lg border border-[#185E45]/20 bg-white text-sm font-mono text-[#1E2B26] focus:outline-none focus:ring-2 focus:ring-[#359B5E]"
                />
                {fieldErrors.dangerThreshold && (
                  <p className="mt-1 text-xs text-rose-700">{fieldErrors.dangerThreshold}</p>
                )}
              </div>

              <div>
                <label htmlFor="hysteresisMargin" className="block text-xs font-semibold text-[#186A50] mb-1.5">
                  Margin Hysteresis (hysteresisMargin)
                </label>
                <input
                  id="hysteresisMargin"
                  type="number"
                  value={form.hysteresisMargin}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, hysteresisMargin: Number(e.target.value) }))
                  }
                  className="w-full min-h-[44px] px-3 rounded-lg border border-[#185E45]/20 bg-white text-sm font-mono text-[#1E2B26] focus:outline-none focus:ring-2 focus:ring-[#359B5E]"
                />
                {fieldErrors.hysteresisMargin && (
                  <p className="mt-1 text-xs text-rose-700">{fieldErrors.hysteresisMargin}</p>
                )}
              </div>

              <div>
                <label htmlFor="adcMaxValue" className="block text-xs font-semibold text-[#186A50] mb-1.5">
                  Nilai Maksimum ADC (adcMaxValue)
                </label>
                <input
                  id="adcMaxValue"
                  type="number"
                  value={form.adcMaxValue}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, adcMaxValue: Number(e.target.value) }))
                  }
                  className="w-full min-h-[44px] px-3 rounded-lg border border-[#185E45]/20 bg-white text-sm font-mono text-[#1E2B26] focus:outline-none focus:ring-2 focus:ring-[#359B5E]"
                />
                <div className="mt-1.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, adcMaxValue: 1023 }))}
                    className="px-2.5 py-1 text-[11px] font-mono rounded-md border border-[#185E45]/20 bg-[#EBF3EE] hover:bg-[#DCE9E1] text-[#185E45] font-medium"
                  >
                    10-bit (1023)
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, adcMaxValue: 4095 }))}
                    className="px-2.5 py-1 text-[11px] font-mono rounded-md border border-[#185E45]/20 bg-[#EBF3EE] hover:bg-[#DCE9E1] text-[#185E45] font-medium"
                  >
                    12-bit (4095)
                  </button>
                </div>
                {fieldErrors.adcMaxValue && (
                  <p className="mt-1 text-xs text-rose-700">{fieldErrors.adcMaxValue}</p>
                )}
              </div>
            </div>

            {saveBanner && (
              <div
                role={saveBanner.type === 'error' ? 'alert' : 'status'}
                className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
                  saveBanner.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {saveBanner.type === 'success' && <CheckCircle2 size={16} className="shrink-0" />}
                <span>{saveBanner.text}</span>
              </div>
            )}

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setForm(DEFAULT_SETTINGS);
                  setFieldErrors({});
                  setSaveBanner(null);
                }}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-[#185E45]/20 bg-[#EBF3EE] text-sm font-semibold text-[#185E45] hover:bg-[#DCE9E1] transition-colors"
              >
                Kembalikan Default
              </button>

              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-5 py-2 rounded-lg bg-[#185E45] text-white text-sm font-semibold hover:bg-[#144D38] disabled:opacity-60 inline-flex items-center gap-2 transition-colors"
              >
                <Save size={15} />
                <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
