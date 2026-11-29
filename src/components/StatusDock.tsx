import { Database, Headphones, Keyboard, Mic, ShieldCheck } from "lucide-react";
import type { AppRuntimeInfo, AppSettings } from "../types/soundbolt";

interface StatusDockProps {
  settings: AppSettings;
  runtimeInfo: AppRuntimeInfo | null;
  emergencyMuted: boolean;
  onMasterVolumeChange: (val: number) => void;
}

export function StatusDock({
  settings,
  runtimeInfo,
  emergencyMuted,
  onMasterVolumeChange,
}: StatusDockProps) {
  const toggleHotkey = settings.hotkeys.toggle_window_shortcut || "Unbound";
  const allHotkeysOk =
    runtimeInfo?.hotkey_statuses.every((h) => h.registered) ?? false;

  return (
    <footer className="flex h-11 shrink-0 items-center justify-between gap-4 border-t border-[#1F2230] bg-[#0B0C12] px-6 text-[11px] text-zinc-400">
      <div className="flex items-center gap-4 overflow-x-auto">
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span
            className={`h-2 w-2 rounded-full ${
              emergencyMuted ? "bg-[#F43F5E]" : "bg-emerald-400"
            }`}
          />
          <span className="font-medium text-zinc-200">
            {emergencyMuted ? "Emergency Mute Active" : "Tray Daemon Ready"}
          </span>
        </span>

        <span className="hidden items-center gap-1.5 whitespace-nowrap sm:inline-flex">
          <Headphones className="h-3.5 w-3.5 text-zinc-400" />
          <span>
            Personal:{" "}
            <strong className="font-medium text-zinc-200">
              {settings.audio.route_to_personal ? "On" : "Off"}
            </strong>
          </span>
        </span>

        <span className="hidden items-center gap-1.5 whitespace-nowrap md:inline-flex">
          <Mic className="h-3.5 w-3.5 text-zinc-400" />
          <span>
            Virtual Mic:{" "}
            <strong className="font-medium text-zinc-200">
              {settings.audio.route_to_virtual_mic ? "On" : "Off"}
            </strong>
          </span>
        </span>

        <span className="hidden items-center gap-1.5 whitespace-nowrap lg:inline-flex">
          <Keyboard
            className={`h-3.5 w-3.5 ${
              allHotkeysOk ? "text-emerald-400" : "text-amber-400"
            }`}
          />
          <span>
            Restore:{" "}
            <kbd className="rounded border border-[#292D3F] bg-[#151824] px-1.5 py-0.5 font-mono text-[10px] text-zinc-200">
              {toggleHotkey}
            </kbd>
          </span>
        </span>

        {runtimeInfo?.single_instance_protected && (
          <span className="hidden items-center gap-1 whitespace-nowrap xl:inline-flex text-zinc-500">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500/80" />
            <span>Single-Instance</span>
          </span>
        )}
      </div>

      <div className="flex items-center gap-4">
        <div className="hidden items-center gap-2 sm:flex">
          <span className="text-[11px] text-zinc-400">Master</span>
          <input
            type="range"
            min={0}
            max={100}
            value={settings.audio.master_volume}
            onChange={(e) => onMasterVolumeChange(Number(e.target.value))}
            className="sb-slider w-24"
          />
          <span className="w-8 text-right font-mono text-[11px] text-zinc-200">
            {settings.audio.master_volume}%
          </span>
        </div>

        <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-zinc-500">
          <Database className="h-3.5 w-3.5" />
          <span>SQLite</span>
        </span>
      </div>
    </footer>
  );
}
