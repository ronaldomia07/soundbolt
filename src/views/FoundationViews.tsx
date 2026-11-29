import { useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  FolderPlus,
  Gamepad2,
  Globe,
  Headphones,
  Keyboard,
  Mic,
  MousePointerClick,
  ShieldAlert,
  Sliders,
  Trash2,
} from "lucide-react";
import type {
  AppRuntimeInfo,
  AppSettings,
  AudioDevice,
  GameProfile,
  SoundItem,
  Soundboard,
  NewGameProfileInput,
  EditWavInput,
} from "../types/soundbolt";

export function OnlineLibraryView({
  settings,
  onImportLocalFiles,
}: {
  settings: AppSettings;
  onImportLocalFiles: () => void;
}) {
  const [query, setQuery] = useState("");
  const term = query.trim();
  const encoded = encodeURIComponent(term);
  const providers = [
    {
      id: "myinstants",
      name: "Myinstants",
      enabled: settings.online_libraries.myinstants_enabled,
      description: "Browse the official sound-button catalogue. API access requires approval and attribution; Soundbolt does not scrape or bulk-index this site.",
      href: term ? `https://www.myinstants.com/en/search/?name=${encoded}` : "https://www.myinstants.com/",
      action: "Search Myinstants",
      access: "Official website search",
      attribution: "Powered by Myinstants attribution is required for an authorized API integration.",
    },
    {
      id: "voicy",
      name: "Voicy",
      enabled: settings.online_libraries.voicy_enabled,
      description: "Browse Voicy's sound library. In-app API search requires a key issued by Voicy; request one from support@voicy.network.",
      href: "https://www.voicy.network/",
      action: "Open Voicy",
      access: "API key required",
      attribution: "API key is sent only to Voicy's API when an authorized adapter is configured.",
    },
    {
      id: "soundboards101",
      name: "101Soundboards",
      enabled: settings.online_libraries.soundboards101_enabled,
      description: "Explore sounds and soundboards on the official site. Its documented public interfaces include an MCP search service and a limited TTS API, not a general public sound-download API.",
      href: "https://www.101soundboards.com/",
      action: "Open 101Soundboards",
      access: "Official website / MCP search",
      attribution: "Use the source page and respect its download and content terms.",
    },
  ];

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[#232636] bg-[#11131C] p-6">
        <div className="flex items-start gap-3">
          <Globe className="mt-0.5 h-5 w-5 text-[#F43F5E]" />
          <div>
            <h2 className="text-base font-semibold text-white">Online Sound Libraries</h2>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              Search provider catalogues on their official websites. Download sounds using each provider's own controls, then import the downloaded audio into Soundbolt. Direct in-app API search and download are enabled only where the provider grants API access.
            </p>
          </div>
        </div>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && term) {
                window.open(`https://www.myinstants.com/en/search/?name=${encoded}`, "_blank", "noopener,noreferrer");
              }
            }}
            placeholder="Search sound effects, memes, reactions..."
            className="h-10 min-w-0 flex-1 rounded-lg border border-[#303449] bg-[#0D0E15] px-3 text-xs text-white outline-none focus:border-[#E11D48]"
          />
          <button
            type="button"
            onClick={onImportLocalFiles}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#E11D48] px-4 text-xs font-semibold text-white hover:bg-[#F43F5E]"
          >
            <FolderPlus className="h-4 w-4" /> Import downloaded sounds
          </button>
        </div>
        {term && (
          <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
            <a href={`https://www.myinstants.com/en/search/?name=${encoded}`} target="_blank" rel="noreferrer" className="rounded-lg border border-[#34384C] px-3 py-2 text-zinc-200 hover:border-[#E11D48]">Search Myinstants for "{term}"</a>
            <a href={`https://www.google.com/search?q=site%3Avoicy.network+${encoded}`} target="_blank" rel="noreferrer" className="rounded-lg border border-[#34384C] px-3 py-2 text-zinc-200 hover:border-[#E11D48]">Find on Voicy</a>
            <a href={`https://www.google.com/search?q=site%3A101soundboards.com+${encoded}`} target="_blank" rel="noreferrer" className="rounded-lg border border-[#34384C] px-3 py-2 text-zinc-200 hover:border-[#E11D48]">Find on 101Soundboards</a>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {providers.map((provider) => (
          <div key={provider.id} className="flex flex-col rounded-xl border border-[#212434] bg-[#11131C] p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-white">{provider.name}</h3>
              <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${provider.enabled ? "bg-emerald-500/15 text-emerald-300" : "bg-zinc-800 text-zinc-400"}`}>
                {provider.enabled ? "Enabled" : "Disabled"}
              </span>
            </div>
            <p className="mt-3 flex-1 text-xs leading-relaxed text-zinc-400">{provider.description}</p>
            <div className="mt-4 rounded-lg border border-[#24283A] bg-[#0D0E15] p-3">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500">Access</div>
              <div className="mt-1 text-xs font-medium text-zinc-200">{provider.access}</div>
            </div>
            <a href={provider.href} target="_blank" rel="noreferrer" className="mt-4 inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-[#34384C] text-xs font-semibold text-zinc-100 hover:border-[#E11D48] hover:text-white">
              {provider.action} <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <p className="mt-2 text-[10px] leading-relaxed text-zinc-500">{provider.attribution}</p>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-[#252A3D] bg-[#10121B] p-4">
        <div className="text-xs font-semibold text-zinc-200">Import workflow</div>
        <ol className="mt-2 list-decimal space-y-1 pl-4 text-[11px] text-zinc-400">
          <li>Search and preview a sound on the provider's official website.</li>
          <li>Use the provider's own download action where available and permitted.</li>
          <li>Choose "Import downloaded sounds" and select the saved MP3, WAV, OGG, FLAC or M4A files.</li>
          <li>Assign the imported sounds to a soundboard and configure their shortcuts.</li>
        </ol>
        <p className="mt-3 text-[10px] text-zinc-500">Provider search pages open in your default browser. Soundbolt does not copy protected audio from provider pages or bypass account, API, or download restrictions.</p>
      </div>
    </div>
  );
}

export function MySoundsView({
  sounds,
  searchQuery,
  onImportLocalFiles,
  onDeleteSound,
  onEditWav,
}: {
  sounds: SoundItem[];
  searchQuery: string;
  onImportLocalFiles: () => void;
  onDeleteSound: (id: string) => Promise<void>;
  onEditWav: (sound: SoundItem, input: Omit<EditWavInput, "source_path">) => Promise<void>;
}) {
  const [editing, setEditing] = useState<SoundItem | null>(null);
  const [trimStart, setTrimStart] = useState("0");
  const [trimEnd, setTrimEnd] = useState("");
  const [fadeIn, setFadeIn] = useState("0");
  const [fadeOut, setFadeOut] = useState("0");
  const [normalize, setNormalize] = useState(true);
  const [speedRatio, setSpeedRatio] = useState("1");
  const [gainDb, setGainDb] = useState("0");
  const [removeSilence, setRemoveSilence] = useState(false);
  const [silenceThreshold, setSilenceThreshold] = useState("-50");
  const q = searchQuery.trim().toLowerCase();
  const filtered = sounds.filter(
    (s) =>
      !q ||
      s.name.toLowerCase().includes(q) ||
      (s.file_path?.toLowerCase().includes(q) ?? false),
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#212434] bg-[#11131C] p-5">
        <div>
          <h2 className="text-sm font-semibold text-white">
            Local Audio Library ({sounds.length})
          </h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            Supports MP3, WAV, OGG, FLAC, and M4A referenced directly in place.
          </p>
        </div>
        <button
          type="button"
          onClick={onImportLocalFiles}
          className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#E11D48] px-4 text-xs font-semibold text-white hover:bg-[#F43F5E]"
        >
          <FolderPlus className="h-4 w-4" />
          <span>Import Local Files</span>
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#272B3D] bg-[#10121B] p-12 text-center text-xs text-zinc-400">
          No local audio files imported yet. Click &ldquo;Import Local
          Files&rdquo; to reference audio from disk.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#212434] bg-[#11131C]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#1E2231] bg-[#0D0E15] text-[11px] uppercase tracking-wider text-zinc-400">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Format</th>
                <th className="px-4 py-3">File Path</th>
                <th className="px-4 py-3">Hotkey</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1A1D2B]">
              {filtered.map((s) => (
                <tr key={s.id} className="hover:bg-[#151825]">
                  <td className="px-4 py-3 font-medium text-white">{s.name}</td>
                  <td className="px-4 py-3 text-zinc-400">{s.source_label}</td>
                  <td className="max-w-xs truncate px-4 py-3 font-mono text-[11px] text-zinc-500">
                    {s.file_path ?? "—"}
                  </td>
                  <td className="px-4 py-3 font-mono text-zinc-300">
                    {s.hotkey ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      {s.file_path?.toLowerCase().endsWith(".wav") && <button type="button" onClick={() => { setEditing(s); setTrimStart("0"); setTrimEnd(""); setFadeIn("0"); setFadeOut("0"); setNormalize(true); }} className="rounded border border-[#303449] px-2 py-1 text-[10px] text-zinc-300 hover:border-[#E11D48]">Edit WAV</button>}
                      <button type="button" onClick={() => onDeleteSound(s.id)} className="rounded p-1 text-zinc-500 hover:text-rose-400">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg space-y-4 rounded-2xl border border-[#303449] bg-[#11131C] p-5 shadow-2xl">
            <div><h3 className="text-sm font-semibold text-white">Non-destructive WAV Editor</h3><p className="mt-1 text-xs text-zinc-400">Original file stays untouched. Save a separate edited WAV.</p></div>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-zinc-400">Trim start (ms)<input type="number" min="0" value={trimStart} onChange={e => setTrimStart(e.target.value)} className="mt-1 w-full rounded-lg border border-[#303449] bg-[#0D0E15] px-3 py-2 text-white" /></label>
              <label className="text-xs text-zinc-400">Trim end (ms, blank = end)<input type="number" min="1" value={trimEnd} onChange={e => setTrimEnd(e.target.value)} className="mt-1 w-full rounded-lg border border-[#303449] bg-[#0D0E15] px-3 py-2 text-white" /></label>
              <label className="text-xs text-zinc-400">Fade in (ms)<input type="number" min="0" value={fadeIn} onChange={e => setFadeIn(e.target.value)} className="mt-1 w-full rounded-lg border border-[#303449] bg-[#0D0E15] px-3 py-2 text-white" /></label>
              <label className="text-xs text-zinc-400">Fade out (ms)<input type="number" min="0" value={fadeOut} onChange={e => setFadeOut(e.target.value)} className="mt-1 w-full rounded-lg border border-[#303449] bg-[#0D0E15] px-3 py-2 text-white" /></label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-zinc-400">Speed / pitch (linked, 0.5–2.0x)<input type="number" min="0.5" max="2" step="0.05" value={speedRatio} onChange={e => setSpeedRatio(e.target.value)} className="mt-1 w-full rounded-lg border border-[#303449] bg-[#0D0E15] px-3 py-2 text-white" /></label>
              <label className="text-xs text-zinc-400">Gain (dB)<input type="number" min="-24" max="12" step="1" value={gainDb} onChange={e => setGainDb(e.target.value)} className="mt-1 w-full rounded-lg border border-[#303449] bg-[#0D0E15] px-3 py-2 text-white" /></label>
            </div>
            <label className="flex items-center gap-2 text-xs text-zinc-300"><input type="checkbox" checked={removeSilence} onChange={e => setRemoveSilence(e.target.checked)} /> Remove silent frames</label>
            {removeSilence && <label className="text-xs text-zinc-400">Silence threshold (dB)<input type="number" min="-80" max="-10" value={silenceThreshold} onChange={e => setSilenceThreshold(e.target.value)} className="mt-1 w-full rounded-lg border border-[#303449] bg-[#0D0E15] px-3 py-2 text-white" /></label>}
            <label className="flex items-center gap-2 text-xs text-zinc-300"><input type="checkbox" checked={normalize} onChange={e => setNormalize(e.target.checked)} /> Normalize peak volume</label>
            <p className="text-[10px] text-zinc-500">Supported: 16-bit PCM WAV. Speed and pitch are linked in this lightweight editor; independent pitch shifting and non-WAV editing are not available yet.</p>
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setEditing(null)} className="rounded-lg border border-[#303449] px-4 py-2 text-xs text-zinc-300">Cancel</button><button type="button" onClick={async () => { await onEditWav(editing, { trim_start_ms: Math.max(0, Number(trimStart)||0), trim_end_ms: trimEnd.trim() ? Math.max(1, Number(trimEnd)) : null, fade_in_ms: Math.max(0, Number(fadeIn)||0), fade_out_ms: Math.max(0, Number(fadeOut)||0), normalize, speed_ratio: Math.min(2,Math.max(0.5,Number(speedRatio)||1)), gain_db: Math.min(12,Math.max(-24,Number(gainDb)||0)), remove_silence: removeSilence, silence_threshold_db: Math.min(-10,Math.max(-80,Number(silenceThreshold)||-50)) }); setEditing(null); }} className="rounded-lg bg-[#E11D48] px-4 py-2 text-xs font-semibold text-white">Save Edited Copy</button></div>
          </div>
        </div>
      )}
    </div>
  );
}

export function KeybindsView({
  runtimeInfo,
  sounds,
}: {
  runtimeInfo: AppRuntimeInfo | null;
  sounds: SoundItem[];
}) {
  const boundSounds = sounds.filter((s) => s.hotkey || s.mouse_button);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#212434] bg-[#11131C] p-5">
        <h2 className="text-sm font-semibold text-white">
          Global System Shortcuts
        </h2>
        <p className="mt-0.5 text-xs text-zinc-400">
          Live registration status reported by the Windows Tauri global shortcut
          service.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          {(runtimeInfo?.hotkey_statuses ?? []).map((hk) => (
            <div
              key={hk.action}
              className="rounded-xl border border-[#222638] bg-[#0D0E15] p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold capitalize text-white">
                  {hk.action.replace("_", " ")}
                </span>
                {hk.registered ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                ) : (
                  <ShieldAlert className="h-4 w-4 text-amber-400" />
                )}
              </div>
              <div className="mt-2">
                <kbd className="rounded border border-[#2C3147] bg-[#151824] px-2 py-1 font-mono text-xs text-zinc-100">
                  {hk.shortcut}
                </kbd>
              </div>
              {hk.error && (
                <p className="mt-2 text-[11px] text-amber-300">{hk.error}</p>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-[#212434] bg-[#11131C] p-5">
        <h3 className="text-sm font-semibold text-white">
          Sound & Mouse Bindings ({boundSounds.length})
        </h3>
        {boundSounds.length === 0 ? (
          <p className="mt-3 text-xs text-zinc-400">
            Assign keyboard or mouse side-button shortcuts directly on any sound
            tile in the Soundboard view.
          </p>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {boundSounds.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between rounded-lg border border-[#222638] bg-[#0D0E15] px-3.5 py-2.5 text-xs"
              >
                <span className="font-medium text-white">{s.name}</span>
                <div className="flex items-center gap-2">
                  {s.hotkey && (
                    <span className="inline-flex items-center gap-1 rounded bg-[#161926] px-2 py-0.5 font-mono text-[11px] text-zinc-200">
                      <Keyboard className="h-3 w-3 text-[#F43F5E]" />
                      {s.hotkey}
                    </span>
                  )}
                  {s.mouse_button && (
                    <span className="inline-flex items-center gap-1 rounded bg-[#161926] px-2 py-0.5 font-mono text-[11px] text-zinc-200">
                      <MousePointerClick className="h-3 w-3 text-sky-400" />
                      {s.mouse_button}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function GameProfilesView({
  profiles,
  soundboards,
  onActivateProfile,
  onCreateProfile,
  onDeleteProfile,
}: {
  profiles: GameProfile[];
  soundboards: Soundboard[];
  onActivateProfile: (id: string) => Promise<void>;
  onCreateProfile: (input: NewGameProfileInput) => Promise<void>;
  onDeleteProfile: (id: string) => Promise<void>;
}) {
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [executable, setExecutable] = useState("");
  const [boardId, setBoardId] = useState(soundboards[0]?.id ?? "board-main");
  const [personalAudioEnabled, setPersonalAudioEnabled] = useState(true);
  const [virtualMicEnabled, setVirtualMicEnabled] = useState(false);
  async function submitProfile() {
    if (!name.trim() || !executable.trim() || (!personalAudioEnabled && !virtualMicEnabled)) return;
    await onCreateProfile({ name: name.trim(), executable_name: executable.trim().toLowerCase().endsWith(".exe") ? executable.trim() : executable.trim()+".exe", board_id: boardId, virtual_mic_enabled: virtualMicEnabled, personal_audio_enabled: personalAudioEnabled, voice_triggers_enabled: false });
    setName(""); setExecutable(""); setPersonalAudioEnabled(true); setVirtualMicEnabled(false); setShowCreate(false);
  }
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button type="button" onClick={() => setShowCreate(v => !v)} className="rounded-lg bg-[#E11D48] px-4 py-2 text-xs font-semibold text-white">Add Game Profile</button>
      </div>
      {showCreate && <div className="grid gap-3 rounded-xl border border-[#292D40] bg-[#11131C] p-4 md:grid-cols-3">
        <input value={name} onChange={e => setName(e.target.value)} placeholder="Profile name (e.g. Valorant)" className="rounded-lg border border-[#303449] bg-[#0D0E15] px-3 py-2 text-xs text-white" />
        <input value={executable} onChange={e => setExecutable(e.target.value)} placeholder="Game executable (e.g. VALORANT-Win64-Shipping.exe)" className="rounded-lg border border-[#303449] bg-[#0D0E15] px-3 py-2 text-xs text-white" />
        <select value={boardId} onChange={e => setBoardId(e.target.value)} className="rounded-lg border border-[#303449] bg-[#0D0E15] px-3 py-2 text-xs text-white">{soundboards.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
        <label className="flex items-center gap-2 rounded-lg border border-[#303449] bg-[#0D0E15] px-3 py-2 text-xs text-zinc-300"><input type="checkbox" checked={personalAudioEnabled} onChange={e => setPersonalAudioEnabled(e.target.checked)} /> Personal output</label>
        <label className="flex items-center gap-2 rounded-lg border border-[#303449] bg-[#0D0E15] px-3 py-2 text-xs text-zinc-300"><input type="checkbox" checked={virtualMicEnabled} onChange={e => setVirtualMicEnabled(e.target.checked)} /> Virtual microphone</label>
        <button type="button" disabled={!personalAudioEnabled && !virtualMicEnabled} onClick={submitProfile} className="rounded-lg bg-[#E11D48] px-4 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40 md:col-span-3">Save Game Profile</button>
      </div>}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {profiles.map((profile) => {
        const board = soundboards.find((b) => b.id === profile.board_id);
        return (
          <div
            key={profile.id}
            className={`flex flex-col justify-between rounded-xl border p-5 transition ${
              profile.is_active
                ? "border-[#E11D48] bg-[#141622] shadow-[0_0_24px_rgba(225,29,72,0.16)]"
                : "border-[#212434] bg-[#11131C]"
            }`}
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-white">
                  <Gamepad2 className="h-4 w-4 text-[#F43F5E]" />
                  {profile.name}
                </span>
                {profile.is_active && (
                  <span className="rounded-full bg-[#E11D48] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                    Active
                  </span>
                )}
              </div>
              <p className="mt-1 font-mono text-[11px] text-zinc-400">
                {profile.executable_name}
              </p>

              <div className="mt-4 space-y-1.5 text-xs text-zinc-300">
                <div>
                  Board:{" "}
                  <strong className="text-white">
                    {board?.name ?? profile.board_id}
                  </strong>
                </div>
                <div>
                  Personal Audio:{" "}
                  <span className="text-zinc-400">
                    {profile.personal_audio_enabled ? "Enabled" : "Disabled"}
                  </span>
                </div>
                <div>
                  Virtual Mic:{" "}
                  <span className="text-zinc-400">
                    {profile.virtual_mic_enabled ? "Enabled" : "Disabled"}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-5 flex gap-2">
            <button
              type="button"
              disabled={profile.is_active}
              onClick={() => onActivateProfile(profile.id)}
              className={`h-9 flex-1 rounded-lg text-xs font-semibold transition ${
                profile.is_active
                  ? "cursor-default border border-[#E11D48]/30 bg-[#E11D48]/12 text-[#FB7185]"
                  : "bg-[#1C2030] text-zinc-100 hover:bg-[#E11D48] hover:text-white"
              }`}
            >
              {profile.is_active ? "Currently Active" : "Activate Profile"}
            </button>
            {profile.id !== "profile-default" && <button type="button" onClick={() => onDeleteProfile(profile.id)} className="h-9 rounded-lg border border-rose-500/30 px-3 text-xs text-rose-300 hover:bg-rose-500/10">Delete</button>}
            </div>
          </div>
        );
      })}
      </div>
    </div>
  );
}

export function AudioMixerView({
  settings,
  audioDevices,
  onSaveSettings,
}: {
  settings: AppSettings;
  audioDevices: AudioDevice[];
  onSaveSettings: (next: AppSettings) => Promise<void>;
}) {
  const outputDevices = audioDevices.filter((device) => device.direction === "output");
  const inputDevices = audioDevices.filter((device) => device.direction === "input");
  const faders = [
    {
      label: "Master Volume",
      value: settings.audio.master_volume,
      icon: Sliders,
      onChange: (val: number) =>
        onSaveSettings({
          ...settings,
          audio: { ...settings.audio, master_volume: val },
        }),
    },
    {
      label: "Sound Effects Bus",
      value: settings.audio.sound_effects_volume,
      icon: Sliders,
      onChange: (val: number) =>
        onSaveSettings({
          ...settings,
          audio: { ...settings.audio, sound_effects_volume: val },
        }),
    },
    {
      label: "Personal Output",
      value: settings.audio.personal_output_volume,
      icon: Headphones,
      onChange: (val: number) =>
        onSaveSettings({
          ...settings,
          audio: { ...settings.audio, personal_output_volume: val },
        }),
    },
    {
      label: "Virtual Mic Output",
      value: settings.audio.virtual_mic_volume,
      icon: Mic,
      onChange: (val: number) =>
        onSaveSettings({
          ...settings,
          audio: { ...settings.audio, virtual_mic_volume: val },
        }),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#212434] bg-[#11131C] p-5">
        <h2 className="text-sm font-semibold text-white">
          Mixer Buses & Gain Staging
        </h2>
        <p className="mt-0.5 text-xs text-zinc-400">
          Sound effects can be routed independently to a personal playback device
          and a compatible virtual-microphone playback endpoint. The mixer runs
          in the native audio worker, independently of the dashboard.
        </p>

        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
          <label className="space-y-1 text-xs text-zinc-300">
            Personal playback device
            <select value={settings.audio.personal_output_device} onChange={(e) => onSaveSettings({ ...settings, audio: { ...settings.audio, personal_output_device: e.target.value } })} className="w-full rounded-lg border border-[#303449] bg-[#0D0E15] px-3 py-2 text-white">
              <option value="Default Windows Playback Device">Default Windows Playback Device</option>
              {outputDevices.map((device) => <option key={device.name} value={device.name}>{device.name}{device.is_default ? " (Default)" : ""}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-xs text-zinc-300">
            Virtual microphone playback endpoint
            <select value={settings.audio.virtual_mic_device} onChange={(e) => onSaveSettings({ ...settings, audio: { ...settings.audio, virtual_mic_device: e.target.value } })} className="w-full rounded-lg border border-[#303449] bg-[#0D0E15] px-3 py-2 text-white">
              {!outputDevices.some((device) => device.name === settings.audio.virtual_mic_device) && <option value={settings.audio.virtual_mic_device}>{settings.audio.virtual_mic_device} (not detected)</option>}
              {outputDevices.map((device) => <option key={device.name} value={device.name}>{device.name}</option>)}
            </select>
          </label>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          <label className="space-y-1 text-xs text-zinc-300">
            Microphone input device
            <select value={settings.microphone.input_device} onChange={(e) => onSaveSettings({ ...settings, microphone: { ...settings.microphone, input_device: e.target.value } })} className="w-full rounded-lg border border-[#303449] bg-[#0D0E15] px-3 py-2 text-white">
              {!inputDevices.some((device) => device.name === settings.microphone.input_device) && <option value={settings.microphone.input_device}>{settings.microphone.input_device} (not detected)</option>}
              {inputDevices.map((device) => <option key={device.name} value={device.name}>{device.name}{device.is_default ? " (Default)" : ""}</option>)}
            </select>
          </label>
          <div className="flex flex-col justify-end gap-2 rounded-lg border border-[#222638] bg-[#0D0E15] p-3">
            <label className="inline-flex items-center gap-2 text-xs text-zinc-200">
              <input type="checkbox" checked={settings.microphone.passthrough_enabled} onChange={(e) => onSaveSettings({ ...settings, microphone: { ...settings.microphone, passthrough_enabled: e.target.checked } })} />
              Mix real microphone into virtual microphone output
            </label>
            <p className="text-[10px] text-zinc-500">Requires virtual microphone routing and a compatible virtual playback device.</p>
          </div>
        </div>
        <div className="mt-3 max-w-sm rounded-lg border border-[#222638] bg-[#0D0E15] p-3">
          <div className="flex items-center justify-between text-xs text-zinc-200"><span>Real microphone level</span><span className="font-mono text-[#FB7185]">{settings.microphone.real_mic_volume}%</span></div>
          <input type="range" min={0} max={100} value={settings.microphone.real_mic_volume} onChange={(e) => onSaveSettings({ ...settings, microphone: { ...settings.microphone, real_mic_volume: Number(e.target.value) } })} className="sb-slider mt-3 w-full" />
        </div>
        <div className="mt-3 max-w-sm rounded-lg border border-[#222638] bg-[#0D0E15] p-3">
          <label className="inline-flex items-center gap-2 text-xs text-zinc-200"><input type="checkbox" checked={settings.microphone.noise_gate_enabled} onChange={(e) => onSaveSettings({ ...settings, microphone: { ...settings.microphone, noise_gate_enabled: e.target.checked } })} /> Enable microphone noise gate</label>
          <div className="mt-3 flex items-center justify-between text-xs text-zinc-400"><span>Gate threshold</span><span className="font-mono text-[#FB7185]">{settings.microphone.noise_gate_threshold_db} dB</span></div>
          <input type="range" min={-60} max={-30} value={settings.microphone.noise_gate_threshold_db} onChange={(e) => onSaveSettings({ ...settings, microphone: { ...settings.microphone, noise_gate_threshold_db: Number(e.target.value) } })} className="sb-slider mt-2 w-full" />
        </div>
        <div className="mt-4 flex flex-wrap gap-5 text-xs text-zinc-300">
          <label className="inline-flex items-center gap-2"><input type="checkbox" checked={settings.audio.route_to_personal} onChange={(e) => onSaveSettings({ ...settings, audio: { ...settings.audio, route_to_personal: e.target.checked } })} /> Route to headphones / speakers</label>
          <label className="inline-flex items-center gap-2"><input type="checkbox" checked={settings.audio.route_to_virtual_mic} onChange={(e) => onSaveSettings({ ...settings, audio: { ...settings.audio, route_to_virtual_mic: e.target.checked } })} /> Route to virtual microphone</label>
        </div>
        <p className="mt-3 text-[11px] text-zinc-500">Virtual microphone routing sends sound effects to a playback endpoint such as VB-CABLE Input. Install a compatible virtual audio driver separately and select its playback endpoint. When enabled, Soundbolt can also capture the selected real microphone and mix it into that virtual output. This is passthrough, not voice-command recognition.</p>
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
          {faders.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.label}
                className="rounded-xl border border-[#222638] bg-[#0D0E15] p-4"
              >
                <div className="flex items-center justify-between text-xs font-semibold text-zinc-200">
                  <span className="inline-flex items-center gap-1.5">
                    <Icon className="h-3.5 w-3.5 text-[#F43F5E]" />
                    {f.label}
                  </span>
                  <span className="font-mono text-[#FB7185]">{f.value}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={f.value}
                  onChange={(e) => f.onChange(Number(e.target.value))}
                  className="sb-slider mt-4 w-full"
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function VoiceTriggersView({
  settings,
  onSaveSettings,
}: {
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => Promise<void>;
}) {
  return (
    <div className="space-y-4 rounded-xl border border-[#212434] bg-[#11131C] p-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-white">
            Local Voice Activation
          </h2>
          <p className="mt-1 text-xs text-zinc-400">
            Local speech recognition and phrase-to-sound matching are not implemented. Microphone capture is available for virtual-mic passthrough, but it does not listen for voice commands. These controls are saved preferences only.
          </p>
        </div>
        <span className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-200">
          Not available yet
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
        <div className="rounded-xl border border-[#222638] bg-[#0D0E15] p-4">
          <div className="flex justify-between text-xs font-semibold text-zinc-200">
            <span>Confidence Threshold</span>
            <span className="font-mono text-[#FB7185]">
              {Math.round(settings.voice_triggers.confidence_threshold * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={50}
            max={95}
            value={Math.round(
              settings.voice_triggers.confidence_threshold * 100,
            )}
            onChange={(e) =>
              onSaveSettings({
                ...settings,
                voice_triggers: {
                  ...settings.voice_triggers,
                  confidence_threshold: Number(e.target.value) / 100,
                },
              })
            }
            className="sb-slider mt-3 w-full"
          />
        </div>

        <div className="rounded-xl border border-[#222638] bg-[#0D0E15] p-4">
          <div className="flex justify-between text-xs font-semibold text-zinc-200">
            <span>Activation Cooldown</span>
            <span className="font-mono text-[#FB7185]">
              {settings.voice_triggers.cooldown_ms} ms
            </span>
          </div>
          <input
            type="range"
            min={250}
            max={5000}
            step={250}
            value={settings.voice_triggers.cooldown_ms}
            onChange={(e) =>
              onSaveSettings({
                ...settings,
                voice_triggers: {
                  ...settings.voice_triggers,
                  cooldown_ms: Number(e.target.value),
                },
              })
            }
            className="sb-slider mt-3 w-full"
          />
        </div>
      </div>
    </div>
  );
}
