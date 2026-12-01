import { useMemo, useState } from "react";
import {
  FolderPlus,
  Keyboard,
  MousePointerClick,
  Play,
  Plus,
  Square,
  Star,
  Trash2,
  Volume2,
  Zap,
} from "lucide-react";
import type {
  PlaybackMode,
  SoundItem,
  Soundboard,
  UpdateSoundInput,
} from "../types/soundbolt";

interface SoundboardViewProps {
  soundboards: Soundboard[];
  activeBoardId: string;
  onSelectBoard: (boardId: string) => void;
  onCreateBoard: (name: string, description: string) => Promise<void>;
  sounds: SoundItem[];
  searchQuery: string;
  compactMode: boolean;
  showShortcutBadges: boolean;
  onImportLocalFiles: () => void;
  onUpdateSound: (patch: UpdateSoundInput) => Promise<void>;
  onDeleteSound: (id: string) => Promise<void>;
  onTriggerPreviewNotice: (sound: SoundItem) => void;
  onStopSound: (id: string) => Promise<void>;
}

const PLAYBACK_MODES: Array<{ value: PlaybackMode; label: string }> = [
  { value: "tap", label: "Tap" },
  { value: "hold", label: "Hold" },
  { value: "toggle", label: "Toggle" },
  { value: "loop", label: "Loop" },
  { value: "queue", label: "Queue" },
];

export function SoundboardView({
  soundboards,
  activeBoardId,
  onSelectBoard,
  onCreateBoard,
  sounds,
  searchQuery,
  compactMode,
  showShortcutBadges,
  onImportLocalFiles,
  onUpdateSound,
  onDeleteSound,
  onTriggerPreviewNotice,
  onStopSound,
}: SoundboardViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [showNewBoardForm, setShowNewBoardForm] = useState(false);
  const [newBoardName, setNewBoardName] = useState("");
  const [newBoardDesc, setNewBoardDesc] = useState("");
  const [editingSoundId, setEditingSoundId] = useState<string | null>(null);
  const [activeTileId, setActiveTileId] = useState<string | null>(null);
  const [capturingHotkeyId, setCapturingHotkeyId] = useState<string | null>(null);

  const boardSounds = useMemo(
    () => sounds.filter((s) => s.board_id === activeBoardId),
    [sounds, activeBoardId],
  );

  const categories = useMemo(() => {
    const set = new Set<string>(["All"]);
    boardSounds.forEach((s) => {
      if (s.category.trim()) set.add(s.category);
    });
    return Array.from(set);
  }, [boardSounds]);

  const filteredSounds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return boardSounds.filter((s) => {
      if (favoritesOnly && !s.is_favorite) return false;
      if (selectedCategory !== "All" && s.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        (s.hotkey?.toLowerCase().includes(q) ?? false) ||
        (s.mouse_button?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [boardSounds, favoritesOnly, selectedCategory, searchQuery]);

  async function handleCreateBoardSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newBoardName.trim();
    if (!trimmed) return;
    await onCreateBoard(
      trimmed,
      newBoardDesc.trim() || "Custom Soundbolt soundboard",
    );
    setNewBoardName("");
    setNewBoardDesc("");
    setShowNewBoardForm(false);
  }

  return (
    <div className="space-y-5">
      {/* Board Tabs & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {soundboards.map((board) => {
            const active = board.id === activeBoardId;
            return (
              <button
                key={board.id}
                type="button"
                onClick={() => onSelectBoard(board.id)}
                className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3.5 text-xs font-semibold transition ${
                  active
                    ? "border-[#E11D48]/60 bg-[#E11D48]/15 text-white"
                    : "border-[#232636] bg-[#12141D] text-zinc-400 hover:border-[#32374D] hover:text-zinc-200"
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: board.accent_color || "#E11D48" }}
                />
                <span>{board.name}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setShowNewBoardForm((prev) => !prev)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-dashed border-[#2C3146] px-3 text-xs font-medium text-zinc-400 transition hover:border-[#E11D48] hover:text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Board</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onImportLocalFiles}
          className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#E11D48] px-3.5 text-xs font-semibold text-white transition hover:bg-[#F43F5E]"
        >
          <FolderPlus className="h-3.5 w-3.5" />
          <span>Add Local Audio</span>
        </button>
      </div>

      {/* Create Board Form */}
      {showNewBoardForm && (
        <form
          onSubmit={handleCreateBoardSubmit}
          className="flex flex-wrap items-end gap-3 rounded-xl border border-[#2A2E42] bg-[#12141E] p-4"
        >
          <div className="min-w-[200px] flex-1">
            <label className="mb-1 block text-[11px] font-medium text-zinc-400">
              Board Name
            </label>
            <input
              type="text"
              required
              value={newBoardName}
              onChange={(e) => setNewBoardName(e.target.value)}
              placeholder="e.g., Apex Clutch Sounds"
              className="h-9 w-full rounded-lg border border-[#272B3D] bg-[#0B0C12] px-3 text-xs text-white outline-none focus:border-[#E11D48]"
            />
          </div>
          <div className="min-w-[240px] flex-[2]">
            <label className="mb-1 block text-[11px] font-medium text-zinc-400">
              Description
            </label>
            <input
              type="text"
              value={newBoardDesc}
              onChange={(e) => setNewBoardDesc(e.target.value)}
              placeholder="Optional description..."
              className="h-9 w-full rounded-lg border border-[#272B3D] bg-[#0B0C12] px-3 text-xs text-white outline-none focus:border-[#E11D48]"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="h-9 rounded-lg bg-[#E11D48] px-4 text-xs font-semibold text-white hover:bg-[#F43F5E]"
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => setShowNewBoardForm(false)}
              className="h-9 rounded-lg border border-[#272B3D] px-3 text-xs text-zinc-400 hover:text-white"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Filters Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                selectedCategory === cat
                  ? "bg-white text-[#09090D]"
                  : "bg-[#151824] text-zinc-400 hover:text-white"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setFavoritesOnly((prev) => !prev)}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
            favoritesOnly
              ? "border-[#E11D48]/60 bg-[#E11D48]/15 text-[#FB7185]"
              : "border-[#232636] bg-[#12141D] text-zinc-400 hover:text-white"
          }`}
        >
          <Star
            className={`h-3.5 w-3.5 ${favoritesOnly ? "fill-current" : ""}`}
          />
          <span>Favorites Only</span>
        </button>
      </div>

      {/* Sound Grid or Empty State */}
      {filteredSounds.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#272B3D] bg-[#10121B] px-6 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#E11D48]/40 bg-[#E11D48]/12 text-[#F43F5E]">
            <Zap className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-semibold text-white">
            This soundboard is ready for your audio
          </h3>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-zinc-400">
            Add local MP3, WAV, OGG, FLAC, or M4A files directly from disk.
            Soundbolt references original files in place and persists your
            hotkeys, mouse buttons, volume, and playback modes in SQLite.
          </p>
          <button
            type="button"
            onClick={onImportLocalFiles}
            className="mt-5 inline-flex h-9 items-center gap-2 rounded-lg bg-[#E11D48] px-4 text-xs font-semibold text-white transition hover:bg-[#F43F5E]"
          >
            <FolderPlus className="h-4 w-4" />
            <span>Select Local Audio Files</span>
          </button>
        </div>
      ) : (
        <div
          className={`grid gap-4 ${
            compactMode
              ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
              : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
          }`}
        >
          {filteredSounds.map((sound) => {
            const isEditing = editingSoundId === sound.id;
            const isSelected = activeTileId === sound.id;
            const volPct = Math.round(sound.volume * 100);

            return (
              <div
                key={sound.id}
                className={`group flex flex-col justify-between rounded-xl border bg-[#11131C] p-4 transition ${
                  isSelected
                    ? "border-[#E11D48] shadow-[0_0_24px_rgba(225,29,72,0.18)]"
                    : "border-[#212434] hover:border-[#343952]"
                }`}
              >
                {/* Top Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        if (isSelected) {
                          void onStopSound(sound.id);
                          setActiveTileId(null);
                        } else {
                          setActiveTileId(sound.id);
                          onTriggerPreviewNotice(sound);
                        }
                      }}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#E11D48]/35 bg-[#E11D48]/14 text-[#F43F5E] transition hover:bg-[#E11D48] hover:text-white"
                      title="Trigger sound"
                    >
                      {isSelected ? (
                        <Square className="h-4 w-4 fill-current" />
                      ) : (
                        <Play className="h-4 w-4 fill-current" />
                      )}
                    </button>
                    <div className="min-w-0">
                      <h4 className="truncate text-sm font-semibold text-white">
                        {sound.name}
                      </h4>
                      <div className="mt-0.5 flex items-center gap-2 text-[11px] text-zinc-400">
                        <span className="truncate">{sound.source_label}</span>
                        <span>·</span>
                        <span className="capitalize">{sound.category}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSound({
                          id: sound.id,
                          is_favorite: !sound.is_favorite,
                        })
                      }
                      title="Toggle favorite"
                      className="rounded-md p-1.5 text-zinc-400 transition hover:bg-[#1B1E2C] hover:text-[#F43F5E]"
                    >
                      <Star
                        className={`h-4 w-4 ${
                          sound.is_favorite
                            ? "fill-[#F43F5E] text-[#F43F5E]"
                            : ""
                        }`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSound(sound.id)}
                      title="Remove sound from board"
                      className="rounded-md p-1.5 text-zinc-500 transition hover:bg-[#1B1E2C] hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="mt-3.5">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1C2030]">
                    <div
                      className={`h-full rounded-full bg-[#E11D48] transition-all ${
                        isSelected ? "w-1/3" : "w-0"
                      }`}
                    />
                  </div>
                </div>

                {/* Shortcut & Mouse Badges */}
                {showShortcutBadges && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-md border border-[#262A3C] bg-[#0C0D14] px-2 py-0.5 font-mono text-[10px] text-zinc-300">
                      <Keyboard className="h-3 w-3 text-[#F43F5E]" />
                      {sound.hotkey || "No Key"}
                    </span>
                    {sound.mouse_button && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#262A3C] bg-[#0C0D14] px-2 py-0.5 font-mono text-[10px] text-zinc-300">
                        <MousePointerClick className="h-3 w-3 text-sky-400" />
                        {sound.mouse_button}
                      </span>
                    )}
                    <span className="ml-auto rounded-md bg-[#181B28] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-300">
                      {sound.playback_mode}
                    </span>
                  </div>
                )}

                {/* Volume & Edit Controls */}
                <div className="mt-3 flex items-center gap-2.5 border-t border-[#1D2030] pt-3">
                  <Volume2 className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                  <input
                    type="range"
                    min={0}
                    max={150}
                    value={volPct}
                    onChange={(e) =>
                      onUpdateSound({
                        id: sound.id,
                        volume: Number(e.target.value) / 100,
                      })
                    }
                    className="sb-slider flex-1"
                  />
                  <span className="w-9 text-right font-mono text-[11px] text-zinc-300">
                    {volPct}%
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingSoundId(isEditing ? null : sound.id)
                    }
                    className="rounded-md border border-[#262A3C] bg-[#161925] px-2 py-1 text-[11px] font-medium text-zinc-300 hover:border-[#E11D48]/50 hover:text-white"
                  >
                    {isEditing ? "Done" : "Bind"}
                  </button>
                </div>

                {/* Inline Binding Editor */}
                {isEditing && (
                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-[#25293B] bg-[#0C0D14] p-2.5 text-[11px]">
                    <div>
                      <label className="mb-1 block text-zinc-400">
                        Keyboard Shortcut
                      </label>
                      <button
                        type="button"
                        onClick={() => setCapturingHotkeyId(sound.id)}
                        onKeyDown={async (event) => {
                          if (capturingHotkeyId !== sound.id) return;
                          event.preventDefault();
                          event.stopPropagation();
                          if (event.key === "Escape") {
                            setCapturingHotkeyId(null);
                            return;
                          }
                          if (event.key === "Backspace" || event.key === "Delete") {
                            await onUpdateSound({ id: sound.id, hotkey: null });
                            setCapturingHotkeyId(null);
                            return;
                          }
                          if (["Control", "Shift", "Alt", "Meta"].includes(event.key)) return;
                          const keyMap: Record<string, string> = {
                            " ": "SPACE",
                            Escape: "ESC",
                            ArrowUp: "UP",
                            ArrowDown: "DOWN",
                            ArrowLeft: "LEFT",
                            ArrowRight: "RIGHT",
                          };
                          const key = keyMap[event.key] ?? event.key.toUpperCase();
                          const modifiers = [
                            event.ctrlKey ? "CTRL" : "",
                            event.altKey ? "ALT" : "",
                            event.shiftKey ? "SHIFT" : "",
                            event.metaKey ? "SUPER" : "",
                          ].filter(Boolean);
                          const shortcut = [...modifiers, key].join("+");
                          try {
                            await onUpdateSound({ id: sound.id, hotkey: shortcut });
                          } finally {
                            setCapturingHotkeyId(null);
                          }
                        }}
                        onBlur={() => setCapturingHotkeyId(null)}
                        className={`h-7 w-full rounded border px-2 text-left font-mono text-[11px] outline-none transition ${
                          capturingHotkeyId === sound.id
                            ? "border-[#E11D48] bg-[#24131B] text-white"
                            : "border-[#272B3D] bg-[#131520] text-zinc-200 hover:border-[#454B61]"
                        }`}
                      >
                        {capturingHotkeyId === sound.id
                          ? "Press shortcut… (Esc to cancel)"
                          : sound.hotkey || "Click to assign"}
                      </button>
                    </div>
                    <div>
                      <label className="mb-1 block text-zinc-400">
                        Mouse Button
                      </label>
                      <select
                        value={sound.mouse_button ?? ""}
                        onChange={(e) =>
                          onUpdateSound({
                            id: sound.id,
                            mouse_button: e.target.value || null,
                          })
                        }
                        className="h-7 w-full rounded border border-[#272B3D] bg-[#131520] px-2 text-[11px] text-white outline-none focus:border-[#E11D48]"
                      >
                        <option value="">None</option>
                        <option value="Mouse 4">Mouse 4 (Back)</option>
                        <option value="Mouse 5">Mouse 5 (Forward)</option>
                        <option value="Middle Click">Middle Click</option>
                      </select>
                    </div>
                    <div className="col-span-2">
                      <label className="mb-1 block text-zinc-400">
                        Playback Mode
                      </label>
                      <select
                        value={sound.playback_mode}
                        onChange={(e) =>
                          onUpdateSound({
                            id: sound.id,
                            playback_mode: e.target.value,
                          })
                        }
                        className="h-7 w-full rounded border border-[#272B3D] bg-[#131520] px-2 text-[11px] text-white outline-none focus:border-[#E11D48]"
                      >
                        {PLAYBACK_MODES.map((m) => (
                          <option key={m.value} value={m.value}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
