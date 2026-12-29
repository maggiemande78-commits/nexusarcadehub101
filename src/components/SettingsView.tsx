import {
  Check,
  Copy,
  Download,
  EyeOff,
  Keyboard,
  Palette,
  RotateCcw,
  Shield,
  Upload,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  CLOAK_PRESETS,
  DEFAULT_STEALTH_SETTINGS,
  REDIRECT_PRESETS,
  formatPanicShortcut,
  getFaviconDataUri,
} from '../lib/stealth';
import { ACCENT_SWATCHES, THEMES } from '../lib/themes';
import type { CloakPreset, DecoyScreenType, StealthSettings } from '../types';

interface SettingsViewProps {
  settings: StealthSettings;
  onUpdate: (patch: Partial<StealthSettings>) => void;
  onUpdatePanic: (patch: Partial<StealthSettings['panic']>) => void;
  onTestPanic: () => void;
  onExportLocalGames: () => void;
  onImportLocalGames: (file: File) => void;
  importStatus: string;
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3.5">
      <div className="min-w-0">
        <div className="text-sm font-medium">{label}</div>
        <div className="text-xs text-[var(--text-muted)] mt-0.5">{description}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative w-11 h-6 rounded-full transition-colors shrink-0 cursor-pointer ${
          checked ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
        }`}
      >
        <span
          className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}

export function SettingsView({
  settings,
  onUpdate,
  onUpdatePanic,
  onTestPanic,
  onExportLocalGames,
  onImportLocalGames,
  importStatus,
}: SettingsViewProps) {
  const [recording, setRecording] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  useEffect(() => {
    if (!recording) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
      onUpdatePanic({
        key: e.key,
        ctrl: e.ctrlKey || e.metaKey,
        shift: e.shiftKey,
        alt: e.altKey,
      });
      setRecording(false);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onUpdatePanic, recording]);

  const applyPreset = (preset: CloakPreset) => {
    onUpdate({
      cloakPresetId: preset.id,
      customTitle: preset.title,
      customFavicon: preset.faviconType,
      brandLabel:
        preset.id === 'default'
          ? 'nexusarcadehub101'
          : preset.id === 'classroom'
            ? 'Classroom'
            : preset.id === 'docs'
              ? 'Docs'
              : preset.id === 'canvas'
                ? 'Canvas'
                : preset.id === 'khan'
                  ? 'Academy'
                  : preset.id === 'desmos'
                    ? 'Graphing'
                    : 'Reference',
    });
  };

  const blankLauncherSnippet = `javascript:(function(){var w=window.open('about:blank','_blank');if(!w)return;w.document.title=${JSON.stringify(settings.customTitle)};var f=w.document.createElement('iframe');f.src=${JSON.stringify(window.location.origin)};f.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:0;';w.document.body.style.margin='0';w.document.body.appendChild(f);})();`;

  const copySnippet = async () => {
    try {
      await navigator.clipboard.writeText(blankLauncherSnippet);
      setCopiedSnippet(true);
      setTimeout(() => setCopiedSnippet(false), 1800);
    } catch {
      // ignore
    }
  };

  const currentShortcut = formatPanicShortcut(settings.panic);

  return (
    <div className="max-w-[920px] mx-auto px-6 py-8 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[var(--border)]">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Settings</h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Tab cloaking, automatic panic keys, custom themes, and local backup controls.
          </p>
        </div>
        <button
          onClick={() => onUpdate(DEFAULT_STEALTH_SETTINGS)}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--border)] hover:bg-[var(--surface-hover)] cursor-pointer self-start sm:self-auto"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset defaults
        </button>
      </div>

      {/* Panic Keys & Automatic Hiding */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-[var(--border)]">
          <div className="flex items-center gap-3">
            <Keyboard className="w-5 h-5 text-[var(--accent)] shrink-0" />
            <div>
              <h2 className="font-display text-lg font-semibold">Automatic Panic Keys</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Hide the screen instantly with a hotkey or automatic trigger.
              </p>
            </div>
          </div>
          <button
            onClick={onTestPanic}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <EyeOff className="w-3.5 h-3.5" />
            Test panic
          </button>
        </div>

        <div className="py-5 grid grid-cols-1 sm:grid-cols-2 gap-5 border-b border-[var(--border)]">
          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-2">Panic shortcut</label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRecording(true)}
                className={`flex-1 px-4 py-2.5 text-sm font-mono rounded-lg border text-left transition-colors cursor-pointer ${
                  recording
                    ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
                    : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:border-[var(--border-strong)]'
                }`}
              >
                {recording ? 'Press any key combo...' : currentShortcut}
              </button>
              <button
                type="button"
                onClick={() => onUpdatePanic({ key: 'Escape', ctrl: false, shift: false, alt: false })}
                className="px-3 py-2.5 text-xs rounded-lg border border-[var(--border)] hover:bg-[var(--surface-hover)] cursor-pointer"
              >
                Esc
              </button>
            </div>
            <p className="text-[11px] text-[var(--text-dim)] mt-1.5">
              Press the same shortcut again to exit the decoy screen.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-2">When panic activates</label>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg border border-[var(--border)] bg-[var(--bg)]">
              <button
                type="button"
                onClick={() => onUpdatePanic({ action: 'decoy' })}
                className={`py-2 text-xs font-medium rounded-md cursor-pointer ${
                  settings.panic.action === 'decoy'
                    ? 'bg-[var(--surface-2)] text-[var(--text)]'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                Decoy screen
              </button>
              <button
                type="button"
                onClick={() => onUpdatePanic({ action: 'redirect' })}
                className={`py-2 text-xs font-medium rounded-md cursor-pointer ${
                  settings.panic.action === 'redirect'
                    ? 'bg-[var(--surface-2)] text-[var(--text)]'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                Redirect URL
              </button>
            </div>
          </div>
        </div>

        {settings.panic.action === 'decoy' ? (
          <div className="py-5 border-b border-[var(--border)]">
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-2.5">Decoy cover screen</label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(
                [
                  { id: 'docs', label: 'Google Docs Essay', sub: 'Editable research paper draft' },
                  { id: 'classroom', label: 'Google Classroom', sub: 'Class cards and due dates' },
                  { id: 'math', label: 'Graphing Notes', sub: 'Equation sheet and parabola plot' },
                ] as Array<{ id: DecoyScreenType; label: string; sub: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdatePanic({ decoyType: opt.id })}
                  className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer ${
                    settings.panic.decoyType === opt.id
                      ? 'border-[var(--accent)] bg-[var(--accent)]/10'
                      : 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="text-sm font-medium">{opt.label}</div>
                  <div className="text-xs text-[var(--text-muted)] mt-0.5">{opt.sub}</div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="py-5 border-b border-[var(--border)] space-y-3">
            <label className="block text-xs font-medium text-[var(--text-muted)]">Redirect destination</label>
            <input
              value={settings.panic.redirectUrl}
              onChange={(e) => onUpdatePanic({ redirectUrl: e.target.value })}
              placeholder="https://classroom.google.com"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
            />
            <div className="flex flex-wrap gap-2">
              {REDIRECT_PRESETS.map((rp) => (
                <button
                  key={rp.url}
                  type="button"
                  onClick={() => onUpdatePanic({ redirectUrl: rp.url })}
                  className="px-2.5 py-1 text-xs rounded-md border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--accent)] cursor-pointer"
                >
                  {rp.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="divide-y divide-[var(--border)]">
          <ToggleRow
            label="Double-tap Shift to hide"
            description="Press the Shift key twice quickly from anywhere to trigger panic mode."
            checked={settings.panic.doubleShift}
            onChange={(v) => onUpdatePanic({ doubleShift: v })}
          />
          <ToggleRow
            label="Auto-hide when switching tabs or windows"
            description="Automatically activates your decoy screen whenever this tab loses focus."
            checked={settings.panic.hideOnBlur}
            onChange={(v) => onUpdatePanic({ hideOnBlur: v })}
          />
          <ToggleRow
            label="Auto-hide when cursor leaves window"
            description="Triggers the decoy screen immediately if your mouse moves off the page."
            checked={settings.panic.hideOnMouseLeave}
            onChange={(v) => onUpdatePanic({ hideOnMouseLeave: v })}
          />
          <div className="flex items-center justify-between gap-4 py-3.5">
            <div>
              <div className="text-sm font-medium">Idle auto-hide timer</div>
              <div className="text-xs text-[var(--text-muted)] mt-0.5">
                Show decoy screen automatically if you step away without keyboard or mouse activity.
              </div>
            </div>
            <select
              value={settings.panic.idleSeconds}
              onChange={(e) => onUpdatePanic({ idleSeconds: Number(e.target.value) })}
              className="px-3 py-2 text-xs rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[var(--text)] focus:outline-none focus:border-[var(--accent)] shrink-0"
            >
              <option value={0}>Off</option>
              <option value={30}>After 30s</option>
              <option value={60}>After 1 min</option>
              <option value={120}>After 2 min</option>
              <option value={300}>After 5 min</option>
            </select>
          </div>
        </div>
      </section>

      {/* Tab Cloaking */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="flex items-center gap-3 pb-5 border-b border-[var(--border)]">
          <Shield className="w-5 h-5 text-[var(--accent)] shrink-0" />
          <div>
            <h2 className="font-display text-lg font-semibold">Tab Cloaking</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Change the browser tab title, icon, and header name to blend in with school tabs.
            </p>
          </div>
        </div>

        <div className="py-5 border-b border-[var(--border)]">
          <div className="text-xs font-medium text-[var(--text-muted)] mb-3">Quick disguises</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {CLOAK_PRESETS.map((preset) => {
              const active = settings.cloakPresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent)]/10'
                      : 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <img
                    src={getFaviconDataUri(preset.faviconType)}
                    alt=""
                    className="w-5 h-5 rounded shrink-0"
                  />
                  <span className="text-xs font-medium truncate">{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-5 border-b border-[var(--border)]">
          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">Custom browser tab title</label>
            <input
              value={settings.customTitle}
              onChange={(e) => onUpdate({ customTitle: e.target.value, cloakPresetId: 'custom' })}
              maxLength={80}
              className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">Header wordmark label</label>
            <input
              value={settings.brandLabel}
              onChange={(e) => onUpdate({ brandLabel: e.target.value })}
              maxLength={24}
              placeholder="nexusarcadehub101"
              className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
        </div>

        <div className="pt-5">
          <div className="flex items-center justify-between gap-4 mb-2">
            <div>
              <div className="text-sm font-medium">about:blank bookmarklet</div>
              <div className="text-xs text-[var(--text-muted)]">
                Save this snippet as a bookmark to launch the hub inside a clean about:blank tab.
              </div>
            </div>
            <button
              type="button"
              onClick={copySnippet}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--accent)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedSnippet ? <Check className="w-3.5 h-3.5 text-[var(--success)]" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedSnippet ? 'Copied' : 'Copy snippet'}
            </button>
          </div>
          <code className="block p-3 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-[11px] font-mono text-[var(--text-muted)] truncate">
            {blankLauncherSnippet}
          </code>
        </div>
      </section>

      {/* Themes & Clean UI */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6">
        <div className="flex items-center gap-3 pb-5 border-b border-[var(--border)]">
          <Palette className="w-5 h-5 text-[var(--accent)] shrink-0" />
          <div>
            <h2 className="font-display text-lg font-semibold">Custom Themes &amp; UI</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Pick a color palette, accent color, or switch to low-key textbook mode.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 py-5 border-b border-[var(--border)]">
          {THEMES.map((t) => {
            const active = settings.theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onUpdate({ theme: t.id })}
                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]'
                    : 'border-[var(--border)] hover:border-[var(--border-strong)]'
                }`}
                style={{ backgroundColor: t.surface, color: t.text }}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full border border-white/15" style={{ backgroundColor: t.bg }} />
                    <span className="w-4 h-4 rounded-full" style={{ backgroundColor: t.accent }} />
                  </div>
                  {active && <Check className="w-4 h-4" style={{ color: t.accent }} />}
                </div>
                <div className="text-sm font-semibold">{t.name}</div>
                <div className="text-[11px] opacity-70 mt-0.5">{t.description}</div>
              </button>
            );
          })}
        </div>

        <div className="py-5 border-b border-[var(--border)]">
          <div className="text-xs font-medium text-[var(--text-muted)] mb-2.5">Custom accent color</div>
          <div className="flex flex-wrap items-center gap-2.5">
            {ACCENT_SWATCHES.map((swatch) => {
              const active = settings.customAccent === swatch.hex;
              return (
                <button
                  key={swatch.label}
                  type="button"
                  onClick={() => onUpdate({ customAccent: swatch.hex })}
                  className={`flex items-center gap-2 px-3 py-1.5 text-xs rounded-lg border cursor-pointer ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--bg)] text-[var(--text)] font-medium'
                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {swatch.hex ? (
                    <span className="w-3 h-3 rounded-full" style={{ backgroundColor: swatch.hex }} />
                  ) : (
                    <span className="w-3 h-3 rounded-full border border-[var(--border-strong)]" />
                  )}
                  {swatch.label}
                </button>
              );
            })}
            <label className="flex items-center gap-2 px-2.5 py-1 text-xs rounded-lg border border-[var(--border)] bg-[var(--bg)] cursor-pointer">
              <input
                type="color"
                value={settings.customAccent || '#e59a3a'}
                onChange={(e) => onUpdate({ customAccent: e.target.value })}
                className="w-5 h-5 bg-transparent border-0 cursor-pointer"
              />
              <span className="text-[var(--text-muted)]">Picker</span>
            </label>
          </div>
        </div>

        <div className="divide-y divide-[var(--border)]">
          <ToggleRow
            label="Low-key list mode"
            description="Shows games as plain text rows so the screen reads like a quiet index at a glance."
            checked={settings.lowKeyMode}
            onChange={(v) => onUpdate({ lowKeyMode: v })}
          />
          <ToggleRow
            label="Hide game thumbnails"
            description="Replaces artwork cards with minimal text-only tiles in the Games tab."
            checked={settings.hideThumbnails}
            onChange={(v) => onUpdate({ hideThumbnails: v })}
          />
          <ToggleRow
            label="Game sound effects"
            description="Subtle Web Audio tones during built-in arcade games."
            checked={settings.soundEnabled}
            onChange={(v) => onUpdate({ soundEnabled: v })}
          />
          <ToggleRow
            label="Reduce motion"
            description="Turns off interface hover and transition animations."
            checked={settings.reduceMotion}
            onChange={(v) => onUpdate({ reduceMotion: v })}
          />
        </div>
      </section>

      {/* Local Backup */}
      <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6">
        <h2 className="font-display text-lg font-semibold mb-1">Device Backup</h2>
        <p className="text-xs text-[var(--text-muted)] mb-4">
          Export or restore games saved privately on this device as a JSON file.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onExportLocalGames}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--accent)] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export local games
          </button>
          <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--accent)] cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Import backup JSON
            <input
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportLocalGames(file);
                e.target.value = '';
              }}
              className="sr-only"
            />
          </label>
          {importStatus && <span className="text-xs text-[var(--accent)]">{importStatus}</span>}
        </div>
      </section>
    </div>
  );
}
