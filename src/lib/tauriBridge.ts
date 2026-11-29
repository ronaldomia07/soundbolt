import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import type {
  AppRuntimeInfo,
  AppSettings,
  AudioDevice,
  GameProfile,
  NewGameProfileInput,
  EditWavInput,
  NewLocalSoundInput,
  SoundItem,
  Soundboard,
  UpdateSoundInput,
} from "../types/soundbolt";

export function isTauriRuntime(): boolean {
  return (
    typeof window !== "undefined" &&
    ("__TAURI_INTERNALS__" in window || "__TAURI__" in window)
  );
}

const DEFAULT_BROWSER_SETTINGS: AppSettings = {
  general: {
    launch_on_startup: false,
    start_minimized_to_tray: true,
    minimize_to_tray_on_close: true,
    check_updates_automatically: true,
    confirm_before_quit: false,
    active_board_id: "board-main",
  },
  appearance: {
    theme: "obsidian_crimson",
    accent_color: "#E11D48",
    compact_tile_mode: false,
    show_shortcut_badges: true,
    reduce_animations: false,
    sidebar_collapsed: false,
  },
  audio: {
    master_volume: 90,
    sound_effects_volume: 85,
    personal_output_volume: 85,
    virtual_mic_volume: 80,
    personal_output_device: "Default Windows Playback Device",
    virtual_mic_device: "CABLE Input (VB-Audio Virtual Cable)",
    route_to_personal: true,
    route_to_virtual_mic: false,
    limiter_enabled: true,
    sample_rate_hz: 48000,
    latency_ms: 10,
    auto_reconnect_devices: true,
  },
  microphone: {
    input_device: "Default Windows Microphone",
    passthrough_enabled: false,
    real_mic_volume: 95,
    noise_gate_enabled: true,
    noise_gate_threshold_db: -48,
    monitor_self: false,
  },
  hotkeys: {
    toggle_window_shortcut: "Ctrl+Shift+S",
    stop_all_shortcut: "Ctrl+Shift+X",
    emergency_mute_shortcut: "Ctrl+Shift+M",
    global_hotkeys_enabled: false,
    enable_mouse_buttons: false,
    prevent_shortcut_conflicts: true,
  },
  voice_triggers: {
    enabled: false,
    local_only: true,
    confidence_threshold: 0.78,
    cooldown_ms: 1500,
    push_to_listen: false,
    input_device: "Default Windows Microphone",
  },
  game_detection: {
    auto_switch_profiles: false,
    scan_interval_ms: 2000,
    fallback_profile_id: "profile-default",
    notify_on_profile_switch: true,
  },
  online_libraries: {
    myinstants_enabled: false,
    voicy_enabled: false,
    soundboards101_enabled: false,
    cache_streamed_sounds: true,
    safe_search_filter: false,
  },
  storage: {
    cache_limit_mb: 512,
    reference_local_files_in_place: true,
    auto_clean_unused_cache: false,
  },
  performance: {
    background_low_power_mode: true,
    hardware_acceleration: true,
    max_simultaneous_sounds: 16,
  },
  advanced: {
    restore_after_sleep: true,
    diagnostic_logging: false,
    portable_data_override: false,
  },
};

export const soundboltApi = {
  async getRuntimeInfo(): Promise<AppRuntimeInfo> {
    if (isTauriRuntime()) {
      return invoke<AppRuntimeInfo>("get_runtime_info");
    }
    return {
      version: "0.1.0",
      distribution_mode: "installed",
      data_dir: "Browser Preview Mode (Tauri IPC inactive)",
      db_path: "soundbolt.db",
      os_platform: "windows",
      arch: "x86_64",
      started_minimized: false,
      single_instance_protected: false,
      autostart_enabled: false,
      emergency_muted: false,
      hotkey_statuses: [
        {
          action: "toggle_window",
          shortcut: "Ctrl+Shift+S",
          registered: false,
          error: "Requires desktop runtime",
        },
      ],
    };
  },

  async getAudioDevices(): Promise<AudioDevice[]> {
    if (isTauriRuntime()) return invoke<AudioDevice[]>("get_audio_devices");
    return [];
  },

  async getSettings(): Promise<AppSettings> {
    if (isTauriRuntime()) {
      return invoke<AppSettings>("get_settings");
    }
    return structuredClone(DEFAULT_BROWSER_SETTINGS);
  },

  async updateSettings(settings: AppSettings): Promise<AppSettings> {
    if (isTauriRuntime()) {
      return invoke<AppSettings>("update_settings", { settings });
    }
    return settings;
  },

  async resetSettings(): Promise<AppSettings> {
    if (isTauriRuntime()) {
      return invoke<AppSettings>("reset_settings");
    }
    return structuredClone(DEFAULT_BROWSER_SETTINGS);
  },

  async exportSettingsJson(): Promise<string> {
    if (isTauriRuntime()) {
      return invoke<string>("export_settings_json");
    }
    return JSON.stringify(DEFAULT_BROWSER_SETTINGS, null, 2);
  },

  async importSettingsJson(json: string): Promise<AppSettings> {
    if (isTauriRuntime()) {
      return invoke<AppSettings>("import_settings_json", { json });
    }
    return JSON.parse(json) as AppSettings;
  },

  async setEmergencyMute(muted: boolean): Promise<boolean> {
    if (isTauriRuntime()) {
      return invoke<boolean>("set_emergency_mute", { muted });
    }
    return muted;
  },

  async hideToTray(): Promise<void> {
    if (isTauriRuntime()) {
      await invoke("hide_to_tray");
    }
  },

  async quitApp(): Promise<void> {
    if (isTauriRuntime()) {
      await invoke("quit_app");
    }
  },

  async getSoundboards(): Promise<Soundboard[]> {
    if (isTauriRuntime()) {
      return invoke<Soundboard[]>("get_soundboards");
    }
    return [
      {
        id: "board-main",
        name: "Main Board",
        description: "Primary desktop & stream soundboard",
        accent_color: "#E11D48",
        sort_order: 1,
        created_at: new Date().toISOString(),
      },
      {
        id: "board-valorant",
        name: "Valorant Sounds",
        description: "Tactical callouts, clutch stingers, and team reactions",
        accent_color: "#F43F5E",
        sort_order: 2,
        created_at: new Date().toISOString(),
      },
    ];
  },

  async createSoundboard(
    name: string,
    description: string,
    accentColor: string,
  ): Promise<Soundboard> {
    if (isTauriRuntime()) {
      return invoke<Soundboard>("create_soundboard", {
        name,
        description,
        accentColor,
      });
    }
    return {
      id: `board-${Date.now()}`,
      name,
      description,
      accent_color: accentColor,
      sort_order: 99,
      created_at: new Date().toISOString(),
    };
  },

  async getSounds(boardId?: string): Promise<SoundItem[]> {
    if (isTauriRuntime()) {
      return invoke<SoundItem[]>("get_sounds", { boardId: boardId ?? null });
    }
    return [];
  },

  async addLocalSound(input: NewLocalSoundInput): Promise<SoundItem> {
    if (isTauriRuntime()) {
      return invoke<SoundItem>("add_local_sound", { input });
    }
    return {
      id: `snd-${Date.now()}`,
      board_id: input.board_id,
      name: input.name,
      category: input.category,
      source_type: "local",
      source_label: "Local",
      file_path: input.file_path,
      duration_ms: 0,
      volume: input.volume,
      hotkey: input.hotkey,
      mouse_button: input.mouse_button,
      playback_mode: input.playback_mode,
      is_favorite: false,
      icon_name: input.icon_name,
      play_count: 0,
      created_at: new Date().toISOString(),
    };
  },

  async updateSound(patch: UpdateSoundInput): Promise<SoundItem> {
    if (isTauriRuntime()) {
      return invoke<SoundItem>("update_sound", { patch });
    }
    throw new Error("Sound update requires Tauri runtime");
  },

  async deleteSound(id: string): Promise<void> {
    if (isTauriRuntime()) {
      await invoke("delete_sound", { id });
    }
  },

  async getGameProfiles(): Promise<GameProfile[]> {
    if (isTauriRuntime()) {
      return invoke<GameProfile[]>("get_game_profiles");
    }
    return [];
  },

  async createGameProfile(input: NewGameProfileInput): Promise<GameProfile> {
    if (isTauriRuntime()) return invoke<GameProfile>("create_game_profile", { input });
    throw new Error("Creating game profiles requires the desktop runtime");
  },

  async deleteGameProfile(profileId: string): Promise<void> {
    if (isTauriRuntime()) await invoke("delete_game_profile", { profileId });
  },

  async activateGameProfile(profileId: string): Promise<GameProfile[]> {
    if (isTauriRuntime()) {
      return invoke<GameProfile[]>("activate_game_profile", { profileId });
    }
    return [];
  },

  async editWav(input: EditWavInput): Promise<string | null> {
    if (!isTauriRuntime()) throw new Error("Audio editing requires the desktop runtime");
    const destination = await saveDialog({
      title: "Save edited WAV",
      defaultPath: "soundbolt-edited.wav",
      filters: [{ name: "WAV Audio", extensions: ["wav"] }],
    });
    if (!destination) return null;
    return invoke<string>("edit_wav", { input: { ...input, destination_path: destination } });
  },

  async playSound(id: string): Promise<void> {
    if (isTauriRuntime()) await invoke("play_sound", { id });
    else throw new Error("Audio playback requires the Soundbolt desktop runtime");
  },

  async stopSound(id: string): Promise<void> {
    if (isTauriRuntime()) await invoke("stop_sound", { id });
  },

  async stopAllSounds(): Promise<void> {
    if (isTauriRuntime()) await invoke("stop_all_sounds");
  },

  async pickLocalAudioFiles(): Promise<string[]> {
    if (!isTauriRuntime()) {
      return [];
    }
    const result = await openDialog({
      multiple: true,
      title: "Select Local Audio Files for Soundbolt",
      filters: [
        {
          name: "Supported Audio",
          extensions: ["mp3", "wav", "ogg", "flac", "m4a"],
        },
      ],
    });
    if (!result) return [];
    return Array.isArray(result) ? result : [result];
  },

  async listenEvent<T>(
    eventName: string,
    handler: (payload: T) => void,
  ): Promise<UnlistenFn> {
    if (!isTauriRuntime()) {
      return () => {};
    }
    return listen<T>(eventName, (event) => handler(event.payload));
  },
};
