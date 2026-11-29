export type NavSection =
  | "home"
  | "soundboard"
  | "online_library"
  | "my_sounds"
  | "keybinds"
  | "game_profiles"
  | "audio_mixer"
  | "voice_triggers"
  | "settings";

export type SettingsCategory =
  | "general"
  | "appearance"
  | "audio"
  | "microphone"
  | "hotkeys"
  | "voice_triggers"
  | "game_detection"
  | "online_libraries"
  | "storage"
  | "performance"
  | "advanced";

export type DistributionMode = "installed" | "portable";

export interface ShortcutRegistrationStatus {
  action: string;
  shortcut: string;
  registered: boolean;
  error: string | null;
}

export interface AppRuntimeInfo {
  version: string;
  distribution_mode: DistributionMode;
  data_dir: string;
  db_path: string;
  os_platform: string;
  arch: string;
  started_minimized: boolean;
  single_instance_protected: boolean;
  autostart_enabled: boolean;
  emergency_muted: boolean;
  hotkey_statuses: ShortcutRegistrationStatus[];
}

export interface AppSettings {
  general: {
    launch_on_startup: boolean;
    start_minimized_to_tray: boolean;
    minimize_to_tray_on_close: boolean;
    check_updates_automatically: boolean;
    confirm_before_quit: boolean;
    active_board_id: string;
  };
  appearance: {
    theme: string;
    accent_color: string;
    compact_tile_mode: boolean;
    show_shortcut_badges: boolean;
    reduce_animations: boolean;
    sidebar_collapsed: boolean;
  };
  audio: {
    master_volume: number;
    sound_effects_volume: number;
    personal_output_volume: number;
    virtual_mic_volume: number;
    personal_output_device: string;
    virtual_mic_device: string;
    route_to_personal: boolean;
    route_to_virtual_mic: boolean;
    limiter_enabled: boolean;
    sample_rate_hz: number;
    latency_ms: number;
    auto_reconnect_devices: boolean;
  };
  microphone: {
    input_device: string;
    passthrough_enabled: boolean;
    real_mic_volume: number;
    noise_gate_enabled: boolean;
    noise_gate_threshold_db: number;
    monitor_self: boolean;
  };
  hotkeys: {
    toggle_window_shortcut: string;
    stop_all_shortcut: string;
    emergency_mute_shortcut: string;
    global_hotkeys_enabled: boolean;
    enable_mouse_buttons: boolean;
    prevent_shortcut_conflicts: boolean;
  };
  voice_triggers: {
    enabled: boolean;
    local_only: boolean;
    confidence_threshold: number;
    cooldown_ms: number;
    push_to_listen: boolean;
    input_device: string;
  };
  game_detection: {
    auto_switch_profiles: boolean;
    scan_interval_ms: number;
    fallback_profile_id: string;
    notify_on_profile_switch: boolean;
  };
  online_libraries: {
    myinstants_enabled: boolean;
    voicy_enabled: boolean;
    soundboards101_enabled: boolean;
    cache_streamed_sounds: boolean;
    safe_search_filter: boolean;
  };
  storage: {
    cache_limit_mb: number;
    reference_local_files_in_place: boolean;
    auto_clean_unused_cache: boolean;
  };
  performance: {
    background_low_power_mode: boolean;
    hardware_acceleration: boolean;
    max_simultaneous_sounds: number;
  };
  advanced: {
    restore_after_sleep: boolean;
    diagnostic_logging: boolean;
    portable_data_override: boolean;
  };
}

export interface Soundboard {
  id: string;
  name: string;
  description: string;
  accent_color: string;
  sort_order: number;
  created_at: string;
}

export type PlaybackMode = "tap" | "hold" | "toggle" | "loop" | "queue";

export interface SoundItem {
  id: string;
  board_id: string;
  name: string;
  category: string;
  source_type: string;
  source_label: string;
  file_path: string | null;
  duration_ms: number;
  volume: number;
  hotkey: string | null;
  mouse_button: string | null;
  playback_mode: string;
  is_favorite: boolean;
  icon_name: string;
  play_count: number;
  created_at: string;
}

export interface NewLocalSoundInput {
  board_id: string;
  name: string;
  category: string;
  file_path: string;
  hotkey: string | null;
  mouse_button: string | null;
  playback_mode: string;
  volume: number;
  icon_name: string;
}

export interface UpdateSoundInput {
  id: string;
  name?: string;
  category?: string;
  volume?: number;
  hotkey?: string | null;
  mouse_button?: string | null;
  playback_mode?: string;
  is_favorite?: boolean;
}

export interface EditWavInput {
  source_path: string;
  trim_start_ms: number;
  trim_end_ms: number | null;
  fade_in_ms: number;
  fade_out_ms: number;
  normalize: boolean;
  speed_ratio: number;
  gain_db: number;
  remove_silence: boolean;
  silence_threshold_db: number;
}

export interface NewGameProfileInput {
  name: string;
  executable_name: string;
  board_id: string;
  virtual_mic_enabled: boolean;
  personal_audio_enabled: boolean;
  voice_triggers_enabled: boolean;
}

export interface GameProfile {
  id: string;
  name: string;
  executable_name: string;
  board_id: string;
  virtual_mic_enabled: boolean;
  personal_audio_enabled: boolean;
  voice_triggers_enabled: boolean;
  is_active: boolean;
  created_at: string;
}

export interface AudioDevice {
  name: string;
  direction: "input" | "output";
  is_default: boolean;
}
