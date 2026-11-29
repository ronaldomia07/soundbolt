import {
  Minimize2,
  Search,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { AppRuntimeInfo, NavSection } from "../types/soundbolt";

interface TopBarProps {
  activeSection: NavSection;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  emergencyMuted: boolean;
  onToggleEmergencyMute: () => void;
  onStopAll: () => void;
  onHideToTray: () => void;
  runtimeInfo: AppRuntimeInfo | null;
}

const SECTION_META: Record<
  NavSection,
  { title: string; subtitle: string; showSearch?: boolean }
> = {
  home: {
    title: "Command Center",
    subtitle: "Desktop foundation, routing overview, and quick triggers",
  },
  soundboard: {
    title: "Soundboard",
    subtitle: "Organize boards, assign hotkeys, and manage sound tiles",
    showSearch: true,
  },
  online_library: {
    title: "Online Library",
    subtitle: "Discover and stream sounds from integrated providers",
    showSearch: true,
  },
  my_sounds: {
    title: "My Sounds",
    subtitle: "Local audio library referenced directly from disk",
    showSearch: true,
  },
  keybinds: {
    title: "Keybinds & Input",
    subtitle: "Global keyboard shortcuts, mouse side buttons, and conflicts",
  },
  game_profiles: {
    title: "Game Profiles",
    subtitle: "Process-aware soundboard, routing, and hotkey presets",
  },
  audio_mixer: {
    title: "Audio Mixer",
    subtitle: "Dual-bus routing to Personal Output and Virtual Microphone",
  },
  voice_triggers: {
    title: "Voice Triggers",
    subtitle: "Optional local speech phrase triggers (privacy-first)",
  },
  settings: {
    title: "Settings",
    subtitle: "Windows startup, tray behavior, audio, hotkeys, and storage",
  },
};

export function TopBar({
  activeSection,
  searchQuery,
  onSearchChange,
  emergencyMuted,
  onToggleEmergencyMute,
  onStopAll,
  onHideToTray,
  runtimeInfo,
}: TopBarProps) {
  const meta = SECTION_META[activeSection];

  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[#1F2230] bg-[#0B0C12]/90 px-6 backdrop-blur">
      <div className="min-w-0">
        <div className="flex items-center gap-2.5">
          <h1 className="truncate text-base font-semibold tracking-tight text-white">
            {meta.title}
          </h1>
          {runtimeInfo && (
            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                runtimeInfo.distribution_mode === "portable"
                  ? "border-amber-500/35 bg-amber-500/10 text-amber-300"
                  : "border-[#2A2E42] bg-[#151824] text-zinc-400"
              }`}
            >
              {runtimeInfo.distribution_mode} v{runtimeInfo.version}
            </span>
          )}
        </div>
        <p className="truncate text-xs text-zinc-400">{meta.subtitle}</p>
      </div>

      <div className="flex items-center gap-2.5">
        {meta.showSearch && (
          <div className="relative hidden w-64 sm:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search sounds, shortcuts..."
              className="h-9 w-full rounded-lg border border-[#232636] bg-[#13151F] pl-8 pr-3 text-xs text-zinc-100 placeholder-zinc-500 outline-none transition focus:border-[#E11D48]"
            />
          </div>
        )}

        <button
          type="button"
          onClick={onStopAll}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#272B3D] bg-[#151823] px-3 text-xs font-medium text-zinc-200 transition hover:border-zinc-500 hover:bg-[#1C2030]"
          title="Stop all active sounds"
        >
          <Square className="h-3.5 w-3.5 fill-current text-[#F43F5E]" />
          <span>Stop All</span>
        </button>

        <button
          type="button"
          onClick={onToggleEmergencyMute}
          className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition ${
            emergencyMuted
              ? "border-[#E11D48] bg-[#E11D48] text-white shadow-[0_0_16px_rgba(225,29,72,0.35)]"
              : "border-[#272B3D] bg-[#151823] text-zinc-200 hover:border-[#E11D48]/60"
          }`}
          title="Emergency Mute (synced with system tray)"
        >
          {emergencyMuted ? (
            <VolumeX className="h-3.5 w-3.5" />
          ) : (
            <Volume2 className="h-3.5 w-3.5 text-[#F43F5E]" />
          )}
          <span>{emergencyMuted ? "Muted" : "Mute"}</span>
        </button>

        <button
          type="button"
          onClick={onHideToTray}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#232636] bg-[#12141D] px-3 text-xs font-medium text-zinc-300 transition hover:border-zinc-500 hover:text-white"
          title="Minimize Soundbolt to system tray"
        >
          <Minimize2 className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Tray</span>
        </button>
      </div>
    </header>
  );
}
