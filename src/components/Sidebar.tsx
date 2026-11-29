import {
  AudioLines,
  ChevronLeft,
  ChevronRight,
  FolderHeart,
  Gamepad2,
  Globe,
  Home,
  Keyboard,
  LayoutGrid,
  Mic,
  Settings,
  Zap,
} from "lucide-react";
import type { GameProfile, NavSection } from "../types/soundbolt";

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  activeProfile: GameProfile | undefined;
  soundCount: number;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof Home;
  badge?: string;
}> = [
  { id: "home", label: "Home", icon: Home },
  { id: "soundboard", label: "Soundboard", icon: LayoutGrid },
  { id: "online_library", label: "Online Library", icon: Globe },
  { id: "my_sounds", label: "My Sounds", icon: FolderHeart },
  { id: "keybinds", label: "Keybinds", icon: Keyboard },
  { id: "game_profiles", label: "Game Profiles", icon: Gamepad2 },
  { id: "audio_mixer", label: "Audio Mixer", icon: AudioLines },
  { id: "voice_triggers", label: "Voice Triggers", icon: Mic },
  { id: "settings", label: "Settings", icon: Settings },
];

export function Sidebar({
  activeSection,
  onSelectSection,
  collapsed,
  onToggleCollapse,
  activeProfile,
  soundCount,
}: SidebarProps) {
  return (
    <aside
      className={`flex flex-col border-r border-[#1F2230] bg-[#0C0D13] transition-all duration-200 ${
        collapsed ? "w-[74px]" : "w-[236px]"
      }`}
    >
      {/* Brand Header */}
      <div className="flex h-16 items-center justify-between border-b border-[#1F2230] px-4">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E11D48]/50 bg-gradient-to-br from-[#E11D48] to-[#9F1239] shadow-[0_0_18px_rgba(225,29,72,0.3)]">
            <Zap className="h-5 w-5 text-white" strokeWidth={2.4} />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold tracking-[0.14em] text-white">
                  SOUNDBOLT
                </span>
              </div>
              <p className="truncate text-[11px] text-zinc-400">
                Your sounds. Your game.
              </p>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-[#191C28] hover:text-white"
        >
          {collapsed ? (
            <ChevronRight className="h-4 w-4" />
          ) : (
            <ChevronLeft className="h-4 w-4" />
          )}
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-3">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              title={collapsed ? item.label : undefined}
              className={`group relative flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[13px] font-medium transition-all duration-150 ${
                isActive
                  ? "bg-[#E11D48]/14 text-white shadow-[inset_0_0_0_1px_rgba(225,29,72,0.35)]"
                  : "text-zinc-400 hover:bg-[#151823] hover:text-zinc-100"
              }`}
            >
              {isActive && (
                <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#F43F5E]" />
              )}
              <Icon
                className={`h-[18px] w-[18px] shrink-0 transition-colors ${
                  isActive
                    ? "text-[#F43F5E]"
                    : "text-zinc-400 group-hover:text-zinc-200"
                }`}
              />
              {!collapsed && (
                <span className="flex-1 truncate">{item.label}</span>
              )}
              {!collapsed && item.id === "my_sounds" && soundCount > 0 && (
                <span className="rounded-md bg-[#1D2030] px-1.5 py-0.5 font-mono text-[11px] text-zinc-300">
                  {soundCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Active Profile Card */}
      <div className="border-t border-[#1F2230] p-3">
        {collapsed ? (
          <button
            type="button"
            onClick={() => onSelectSection("game_profiles")}
            title={`Active Profile: ${activeProfile?.name ?? "Default Desktop"}`}
            className="flex h-10 w-full items-center justify-center rounded-lg border border-[#25293A] bg-[#131620] text-[#F43F5E] transition hover:border-[#E11D48]/50"
          >
            <Gamepad2 className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onSelectSection("game_profiles")}
            className="w-full rounded-lg border border-[#232636] bg-[#13151F] p-2.5 text-left transition hover:border-[#E11D48]/45 hover:bg-[#171A27]"
          >
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              <span>Active Profile</span>
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Live
              </span>
            </div>
            <div className="mt-1 flex items-center gap-2">
              <Gamepad2 className="h-4 w-4 shrink-0 text-[#F43F5E]" />
              <span className="truncate text-xs font-semibold text-zinc-100">
                {activeProfile?.name ?? "Default Desktop"}
              </span>
            </div>
            <p className="mt-0.5 truncate font-mono text-[10px] text-zinc-500">
              {activeProfile?.executable_name ?? "explorer.exe"}
            </p>
          </button>
        )}
      </div>
    </aside>
  );
}
