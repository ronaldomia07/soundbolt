import { FolderPlus, Keyboard, LayoutGrid, Settings2 } from "lucide-react";
import type { AppRuntimeInfo, GameProfile, NavSection, SoundItem, Soundboard } from "../types/soundbolt";

interface HomeViewProps {
  runtimeInfo: AppRuntimeInfo | null;
  settings: import("../types/soundbolt").AppSettings;
  soundboards: Soundboard[];
  sounds: SoundItem[];
  activeProfile: GameProfile | undefined;
  onNavigate: (section: NavSection) => void;
  onImportLocalFiles: () => void;
}

export function HomeView({ runtimeInfo, soundboards, sounds, activeProfile, onNavigate, onImportLocalFiles }: HomeViewProps) {
  const assigned = sounds.filter((sound) => sound.hotkey || sound.mouse_button).length;
  return (
    <div className="mx-auto w-full max-w-5xl space-y-7">
      <section className="flex flex-col gap-5 border-b border-[#252833] pb-7 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#F0788F]">Soundbolt</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-white">Your soundboard.</h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-zinc-400">Play sounds instantly, organize your boards, and give every sound a shortcut.</p>
        </div>
        <button type="button" onClick={() => onNavigate("soundboard")} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#E11D48] px-4 text-sm font-medium text-white transition hover:bg-[#F43F5E]">
          <LayoutGrid className="h-4 w-4" /> Open soundboard
        </button>
      </section>

      <section className="grid gap-3 sm:grid-cols-3">
        {[
          { label: "Sounds", value: sounds.length },
          { label: "Soundboards", value: soundboards.length },
          { label: "Shortcuts assigned", value: assigned },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-[#252833] bg-[#111319] px-4 py-4">
            <p className="text-xs text-zinc-500">{item.label}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-white">{item.value}</p>
          </div>
        ))}
      </section>

      <section className="grid gap-3 md:grid-cols-2">
        <button type="button" onClick={onImportLocalFiles} className="group flex items-center gap-4 rounded-xl border border-[#252833] bg-[#111319] p-4 text-left transition hover:border-[#454958]">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#20232D] text-zinc-200"><FolderPlus className="h-5 w-5" /></span>
          <span><span className="block text-sm font-medium text-white">Add sounds</span><span className="mt-1 block text-xs text-zinc-500">Import audio files from your computer.</span></span>
        </button>
        <button type="button" onClick={() => onNavigate("keybinds")} className="group flex items-center gap-4 rounded-xl border border-[#252833] bg-[#111319] p-4 text-left transition hover:border-[#454958]">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#20232D] text-zinc-200"><Keyboard className="h-5 w-5" /></span>
          <span><span className="block text-sm font-medium text-white">Set up shortcuts</span><span className="mt-1 block text-xs text-zinc-500">Review your global keyboard and mouse bindings.</span></span>
        </button>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#252833] bg-[#111319] px-4 py-4">
        <div>
          <p className="text-sm font-medium text-white">Ready when you are</p>
          <p className="mt-1 text-xs text-zinc-500">{activeProfile?.name ?? "Default desktop"} · {runtimeInfo?.distribution_mode ?? "Desktop"} build</p>
        </div>
        <button type="button" onClick={() => onNavigate("settings")} className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-zinc-300 transition hover:bg-[#20232D] hover:text-white"><Settings2 className="h-4 w-4" /> Settings</button>
      </section>
    </div>
  );
}
