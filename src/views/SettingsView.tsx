import { useState } from "react";
import {
  Cpu,
  Download,
  Gamepad2,
  Globe,
  HardDrive,
  Headphones,
  Keyboard,
  Mic,
  Palette,
  RotateCcw,
  Save,
  Settings2,
  Sliders,
  Upload,
  Wrench,
} from "lucide-react";
import type {
  AppRuntimeInfo,
  AppSettings,
  SettingsCategory,
} from "../types/soundbolt";

interface SettingsViewProps {
  settings: AppSettings;
  runtimeInfo: AppRuntimeInfo | null;
  onSaveSettings: (next: AppSettings) => Promise<void>;
  onResetSettings: () => Promise<void>;
  onExportSettings: () => Promise<string>;
  onImportSettings: (json: string) => Promise<void>;
}

const CATEGORIES: Array<{
  id: SettingsCategory;
  label: string;
  icon: typeof Settings2;
}> = [
  { id: "general", label: "General", icon: Settings2 },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "audio", label: "Audio", icon: Headphones },
  { id: "microphone", label: "Microphone", icon: Mic },
  { id: "hotkeys", label: "Hotkeys", icon: Keyboard },
  { id: "voice_triggers", label: "Voice Triggers", icon: Sliders },
  { id: "game_detection", label: "Game Detection", icon: Gamepad2 },
  { id: "online_libraries", label: "Online Libraries", icon: Globe },
  { id: "storage", label: "Storage", icon: HardDrive },
  { id: "performance", label: "Performance", icon: Cpu },
  { id: "advanced", label: "Advanced", icon: Wrench },
];

function ToggleRow({
  label,
  description,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (val: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-[#202333] bg-[#0D0E15] px-4 py-3">
      <div className="min-w-0">
        <div className="text-xs font-semibold text-zinc-100">{label}</div>
        <div className="mt-0.5 text-[11px] text-zinc-400">{description}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
          checked ? "bg-[#E11D48]" : "bg-[#25293B]"
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
            checked ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );
}

export function SettingsView({
  settings,
  runtimeInfo,
  onSaveSettings,
  onResetSettings,
  onExportSettings,
  onImportSettings,
}: SettingsViewProps) {
  const [activeCategory, setActiveCategory] =
    useState<SettingsCategory>("general");
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [importJsonText, setImportJsonText] = useState("");
  const [showImportBox, setShowImportBox] = useState(false);

  // Sync draft when external settings change (e.g. tray toggle)
  const [lastSyncedJson, setLastSyncedJson] = useState(() =>
    JSON.stringify(settings),
  );
  const incomingJson = JSON.stringify(settings);
  if (incomingJson !== lastSyncedJson) {
    setLastSyncedJson(incomingJson);
    setDraft(settings);
  }

  async function commit(next: AppSettings, msg = "Settings saved to SQLite.") {
    setDraft(next);
    setStatusBanner(null);
    try {
      await onSaveSettings(next);
      setStatusBanner(msg);
    } catch (error) {
      setStatusBanner(
        `Could not save settings: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async function handleExportClick() {
    setStatusBanner(null);
    try {
      const json = await onExportSettings();
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "soundbolt-settings-backup.json";
      a.click();
      URL.revokeObjectURL(url);
      setStatusBanner("Exported settings backup JSON.");
    } catch (error) {
      setStatusBanner(
        `Could not export settings: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async function handleImportApply() {
    if (!importJsonText.trim()) {
      setStatusBanner("Paste a settings backup before importing.");
      return;
    }
    setStatusBanner(null);
    try {
      await onImportSettings(importJsonText);
      setShowImportBox(false);
      setImportJsonText("");
      setStatusBanner("Imported settings backup successfully.");
    } catch (error) {
      setStatusBanner(
        `Could not import settings: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async function handleResetClick() {
    setStatusBanner(null);
    try {
      await onResetSettings();
      setDraft(settings);
      setStatusBanner("Settings reset to defaults.");
    } catch (error) {
      setStatusBanner(
        `Could not reset settings: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[230px_1fr]">
      {/* Category Sidebar */}
      <div className="space-y-1 rounded-xl border border-[#212434] bg-[#10121B] p-2.5 h-fit">
        {CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          const active = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition ${
                active
                  ? "bg-[#E11D48]/16 text-white shadow-[inset_0_0_0_1px_rgba(225,29,72,0.35)]"
                  : "text-zinc-400 hover:bg-[#161926] hover:text-zinc-100"
              }`}
            >
              <Icon
                className={`h-4 w-4 ${
                  active ? "text-[#F43F5E]" : "text-zinc-500"
                }`}
              />
              <span>{cat.label}</span>
            </button>
          );
        })}
      </div>

      {/* Category Panel */}
      <div className="space-y-5 rounded-xl border border-[#212434] bg-[#11131C] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2231] pb-4">
          <div>
            <h2 className="text-base font-semibold text-white">
              {CATEGORIES.find((c) => c.id === activeCategory)?.label} Settings
            </h2>
            <p className="text-xs text-zinc-400">
              Changes persist directly to SQLite (
              {runtimeInfo?.distribution_mode ?? "installed"} storage).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportClick}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#272B3D] bg-[#161925] px-3 text-xs font-medium text-zinc-200 hover:border-zinc-500"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export</span>
            </button>
            <button
              type="button"
              onClick={() => setShowImportBox((p) => !p)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#272B3D] bg-[#161925] px-3 text-xs font-medium text-zinc-200 hover:border-zinc-500"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Import</span>
            </button>
            <button
              type="button"
              onClick={handleResetClick}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#272B3D] bg-[#161925] px-3 text-xs font-medium text-zinc-300 hover:border-rose-500/60 hover:text-rose-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {statusBanner && (
          <div
            role="status"
            aria-live="polite"
            className={`rounded-lg border px-3.5 py-2 text-xs ${
              statusBanner.startsWith("Could not") || statusBanner.startsWith("Paste")
                ? "border-rose-500/35 bg-rose-500/10 text-rose-300"
                : "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
            }`}
          >
            {statusBanner}
          </div>
        )}

        {showImportBox && (
          <div className="space-y-2 rounded-xl border border-[#2A2E42] bg-[#0B0C12] p-4">
            <label className="block text-xs font-medium text-zinc-300">
              Paste Soundbolt Settings JSON
            </label>
            <textarea
              rows={5}
              value={importJsonText}
              onChange={(e) => setImportJsonText(e.target.value)}
              className="w-full rounded-lg border border-[#272B3D] bg-[#12141E] p-2.5 font-mono text-xs text-zinc-100 outline-none focus:border-[#E11D48]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowImportBox(false)}
                className="rounded-lg border border-[#272B3D] px-3 py-1.5 text-xs text-zinc-400"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleImportApply}
                className="rounded-lg bg-[#E11D48] px-3 py-1.5 text-xs font-semibold text-white"
              >
                Apply Backup
              </button>
            </div>
          </div>
        )}

        {activeCategory === "general" && (
          <div className="space-y-3">
            <ToggleRow
              label="Launch on Windows Startup"
              description="Automatically register Soundbolt with Windows login startup."
              checked={draft.general.launch_on_startup}
              onChange={(val) =>
                commit(
                  {
                    ...draft,
                    general: { ...draft.general, launch_on_startup: val },
                  },
                  val
                    ? "Windows startup enabled."
                    : "Windows startup disabled.",
                )
              }
            />
            <ToggleRow
              label="Start Minimized to System Tray"
              description="When launched with --minimized at boot, start quietly in the tray."
              checked={draft.general.start_minimized_to_tray}
              onChange={(val) =>
                commit({
                  ...draft,
                  general: { ...draft.general, start_minimized_to_tray: val },
                })
              }
            />
            <ToggleRow
              label="Minimize to System Tray on Window Close"
              description="Clicking the window close button hides Soundbolt to the tray instead of exiting."
              checked={draft.general.minimize_to_tray_on_close}
              onChange={(val) =>
                commit({
                  ...draft,
                  general: {
                    ...draft.general,
                    minimize_to_tray_on_close: val,
                  },
                })
              }
            />
            <ToggleRow
              label="Check for Updates Automatically"
              description="Notify when a newer Soundbolt release is available."
              checked={draft.general.check_updates_automatically}
              onChange={(val) =>
                commit({
                  ...draft,
                  general: {
                    ...draft.general,
                    check_updates_automatically: val,
                  },
                })
              }
            />
            <ToggleRow
              label="Confirm Before Quit"
              description="Ask confirmation before shutting down background services."
              checked={draft.general.confirm_before_quit}
              onChange={(val) =>
                commit({
                  ...draft,
                  general: { ...draft.general, confirm_before_quit: val },
                })
              }
            />
          </div>
        )}

        {activeCategory === "appearance" && (
          <div className="space-y-3">
            <ToggleRow
              label="Compact Sound Tile Density"
              description="Show more sound tiles per row on wide gaming monitors."
              checked={draft.appearance.compact_tile_mode}
              onChange={(val) =>
                commit({
                  ...draft,
                  appearance: { ...draft.appearance, compact_tile_mode: val },
                })
              }
            />
            <ToggleRow
              label="Show Shortcut & Mouse Badges"
              description="Display assigned keyboard and mouse bindings on each tile."
              checked={draft.appearance.show_shortcut_badges}
              onChange={(val) =>
                commit({
                  ...draft,
                  appearance: {
                    ...draft.appearance,
                    show_shortcut_badges: val,
                  },
                })
              }
            />
            <ToggleRow
              label="Reduce Motion & Transitions"
              description="Minimize UI animations for ultra-low visual distraction."
              checked={draft.appearance.reduce_animations}
              onChange={(val) =>
                commit({
                  ...draft,
                  appearance: { ...draft.appearance, reduce_animations: val },
                })
              }
            />
          </div>
        )}

        {activeCategory === "audio" && (
          <div className="space-y-3">
            <ToggleRow
              label="Route to Personal Output (Headphones / Speakers)"
              description="Monitor triggered sound effects locally on your headset."
              checked={draft.audio.route_to_personal}
              onChange={(val) =>
                commit({
                  ...draft,
                  audio: { ...draft.audio, route_to_personal: val },
                })
              }
            />
            <ToggleRow
              label="Route to Virtual Microphone (VB-CABLE)"
              description="Send soundboard output into Discord, OBS, or in-game voice chat."
              checked={draft.audio.route_to_virtual_mic}
              onChange={(val) =>
                commit({
                  ...draft,
                  audio: { ...draft.audio, route_to_virtual_mic: val },
                })
              }
            />
            <ToggleRow
              label="Output Peak Ceiling"
              description="Uses 5 ms per-source look-ahead and a 50 ms gain release to control short peaks. This is not a post-mix loudness compressor."
              checked={draft.audio.limiter_enabled}
              onChange={(val) =>
                commit({
                  ...draft,
                  audio: { ...draft.audio, limiter_enabled: val },
                })
              }
            />
            <ToggleRow
              label="Auto-Reconnect Disconnected Devices"
              description="Monitors selected output and microphone devices, drops stale streams, and rebuilds audio when endpoints reappear. Playback failures also trigger a one-time engine restart."
              checked={draft.audio.auto_reconnect_devices}
              onChange={(val) =>
                commit({
                  ...draft,
                  audio: { ...draft.audio, auto_reconnect_devices: val },
                })
              }
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[#202333] bg-[#0D0E15] p-3.5">
                <label className="mb-1.5 block text-xs font-semibold text-zinc-200">
                  Sample Rate (device-managed)
                </label>
                <p className="mb-2 text-[10px] text-zinc-500">The audio backend currently uses the selected device's native format; this preference is not applied.</p>
                <select
                  disabled
                  value={draft.audio.sample_rate_hz}
                  onChange={(e) =>
                    commit({
                      ...draft,
                      audio: {
                        ...draft.audio,
                        sample_rate_hz: Number(e.target.value),
                      },
                    })
                  }
                  className="h-9 w-full rounded-lg border border-[#272B3D] bg-[#141722] px-3 text-xs text-white outline-none focus:border-[#E11D48]"
                >
                  <option value={44100}>44,100 Hz</option>
                  <option value={48000}>48,000 Hz (Recommended)</option>
                  <option value={96000}>96,000 Hz</option>
                </select>
              </div>
              <div className="rounded-xl border border-[#202333] bg-[#0D0E15] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-zinc-200">
                    Target Buffer Latency ({draft.audio.latency_ms} ms)
                  </label>
                  <button
                    type="button"
                    onClick={() => commit(draft, "Audio latency saved.")}
                    className="rounded-md border border-[#3A3040] bg-[#211722] px-2.5 py-1 text-[10px] font-semibold text-rose-200 hover:border-rose-500/60"
                  >
                    Apply
                  </button>
                </div>
                <input
                  type="range"
                  min={5}
                  max={40}
                  step={5}
                  value={draft.audio.latency_ms}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      audio: {
                        ...draft.audio,
                        latency_ms: Number(e.target.value),
                      },
                    })
                  }
                  className="sb-slider mt-2 w-full"
                />
                <p className="mt-1 text-[10px] text-zinc-500">
                  Changes are applied once, after you press Apply, to avoid restarting audio while dragging.
                </p>
              </div>
            </div>
          </div>
        )}

        {activeCategory === "microphone" && (
          <div className="space-y-3">
            <ToggleRow
              label="Real Microphone Passthrough"
              description="Mix your real voice with sound effects into the virtual microphone."
              checked={draft.microphone.passthrough_enabled}
              onChange={(val) =>
                commit({
                  ...draft,
                  microphone: {
                    ...draft.microphone,
                    passthrough_enabled: val,
                  },
                })
              }
            />
            <ToggleRow
              label="Noise Gate"
              description="Suppress background keyboard and fan noise below threshold."
              checked={draft.microphone.noise_gate_enabled}
              onChange={(val) =>
                commit({
                  ...draft,
                  microphone: { ...draft.microphone, noise_gate_enabled: val },
                })
              }
            />
            <ToggleRow
              label="Monitor Own Microphone"
              description="Not implemented yet — microphone passthrough currently feeds the virtual output only."
              disabled
              checked={draft.microphone.monitor_self}
              onChange={(val) =>
                commit({
                  ...draft,
                  microphone: { ...draft.microphone, monitor_self: val },
                })
              }
            />
          </div>
        )}

        {activeCategory === "hotkeys" && (
          <div className="space-y-4">
            <ToggleRow
              label="Enable Global Keyboard Shortcuts"
              description="Keep shortcuts active across full-screen games and background apps."
              checked={draft.hotkeys.global_hotkeys_enabled}
              onChange={(val) =>
                commit({
                  ...draft,
                  hotkeys: { ...draft.hotkeys, global_hotkeys_enabled: val },
                })
              }
            />
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="rounded-xl border border-[#202333] bg-[#0D0E15] p-3.5">
                <label className="mb-1.5 block text-xs font-semibold text-zinc-200">
                  Show / Hide Window
                </label>
                <input
                  type="text"
                  value={draft.hotkeys.toggle_window_shortcut}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      hotkeys: {
                        ...draft.hotkeys,
                        toggle_window_shortcut: e.target.value,
                      },
                    })
                  }
                  className="h-9 w-full rounded-lg border border-[#272B3D] bg-[#141722] px-3 font-mono text-xs text-white outline-none focus:border-[#E11D48]"
                />
              </div>
              <div className="rounded-xl border border-[#202333] bg-[#0D0E15] p-3.5">
                <label className="mb-1.5 block text-xs font-semibold text-zinc-200">
                  Stop All Sounds
                </label>
                <input
                  type="text"
                  value={draft.hotkeys.stop_all_shortcut}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      hotkeys: {
                        ...draft.hotkeys,
                        stop_all_shortcut: e.target.value,
                      },
                    })
                  }
                  className="h-9 w-full rounded-lg border border-[#272B3D] bg-[#141722] px-3 font-mono text-xs text-white outline-none focus:border-[#E11D48]"
                />
              </div>
              <div className="rounded-xl border border-[#202333] bg-[#0D0E15] p-3.5">
                <label className="mb-1.5 block text-xs font-semibold text-zinc-200">
                  Emergency Mute
                </label>
                <input
                  type="text"
                  value={draft.hotkeys.emergency_mute_shortcut}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      hotkeys: {
                        ...draft.hotkeys,
                        emergency_mute_shortcut: e.target.value,
                      },
                    })
                  }
                  className="h-9 w-full rounded-lg border border-[#272B3D] bg-[#141722] px-3 font-mono text-xs text-white outline-none focus:border-[#E11D48]"
                />
              </div>
            </div>
            <div className="flex items-center justify-between">
              <div className="text-xs text-zinc-400">
                Save to immediately re-register Windows global shortcuts.
              </div>
              <button
                type="button"
                onClick={() =>
                  commit(draft, "Global shortcuts re-registered & saved.")
                }
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#E11D48] px-4 text-xs font-semibold text-white hover:bg-[#F43F5E]"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Apply Shortcuts</span>
              </button>
            </div>
          </div>
        )}

        {activeCategory === "voice_triggers" && (
          <div className="space-y-3">
            <ToggleRow
              label="Enable Local Voice Activation"
              description="Offline speech recognition is not included in this build yet."
              disabled
              checked={draft.voice_triggers.enabled}
              onChange={(val) =>
                commit({
                  ...draft,
                  voice_triggers: { ...draft.voice_triggers, enabled: val },
                })
              }
            />
            <ToggleRow
              label="Push-to-Listen Mode"
              description="Unavailable until local speech recognition is implemented."
              disabled
              checked={draft.voice_triggers.push_to_listen}
              onChange={(val) =>
                commit({
                  ...draft,
                  voice_triggers: {
                    ...draft.voice_triggers,
                    push_to_listen: val,
                  },
                })
              }
            />
          </div>
        )}

        {activeCategory === "game_detection" && (
          <div className="space-y-3">
            <ToggleRow
              label="Automatic Game Profile Switching"
              description="Detect running game executables and load their bound board & routing preset."
              checked={draft.game_detection.auto_switch_profiles}
              onChange={(val) =>
                commit({
                  ...draft,
                  game_detection: {
                    ...draft.game_detection,
                    auto_switch_profiles: val,
                  },
                })
              }
            />
            <ToggleRow
              label="Notify on Profile Switch"
              description="Show a lightweight notification when a game profile activates."
              checked={draft.game_detection.notify_on_profile_switch}
              onChange={(val) =>
                commit({
                  ...draft,
                  game_detection: {
                    ...draft.game_detection,
                    notify_on_profile_switch: val,
                  },
                })
              }
            />
          </div>
        )}

        {activeCategory === "online_libraries" && (
          <div className="space-y-3">
            <ToggleRow
              label="Myinstants Provider"
              description="Enable the official Myinstants search shortcut. API integration requires provider approval and attribution."
              checked={draft.online_libraries.myinstants_enabled}
              onChange={(val) =>
                commit({
                  ...draft,
                  online_libraries: {
                    ...draft.online_libraries,
                    myinstants_enabled: val,
                  },
                })
              }
            />
            <ToggleRow
              label="Voicy Provider"
              description="Enable the official Voicy browser shortcut. In-app search requires an API key from Voicy."
              checked={draft.online_libraries.voicy_enabled}
              onChange={(val) =>
                commit({
                  ...draft,
                  online_libraries: {
                    ...draft.online_libraries,
                    voicy_enabled: val,
                  },
                })
              }
            />
            <ToggleRow
              label="101Soundboards Provider"
              description="Enable the official 101Soundboards browser shortcut. General-purpose public sound-download API is not documented."
              checked={draft.online_libraries.soundboards101_enabled}
              onChange={(val) =>
                commit({
                  ...draft,
                  online_libraries: {
                    ...draft.online_libraries,
                    soundboards101_enabled: val,
                  },
                })
              }
            />
            <ToggleRow
              label="Cache Imported Sounds Locally"
              description="Keep sounds you explicitly download from providers in your local Soundbolt library."
              checked={draft.online_libraries.cache_streamed_sounds}
              onChange={(val) =>
                commit({
                  ...draft,
                  online_libraries: {
                    ...draft.online_libraries,
                    cache_streamed_sounds: val,
                  },
                })
              }
            />
          </div>
        )}

        {activeCategory === "storage" && (
          <div className="space-y-3">
            <ToggleRow
              label="Reference Local Files In Place"
              description="Keep original audio files where stored instead of duplicating them."
              checked={draft.storage.reference_local_files_in_place}
              onChange={(val) =>
                commit({
                  ...draft,
                  storage: {
                    ...draft.storage,
                    reference_local_files_in_place: val,
                  },
                })
              }
            />
            <div className="rounded-xl border border-[#202333] bg-[#0D0E15] p-4 text-xs">
              <div className="font-semibold text-zinc-200">
                Active Storage Location
              </div>
              <div className="mt-1 break-all font-mono text-[11px] text-zinc-400">
                {runtimeInfo?.db_path ?? "soundbolt.db"}
              </div>
              <div className="mt-2 text-[11px] text-zinc-500">
                Portable mode activates automatically when a{" "}
                <code className="text-zinc-300">soundbolt.portable</code> file or{" "}
                <code className="text-zinc-300">--portable</code> flag is
                present next to the executable.
              </div>
            </div>
          </div>
        )}

        {activeCategory === "performance" && (
          <div className="space-y-3">
            <ToggleRow
              label="Low-Power Background Mode"
              description="Suspend UI rendering work when minimized to the system tray."
              checked={draft.performance.background_low_power_mode}
              onChange={(val) =>
                commit({
                  ...draft,
                  performance: {
                    ...draft.performance,
                    background_low_power_mode: val,
                  },
                })
              }
            />
            <div className="rounded-xl border border-[#202333] bg-[#0D0E15] p-4">
              <label className="block text-xs font-semibold text-zinc-200">
                Max Simultaneous Polyphonic Sounds (
                {draft.performance.max_simultaneous_sounds})
              </label>
              <input
                type="range"
                min={4}
                max={32}
                step={2}
                value={draft.performance.max_simultaneous_sounds}
                onChange={(e) =>
                  commit({
                    ...draft,
                    performance: {
                      ...draft.performance,
                      max_simultaneous_sounds: Number(e.target.value),
                    },
                  })
                }
                className="sb-slider mt-3 w-full"
              />
            </div>
          </div>
        )}

        {activeCategory === "advanced" && (
          <div className="space-y-3">
            <ToggleRow
              label="Restore Audio & Hotkeys After Sleep"
              description="Re-initialize audio endpoints and shortcut hooks after Windows wake."
              checked={draft.advanced.restore_after_sleep}
              onChange={(val) =>
                commit({
                  ...draft,
                  advanced: { ...draft.advanced, restore_after_sleep: val },
                })
              }
            />
            <ToggleRow
              label="Diagnostic Logging"
              description="Write detailed runtime diagnostics for troubleshooting."
              checked={draft.advanced.diagnostic_logging}
              onChange={(val) =>
                commit({
                  ...draft,
                  advanced: { ...draft.advanced, diagnostic_logging: val },
                })
              }
            />
          </div>
        )}
      </div>
    </div>
  );
}
