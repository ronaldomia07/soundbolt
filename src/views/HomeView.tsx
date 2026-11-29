import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Database,
  FolderPlus,
  Gamepad2,
  Headphones,
  Keyboard,
  Mic,
  Shield,
  Sliders,
  Star,
  Zap,
} from "lucide-react";
import type {
  AppRuntimeInfo,
  AppSettings,
  GameProfile,
  NavSection,
  SoundItem,
  Soundboard,
} from "../types/soundbolt";

interface HomeViewProps {
  runtimeInfo: AppRuntimeInfo | null;
  settings: AppSettings;
  soundboards: Soundboard[];
  sounds: SoundItem[];
  activeProfile: GameProfile | undefined;
  onNavigate: (section: NavSection) => void;
  onImportLocalFiles: () => void;
}

export function HomeView({
  runtimeInfo,
  settings,
  soundboards,
  sounds,
  activeProfile,
  onNavigate,
  onImportLocalFiles,
}: HomeViewProps) {
  const favorites = sounds.filter((s) => s.is_favorite);
  const registeredHotkeys =
    runtimeInfo?.hotkey_statuses.filter((h) => h.registered).length ?? 0;
  const totalHotkeys = runtimeInfo?.hotkey_statuses.length ?? 0;

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-[#232636] bg-gradient-to-br from-[#141622] via-[#10121B] to-[#0D0E14] p-6">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#E11D48]/12 blur-3xl" />
        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#E11D48]/35 bg-[#E11D48]/10 px-3 py-1 text-[11px] font-semibold tracking-wide text-[#FB7185]">
              <Zap className="h-3.5 w-3.5" />
              <span>MILESTONE 1 — DESKTOP FOUNDATION ACTIVE</span>
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-white">
              Your sounds. Your shortcuts. Your game.
            </h2>
            <p className="text-sm leading-relaxed text-zinc-400">
              Soundbolt is running with SQLite persistence, single-instance
              protection, Windows system tray integration, configurable startup
              behavior, and global restore shortcuts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onImportLocalFiles}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#E11D48] px-4 text-xs font-semibold text-white shadow-[0_0_24px_rgba(225,29,72,0.3)] transition hover:bg-[#F43F5E]"
            >
              <FolderPlus className="h-4 w-4" />
              <span>Add Local Sounds</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("soundboard")}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#2A2E42] bg-[#171A26] px-4 text-xs font-semibold text-zinc-100 transition hover:border-[#E11D48]/50 hover:bg-[#1D2130]"
            >
              <span>Open Soundboard</span>
              <ArrowRight className="h-4 w-4 text-[#F43F5E]" />
            </button>
          </div>
        </div>
      </section>

      {/* Telemetry Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#212434] bg-[#11131C] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Desktop Runtime</span>
            <Shield className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-lg font-bold capitalize text-white">
            {runtimeInfo?.distribution_mode ?? "Installed"} Mode
          </div>
          <p className="mt-1 truncate text-xs text-zinc-500">
            {runtimeInfo?.os_platform ?? "windows"} ·{" "}
            {runtimeInfo?.arch ?? "x86_64"} · Tray{" "}
            {settings.general.minimize_to_tray_on_close ? "Enabled" : "Off"}
          </p>
        </div>

        <div className="rounded-xl border border-[#212434] bg-[#11131C] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Global Shortcuts</span>
            <Keyboard className="h-4 w-4 text-[#F43F5E]" />
          </div>
          <div className="mt-2 text-lg font-bold text-white">
            {registeredHotkeys} / {totalHotkeys} Active
          </div>
          <p className="mt-1 truncate text-xs text-zinc-500">
            Restore:{" "}
            <span className="font-mono text-zinc-300">
              {settings.hotkeys.toggle_window_shortcut}
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-[#212434] bg-[#11131C] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Active Game Profile</span>
            <Gamepad2 className="h-4 w-4 text-[#F43F5E]" />
          </div>
          <div className="mt-2 truncate text-lg font-bold text-white">
            {activeProfile?.name ?? "Default Desktop"}
          </div>
          <p className="mt-1 truncate font-mono text-xs text-zinc-500">
            {activeProfile?.executable_name ?? "explorer.exe"}
          </p>
        </div>

        <div className="rounded-xl border border-[#212434] bg-[#11131C] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Library & Boards</span>
            <Database className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 text-lg font-bold text-white">
            {sounds.length} Sounds · {soundboards.length} Boards
          </div>
          <p className="mt-1 truncate text-xs text-zinc-500">
            {favorites.length} favorites · SQLite WAL storage
          </p>
        </div>
      </section>

      {/* Routing & Foundation Overview */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Audio Routing Architecture Card */}
        <div className="xl:col-span-2 rounded-xl border border-[#212434] bg-[#11131C] p-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Dual-Bus Audio Routing Topology
              </h3>
              <p className="text-xs text-zinc-400">
                Configured routing targets persisted in SQLite for the Rust
                mixer
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("audio_mixer")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A2E42] bg-[#171A26] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-[#E11D48]/50"
            >
              <Sliders className="h-3.5 w-3.5 text-[#F43F5E]" />
              <span>Open Mixer</span>
            </button>
          </div>

          <div className="mt-5 grid grid-cols-1 items-center gap-4 md:grid-cols-3">
            <div className="space-y-2 rounded-xl border border-[#232636] bg-[#0C0D14] p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Input Sources
              </div>
              <div className="rounded-lg border border-[#1E2231] bg-[#131622] px-3 py-2 text-xs text-zinc-200">
                Local Sounds ({sounds.length})
              </div>
              <div className="rounded-lg border border-[#1E2231] bg-[#131622] px-3 py-2 text-xs text-zinc-400">
                Online Streams (Milestone 4)
              </div>
              <div className="rounded-lg border border-[#1E2231] bg-[#131622] px-3 py-2 text-xs text-zinc-400">
                Real Mic:{" "}
                {settings.microphone.passthrough_enabled
                  ? `${settings.microphone.real_mic_volume}%`
                  : "Muted"}
              </div>
            </div>

            <div className="flex flex-col items-center justify-center rounded-xl border border-[#E11D48]/40 bg-[#E11D48]/8 p-4 text-center">
              <Activity className="h-6 w-6 text-[#F43F5E]" />
              <div className="mt-2 text-xs font-bold uppercase tracking-wider text-white">
                Soundbolt Audio Mixer
              </div>
              <div className="mt-1 font-mono text-xs text-zinc-300">
                Master {settings.audio.master_volume}% · SFX{" "}
                {settings.audio.sound_effects_volume}%
              </div>
              <span className="mt-2 rounded-full bg-[#161925] px-2.5 py-0.5 text-[10px] text-zinc-400">
                {settings.audio.sample_rate_hz} Hz · {settings.audio.latency_ms}{" "}
                ms
              </span>
            </div>

            <div className="space-y-2.5 rounded-xl border border-[#232636] bg-[#0C0D14] p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Output Buses
              </div>
              <div className="rounded-lg border border-[#1E2231] bg-[#131622] p-2.5">
                <div className="flex items-center justify-between text-xs font-medium text-white">
                  <span className="inline-flex items-center gap-1.5">
                    <Headphones className="h-3.5 w-3.5 text-emerald-400" />
                    Personal Output
                  </span>
                  <span className="font-mono text-zinc-300">
                    {settings.audio.personal_output_volume}%
                  </span>
                </div>
                <p className="mt-1 truncate text-[11px] text-zinc-500">
                  {settings.audio.personal_output_device}
                </p>
              </div>
              <div className="rounded-lg border border-[#1E2231] bg-[#131622] p-2.5">
                <div className="flex items-center justify-between text-xs font-medium text-white">
                  <span className="inline-flex items-center gap-1.5">
                    <Mic className="h-3.5 w-3.5 text-[#F43F5E]" />
                    Virtual Mic
                  </span>
                  <span className="font-mono text-zinc-300">
                    {settings.audio.virtual_mic_volume}%
                  </span>
                </div>
                <p className="mt-1 truncate text-[11px] text-zinc-500">
                  {settings.audio.virtual_mic_device}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Foundation Checklist & Favorites */}
        <div className="space-y-4">
          <div className="rounded-xl border border-[#212434] bg-[#11131C] p-5">
            <h3 className="text-sm font-semibold text-white">
              Desktop Foundation Health
            </h3>
            <ul className="mt-3 space-y-2.5 text-xs">
              <li className="flex items-center justify-between text-zinc-300">
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  System Tray & Close-to-Tray
                </span>
                <span className="text-emerald-400">Active</span>
              </li>
              <li className="flex items-center justify-between text-zinc-300">
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  Single-Instance Lock
                </span>
                <span className="text-emerald-400">Active</span>
              </li>
              <li className="flex items-center justify-between text-zinc-300">
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  SQLite Persistent Storage
                </span>
                <span className="text-emerald-400">WAL Ready</span>
              </li>
              <li className="flex items-center justify-between text-zinc-300">
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2
                    className={`h-4 w-4 ${
                      settings.general.launch_on_startup
                        ? "text-emerald-400"
                        : "text-zinc-500"
                    }`}
                  />
                  Windows Startup
                </span>
                <span className="text-zinc-400">
                  {settings.general.launch_on_startup ? "Enabled" : "Disabled"}
                </span>
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-[#212434] bg-[#11131C] p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">
                Pinned Favorites
              </h3>
              <button
                type="button"
                onClick={() => onNavigate("soundboard")}
                className="text-xs font-medium text-[#F43F5E] hover:underline"
              >
                View all
              </button>
            </div>
            {favorites.length === 0 ? (
              <p className="mt-3 text-xs text-zinc-500">
                Star any sound on your Soundboard to pin it here for one-click
                access.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {favorites.slice(0, 4).map((sound) => (
                  <div
                    key={sound.id}
                    className="flex items-center justify-between rounded-lg border border-[#232636] bg-[#151824] px-3 py-2 text-xs"
                  >
                    <span className="inline-flex items-center gap-2 truncate font-medium text-zinc-100">
                      <Star className="h-3.5 w-3.5 fill-[#F43F5E] text-[#F43F5E]" />
                      <span className="truncate">{sound.name}</span>
                    </span>
                    {sound.hotkey && (
                      <kbd className="rounded border border-[#2B3045] bg-[#0D0E14] px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                        {sound.hotkey}
                      </kbd>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
