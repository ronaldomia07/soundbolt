import { useCallback, useEffect, useState } from "react";
import { Sidebar } from "./components/Sidebar";
import { TopBar } from "./components/TopBar";
import { StatusDock } from "./components/StatusDock";
import { HomeView } from "./views/HomeView";
import { SoundboardView } from "./views/SoundboardView";
import { SettingsView } from "./views/SettingsView";
import {
  AudioMixerView,
  GameProfilesView,
  KeybindsView,
  MySoundsView,
  OnlineLibraryView,
  VoiceTriggersView,
} from "./views/FoundationViews";
import { soundboltApi } from "./lib/tauriBridge";
import type {
  AppRuntimeInfo,
  AppSettings,
  AudioDevice,
  GameProfile,
  NavSection,
  SoundItem,
  Soundboard,
  UpdateSoundInput,
} from "./types/soundbolt";

function fileNameWithoutExt(path: string): string {
  const base = path.split(/[/\\]/).pop() ?? path;
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(0, dot) : base;
}

export function App() {
  const [activeSection, setActiveSection] = useState<NavSection>("home");
  const [searchQuery, setSearchQuery] = useState("");
  const [runtimeInfo, setRuntimeInfo] = useState<AppRuntimeInfo | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [soundboards, setSoundboards] = useState<Soundboard[]>([]);
  const [sounds, setSounds] = useState<SoundItem[]>([]);
  const [profiles, setProfiles] = useState<GameProfile[]>([]);
  const [audioDevices, setAudioDevices] = useState<AudioDevice[]>([]);
  const [emergencyMuted, setEmergencyMuted] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(id);
  }, [toast]);

  const refreshRuntime = useCallback(async () => {
    const info = await soundboltApi.getRuntimeInfo();
    setRuntimeInfo(info);
    setEmergencyMuted(info.emergency_muted);
  }, []);

  useEffect(() => {
    let mounted = true;
    async function bootstrap() {
      try {
        const [info, loadedSettings, boards, allSounds, loadedProfiles, loadedAudioDevices] =
          await Promise.all([
            soundboltApi.getRuntimeInfo(),
            soundboltApi.getSettings(),
            soundboltApi.getSoundboards(),
            soundboltApi.getSounds(),
            soundboltApi.getGameProfiles(),
            soundboltApi.getAudioDevices(),
          ]);
        if (!mounted) return;
        setRuntimeInfo(info);
        setEmergencyMuted(info.emergency_muted);
        setSettings(loadedSettings);
        setSoundboards(boards);
        setSounds(allSounds);
        setProfiles(loadedProfiles);
        setAudioDevices(loadedAudioDevices);
      } catch (err) {
        if (mounted) {
          setErrorBanner(
            err instanceof Error ? err.message : "Failed to initialize Soundbolt",
          );
        }
      }
    }
    bootstrap();

    const unlisteners: Array<() => void> = [];
    soundboltApi
      .listenEvent<boolean>("soundbolt://emergency-mute", (muted) => {
        setEmergencyMuted(muted);
        showToast(muted ? "Emergency Mute activated" : "Audio unmuted");
      })
      .then((u) => unlisteners.push(u));

    soundboltApi
      .listenEvent<void>("soundbolt://stop-all", () => {
        showToast("Stop All Sounds triggered");
      })
      .then((u) => unlisteners.push(u));

    soundboltApi
      .listenEvent<AppSettings>("soundbolt://settings-updated", (updated) => {
        setSettings(updated);
        refreshRuntime();
      })
      .then((u) => unlisteners.push(u));

    soundboltApi
      .listenEvent<string>("soundbolt://game-profile-changed", async (profileId) => {
        try {
          const [nextProfiles, nextSettings] = await Promise.all([
            soundboltApi.getGameProfiles(),
            soundboltApi.getSettings(),
          ]);
          setProfiles(nextProfiles);
          const profile = nextProfiles.find((item) => item.id === profileId);
          if (profile) {
            const updated = {
              ...nextSettings,
              general: { ...nextSettings.general, active_board_id: profile.board_id },
            };
            await soundboltApi.updateSettings(updated);
            setSettings(updated);
            showToast(`Auto-switched to ${profile.name}`);
          }
        } catch (err) {
          showToast(err instanceof Error ? err.message : "Game profile switch failed");
        }
      })
      .then((u) => unlisteners.push(u));

    return () => {
      mounted = false;
      unlisteners.forEach((u) => u());
    };
  }, [refreshRuntime, showToast]);

  const activeBoardId =
    settings?.general.active_board_id ?? soundboards[0]?.id ?? "board-main";

  const activeProfile = profiles.find((p) => p.is_active) ?? profiles[0];

  const handleSaveSettings = useCallback(
    async (next: AppSettings) => {
      try {
        const saved = await soundboltApi.updateSettings(next);
        setSettings(saved);
        await refreshRuntime();
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : "Could not save settings",
        );
      }
    },
    [refreshRuntime, showToast],
  );

  const handleResetSettings = useCallback(async () => {
    const reset = await soundboltApi.resetSettings();
    setSettings(reset);
    await refreshRuntime();
    showToast("Settings restored to defaults");
  }, [refreshRuntime, showToast]);

  const handleToggleEmergencyMute = useCallback(async () => {
    const next = await soundboltApi.setEmergencyMute(!emergencyMuted);
    setEmergencyMuted(next);
  }, [emergencyMuted]);

  const handleImportLocalFiles = useCallback(async () => {
    try {
      const files = await soundboltApi.pickLocalAudioFiles();
      if (files.length === 0) return;

      const added: SoundItem[] = [];
      for (const filePath of files) {
        const item = await soundboltApi.addLocalSound({
          board_id: activeBoardId,
          name: fileNameWithoutExt(filePath),
          category: "Effects",
          file_path: filePath,
          hotkey: null,
          mouse_button: null,
          playback_mode: "tap",
          volume: 1.0,
          icon_name: "zap",
        });
        added.push(item);
      }
      setSounds((prev) => [...added, ...prev]);
      showToast(`Added ${added.length} local audio file(s)`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to import audio files",
      );
    }
  }, [activeBoardId, showToast]);

  const handleCreateBoard = useCallback(
    async (name: string, description: string) => {
      const board = await soundboltApi.createSoundboard(
        name,
        description,
        "#E11D48",
      );
      setSoundboards((prev) => [...prev, board]);
      if (settings) {
        await handleSaveSettings({
          ...settings,
          general: { ...settings.general, active_board_id: board.id },
        });
      }
      showToast(`Created board "${board.name}"`);
    },
    [handleSaveSettings, settings, showToast],
  );

  const handleUpdateSound = useCallback(async (patch: UpdateSoundInput) => {
    const updated = await soundboltApi.updateSound(patch);
    setSounds((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
  }, []);

  const handleDeleteSound = useCallback(
    async (id: string) => {
      await soundboltApi.deleteSound(id);
      setSounds((prev) => prev.filter((s) => s.id !== id));
      showToast("Removed sound from board");
    },
    [showToast],
  );

  const handleActivateProfile = useCallback(
    async (profileId: string) => {
      const updated = await soundboltApi.activateGameProfile(profileId);
      setProfiles(updated);
      const chosen = updated.find((p) => p.id === profileId);
      if (chosen && settings) {
        await handleSaveSettings({
          ...settings,
          general: { ...settings.general, active_board_id: chosen.board_id },
        });
        showToast(`Activated ${chosen.name} profile`);
      }
    },
    [handleSaveSettings, settings, showToast],
  );

  if (!settings) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#09090D] text-xs text-zinc-400">
        {errorBanner ? (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-5 py-4 text-rose-200">
            {errorBanner}
          </div>
        ) : (
          <span>Initializing Soundbolt Desktop Foundation...</span>
        )}
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#09090D] text-[#F4F4F6]">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        collapsed={settings.appearance.sidebar_collapsed}
        onToggleCollapse={() =>
          handleSaveSettings({
            ...settings,
            appearance: {
              ...settings.appearance,
              sidebar_collapsed: !settings.appearance.sidebar_collapsed,
            },
          })
        }
        activeProfile={activeProfile}
        soundCount={sounds.length}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          activeSection={activeSection}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          emergencyMuted={emergencyMuted}
          onToggleEmergencyMute={handleToggleEmergencyMute}
          onStopAll={async () => {
            try {
              await soundboltApi.stopAllSounds();
              showToast("All sounds stopped");
            } catch (err) {
              showToast(err instanceof Error ? err.message : "Could not stop sounds");
            }
          }}
          onHideToTray={() => soundboltApi.hideToTray()}
          runtimeInfo={runtimeInfo}
        />

        <main className="flex-1 overflow-y-auto p-6">
          {activeSection === "home" && (
            <HomeView
              runtimeInfo={runtimeInfo}
              settings={settings}
              soundboards={soundboards}
              sounds={sounds}
              activeProfile={activeProfile}
              onNavigate={setActiveSection}
              onImportLocalFiles={handleImportLocalFiles}
            />
          )}

          {activeSection === "soundboard" && (
            <SoundboardView
              soundboards={soundboards}
              activeBoardId={activeBoardId}
              onSelectBoard={(boardId) =>
                handleSaveSettings({
                  ...settings,
                  general: { ...settings.general, active_board_id: boardId },
                })
              }
              onCreateBoard={handleCreateBoard}
              sounds={sounds}
              searchQuery={searchQuery}
              compactMode={settings.appearance.compact_tile_mode}
              showShortcutBadges={settings.appearance.show_shortcut_badges}
              onImportLocalFiles={handleImportLocalFiles}
              onUpdateSound={handleUpdateSound}
              onDeleteSound={handleDeleteSound}
              onTriggerPreviewNotice={async (sound) => {
                try {
                  await soundboltApi.playSound(sound.id);
                  showToast(`Playing ${sound.name}`);
                } catch (err) {
                  showToast(err instanceof Error ? err.message : "Could not play sound");
                }
              }}
              onStopSound={async (id) => {
                try {
                  await soundboltApi.stopSound(id);
                  showToast("Sound stopped");
                } catch (err) {
                  showToast(err instanceof Error ? err.message : "Could not stop sound");
                }
              }}
            />
          )}

          {activeSection === "online_library" && (
            <OnlineLibraryView settings={settings} onImportLocalFiles={handleImportLocalFiles} />
          )}

          {activeSection === "my_sounds" && (
            <MySoundsView
              sounds={sounds}
              searchQuery={searchQuery}
              onImportLocalFiles={handleImportLocalFiles}
              onDeleteSound={handleDeleteSound}
              onEditWav={async (sound, options) => {
                if (!sound.file_path) return;
                const output = await soundboltApi.editWav({ source_path: sound.file_path, ...options });
                if (!output) return;
                const created = await soundboltApi.addLocalSound({
                  board_id: sound.board_id,
                  name: `${sound.name} (edited)`,
                  category: sound.category,
                  file_path: output,
                  hotkey: null,
                  mouse_button: null,
                  playback_mode: "tap",
                  volume: sound.volume,
                  icon_name: sound.icon_name,
                });
                setSounds((prev) => [created, ...prev]);
                showToast("Edited WAV saved as a new sound");
              }}
            />
          )}

          {activeSection === "keybinds" && (
            <KeybindsView runtimeInfo={runtimeInfo} sounds={sounds} />
          )}

          {activeSection === "game_profiles" && (
            <GameProfilesView
              profiles={profiles}
              soundboards={soundboards}
              onActivateProfile={handleActivateProfile}
              onCreateProfile={async (input) => {
                const created = await soundboltApi.createGameProfile(input);
                setProfiles((prev) => [...prev, created]);
                showToast(`Created ${created.name} profile`);
              }}
              onDeleteProfile={async (id) => {
                await soundboltApi.deleteGameProfile(id);
                setProfiles((prev) => prev.filter((p) => p.id !== id));
                showToast("Game profile deleted");
              }}
            />
          )}

          {activeSection === "audio_mixer" && (
            <AudioMixerView
              settings={settings}
              audioDevices={audioDevices}
              onSaveSettings={handleSaveSettings}
            />
          )}

          {activeSection === "voice_triggers" && (
            <VoiceTriggersView
              settings={settings}
              onSaveSettings={handleSaveSettings}
            />
          )}

          {activeSection === "settings" && (
            <SettingsView
              settings={settings}
              runtimeInfo={runtimeInfo}
              onSaveSettings={handleSaveSettings}
              onResetSettings={handleResetSettings}
              onExportSettings={() => soundboltApi.exportSettingsJson()}
              onImportSettings={async (json) => {
                const imported = await soundboltApi.importSettingsJson(json);
                setSettings(imported);
                await refreshRuntime();
              }}
            />
          )}
        </main>

        <StatusDock
          settings={settings}
          runtimeInfo={runtimeInfo}
          emergencyMuted={emergencyMuted}
          onMasterVolumeChange={(val) =>
            handleSaveSettings({
              ...settings,
              audio: { ...settings.audio, master_volume: val },
            })
          }
        />
      </div>

      {toast && (
        <div className="fixed right-5 bottom-14 z-50 rounded-xl border border-[#E11D48]/50 bg-[#141622] px-4 py-2.5 text-xs font-medium text-white shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
