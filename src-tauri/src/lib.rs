use chrono::Utc;
use rodio::{Decoder, OutputStream, Sink, Source};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::{HashMap, VecDeque},
    fs::{self, File},
    io::BufReader,
    path::PathBuf,
    sync::{mpsc, Arc, Mutex, atomic::{AtomicBool, Ordering}},
};
use tauri::{Emitter, Manager, State};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::TrayIconBuilder;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tauri_plugin_autostart::ManagerExt as AutostartManagerExt;
use uuid::Uuid;
use sysinfo::{ProcessesToUpdate, System};
use std::collections::HashSet;
use std::time::Duration;

#[derive(Clone, PartialEq)]
struct AudioRoutingConfig {
    personal_device: String,
    virtual_device: String,
    route_to_personal: bool,
    route_to_virtual: bool,
    personal_gain: f32,
    virtual_gain: f32,
    microphone_device: String,
    microphone_enabled: bool,
    microphone_gain: f32,
    noise_gate_enabled: bool,
    noise_gate_threshold: f32,
    latency_ms: u32,
    limiter_enabled: bool,
    auto_reconnect: bool,
}

struct MicrophoneSource {
    buffer: Arc<Mutex<VecDeque<f32>>>,
    local_buffer: VecDeque<f32>,
    sample_rate: u32,
}

impl Iterator for MicrophoneSource {
    type Item = f32;
    fn next(&mut self) -> Option<Self::Item> {
        if self.local_buffer.is_empty() {
            if let Ok(mut shared) = self.buffer.lock() {
                for _ in 0..256 {
                    if let Some(sample) = shared.pop_front() {
                        self.local_buffer.push_back(sample);
                    } else {
                        break;
                    }
                }
            }
        }
        Some(self.local_buffer.pop_front().unwrap_or(0.0))
    }
}

impl Source for MicrophoneSource {
    fn current_frame_len(&self) -> Option<usize> { None }
    fn channels(&self) -> u16 { 1 }
    fn sample_rate(&self) -> u32 { self.sample_rate }
    fn total_duration(&self) -> Option<Duration> { None }
}


// Per-source look-ahead peak control. A short delay lets gain reduction
// begin before a transient arrives; a slower release avoids abrupt pumping.
// This protects each decoded stream, but is not a post-mix bus limiter.
struct PeakLimiter<S> {
    source: S,
    lookahead: VecDeque<f32>,
    lookahead_samples: usize,
    ceiling: f32,
    gain: f32,
    release_coefficient: f32,
}

impl<S: Source<Item = f32>> PeakLimiter<S> {
    fn new(source: S) -> Self {
        let channels = source.channels().max(1) as usize;
        let sample_rate = source.sample_rate().max(1) as usize;
        let lookahead_samples = ((sample_rate * 5 / 1000).max(1) * channels).max(1);
        let release_coefficient = (-1.0_f32 / (sample_rate as f32 * channels as f32 * 0.05)).exp();
        Self {
            source,
            lookahead: VecDeque::with_capacity(lookahead_samples + 1),
            lookahead_samples,
            ceiling: 0.98,
            gain: 1.0,
            release_coefficient,
        }
    }
}

impl<S> Iterator for PeakLimiter<S>
where
    S: Source<Item = f32>,
{
    type Item = f32;

    fn next(&mut self) -> Option<Self::Item> {
        while self.lookahead.len() <= self.lookahead_samples {
            match self.source.next() {
                Some(sample) => self.lookahead.push_back(sample),
                None => break,
            }
        }
        let peak = self.lookahead.iter().fold(0.0_f32, |peak, sample| peak.max(sample.abs()));
        let target_gain = if peak > self.ceiling { self.ceiling / peak } else { 1.0 };
        if target_gain < self.gain {
            self.gain = target_gain;
        } else {
            self.gain = target_gain + (self.gain - target_gain) * self.release_coefficient;
        }
        self.lookahead.pop_front().map(|sample| sample * self.gain)
    }

    fn size_hint(&self) -> (usize, Option<usize>) {
        let (lower, upper) = self.source.size_hint();
        let buffered = self.lookahead.len();
        (lower.saturating_add(buffered), upper.map(|n| n.saturating_add(buffered)))
    }
}

impl<S> Source for PeakLimiter<S>
where
    S: Source<Item = f32>,
{
    fn current_frame_len(&self) -> Option<usize> { None }
    fn channels(&self) -> u16 { self.source.channels() }
    fn sample_rate(&self) -> u32 { self.source.sample_rate() }
    fn total_duration(&self) -> Option<Duration> { self.source.total_duration() }
}

fn push_microphone_samples(buffer: &Arc<Mutex<VecDeque<f32>>>, samples: &[f32], channels: usize, max_samples: usize, gate_enabled: bool, gate_threshold: f32) {
    push_microphone_samples_converted(buffer, samples, channels, max_samples, gate_enabled, gate_threshold, |sample| sample);
}

// Convert directly inside the capture callback. Avoid allocating a temporary
// Vec for integer device formats, which can otherwise add avoidable callback jitter.
fn push_microphone_samples_converted<T: Copy>(
    buffer: &Arc<Mutex<VecDeque<f32>>>,
    samples: &[T],
    channels: usize,
    max_samples: usize,
    gate_enabled: bool,
    gate_threshold: f32,
    mut convert: impl FnMut(T) -> f32,
) {
    if let Ok(mut queue) = buffer.lock() {
        for frame in samples.chunks(channels.max(1)) {
            let mut sum = 0.0_f32;
            let mut count = 0usize;
            for sample in frame {
                sum += convert(*sample);
                count += 1;
            }
            let mono = sum / count.max(1) as f32;
            let gated = if gate_enabled && mono.abs() < gate_threshold { 0.0 } else { mono };
            queue.push_back(gated.clamp(-1.0, 1.0));
        }
        while queue.len() > max_samples { queue.pop_front(); }
    }
}

struct ActivePlayback { sinks: Vec<Sink>, sound_volume: f32 }

enum AudioCommand {
    Play { id: String, path: PathBuf, volume: f32, reply: mpsc::SyncSender<Result<(), String>> },
    Trigger { id: String, path: PathBuf, volume: f32, mode: String, pressed: bool, reply: mpsc::SyncSender<Result<(), String>> },
    StopOne(String),
    StopAll,
    SetMuted(bool),
    UpdateGains { personal_gain: f32, virtual_gain: f32, microphone_gain: f32 },
}

struct AudioEngine {
    sender: mpsc::Sender<AudioCommand>,
    config: AudioRoutingConfig,
    muted_state: Arc<AtomicBool>,
    recovery_requested: Arc<AtomicBool>,
}

impl AudioEngine {
    fn new(config: AudioRoutingConfig, initially_muted: bool) -> Result<Self, String> {
        use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
        let (sender, receiver) = mpsc::channel::<AudioCommand>();
        let (ready_tx, ready_rx) = mpsc::sync_channel::<Result<(), String>>(1);
        let engine_config = config.clone();
        let recovery_requested = Arc::new(AtomicBool::new(false));
        let muted_state = Arc::new(AtomicBool::new(initially_muted));
        let worker_recovery_requested = recovery_requested.clone();
        std::thread::Builder::new().name("soundbolt-audio".into()).spawn(move || {
            let host = cpal::default_host();
            let mut outputs: Vec<(OutputStream, rodio::OutputStreamHandle, f32, bool)> = Vec::new();

            if config.route_to_personal {
                let device = if config.personal_device.is_empty() || config.personal_device == "Default Windows Playback Device" {
                    host.default_output_device()
                } else {
                    host.output_devices().ok().and_then(|devices| devices.into_iter().find(|d| d.name().ok().as_deref() == Some(config.personal_device.as_str())))
                };
                let Some(device) = device else {
                    let message = if config.personal_device.is_empty() || config.personal_device == "Default Windows Playback Device" {
                        "No default personal audio output device is available.".to_string()
                    } else {
                        format!("Selected personal audio output '{}' is unavailable. Reconnect it or choose another device.", config.personal_device)
                    };
                    let _ = ready_tx.send(Err(message));
                    return;
                };
                match OutputStream::try_from_device(&device) {
                    Ok((stream, handle)) => outputs.push((stream, handle, config.personal_gain, false)),
                    Err(error) => {
                        let _ = ready_tx.send(Err(format!("Could not open personal audio output: {error}")));
                        return;
                    }
                }
            }

            if config.route_to_virtual {
                let device = host.output_devices().ok().and_then(|devices| devices.into_iter().find(|d| d.name().ok().as_deref() == Some(config.virtual_device.as_str())));
                let Some(device) = device else {
                    let _ = ready_tx.send(Err(format!(
                        "Virtual audio output '{}' was not found. Connect the selected device or install/configure a compatible virtual audio driver (for example, VB-CABLE).",
                        config.virtual_device
                    )));
                    return;
                };
                match OutputStream::try_from_device(&device) {
                    Ok((stream, handle)) => outputs.push((stream, handle, config.virtual_gain, true)),
                    Err(error) => {
                        let _ = ready_tx.send(Err(format!(
                            "Could not open virtual audio output '{}': {error}",
                            config.virtual_device
                        )));
                        return;
                    }
                }
            }

            if outputs.is_empty() {
                let _ = ready_tx.send(Err("Enable at least one audio output destination.".into()));
                return;
            }
            let mut mic_stream: Option<cpal::Stream> = None;
            let mut mic_sink: Option<Sink> = None;
            if config.route_to_virtual && config.microphone_enabled {
                let input_device = if config.microphone_device.is_empty() || config.microphone_device == "Default Windows Microphone" {
                    host.default_input_device()
                } else {
                    host.input_devices().ok().and_then(|devices| devices.into_iter().find(|d| d.name().ok().as_deref() == Some(config.microphone_device.as_str())))
                };
                let Some(input_device) = input_device else {
                    let message = if config.microphone_device.is_empty() || config.microphone_device == "Default Windows Microphone" {
                        "Microphone passthrough is enabled, but no default input device was found.".to_string()
                    } else {
                        format!("Selected microphone '{}' is unavailable. Reconnect it or choose another input device.", config.microphone_device)
                    };
                    let _ = ready_tx.send(Err(message));
                    return;
                };
                let supported = match input_device.default_input_config() {
                    Ok(config) => config,
                    Err(error) => { let _ = ready_tx.send(Err(format!("Could not read microphone format: {error}"))); return; }
                };
                let sample_rate = supported.sample_rate().0;
                let channels = supported.channels() as usize;
                let stream_config: cpal::StreamConfig = supported.clone().into();
                let buffer = Arc::new(Mutex::new(VecDeque::<f32>::with_capacity(sample_rate as usize / 5)));
                // Keep the capture queue close to the configured latency target.
                // A small floor prevents callback jitter from causing constant underruns.
                let max_samples = ((sample_rate as u64 * config.latency_ms as u64) / 1000)
                    .max(256) as usize;
                let gate_enabled = config.noise_gate_enabled;
                let gate_threshold = config.noise_gate_threshold;
                let input_stream = match supported.sample_format() {
                    cpal::SampleFormat::F32 => {
                        let callback_buffer = buffer.clone();
                        let error_flag = worker_recovery_requested.clone();
                        input_device.build_input_stream(&stream_config, move |data: &[f32], _| push_microphone_samples(&callback_buffer,data,channels,max_samples,gate_enabled,gate_threshold), move |e| {
                            eprintln!("Soundbolt microphone input: {e}");
                            error_flag.store(true, Ordering::Release);
                        }, None)
                    }
                    cpal::SampleFormat::I16 => {
                        let callback_buffer = buffer.clone();
                        let error_flag = worker_recovery_requested.clone();
                        input_device.build_input_stream(&stream_config, move |data: &[i16], _| {
                            push_microphone_samples_converted(&callback_buffer,data,channels,max_samples,gate_enabled,gate_threshold,|value| value as f32 / 32768.0);
                        }, move |e| {
                            eprintln!("Soundbolt microphone input: {e}");
                            error_flag.store(true, Ordering::Release);
                        }, None)
                    }
                    cpal::SampleFormat::U16 => {
                        let callback_buffer = buffer.clone();
                        let error_flag = worker_recovery_requested.clone();
                        input_device.build_input_stream(&stream_config, move |data: &[u16], _| {
                            push_microphone_samples_converted(&callback_buffer,data,channels,max_samples,gate_enabled,gate_threshold,|value| (value as f32 - 32768.0) / 32768.0);
                        }, move |e| {
                            eprintln!("Soundbolt microphone input: {e}");
                            error_flag.store(true, Ordering::Release);
                        }, None)
                    }
                    format => {
                        let _ = ready_tx.send(Err(format!("Unsupported microphone sample format: {format:?}")));
                        return;
                    }
                };
                let input_stream = match input_stream {
                    Ok(stream) => stream,
                    Err(error) => { let _ = ready_tx.send(Err(format!("Could not open microphone input: {error}"))); return; }
                };
                if let Err(error) = input_stream.play() {
                    let _ = ready_tx.send(Err(format!("Could not start microphone input: {error}")));
                    return;
                }
                let virtual_handle = outputs.iter().find(|(_,_,_,is_virtual)| *is_virtual).map(|(_,handle,_,_)| handle);
                if let Some(handle) = virtual_handle {
                    match Sink::try_new(handle) {
                        Ok(sink) => {
                            sink.set_volume(if initially_muted { 0.0 } else { config.microphone_gain.clamp(0.0,1.0) });
                            let microphone_source = MicrophoneSource {
                                buffer,
                                local_buffer: VecDeque::with_capacity(256),
                                sample_rate,
                            };
                            if config.limiter_enabled {
                                sink.append(PeakLimiter::new(microphone_source));
                            } else {
                                sink.append(microphone_source);
                            }
                            mic_sink = Some(sink);
                            mic_stream = Some(input_stream);
                        }
                        Err(error) => { let _ = ready_tx.send(Err(format!("Could not mix microphone into virtual output: {error}"))); return; }
                    }
                }
            }
            let _mic_stream = mic_stream;
            let _ = ready_tx.send(Ok(()));
            let mut sinks: HashMap<String, ActivePlayback> = HashMap::new();
            let mut muted = initially_muted;
            let mut current_microphone_gain = config.microphone_gain;

            while let Ok(command) = receiver.recv() {
                match command {
                    AudioCommand::Play { id, path, volume, reply } => {
                        let result = if muted {
                            Err("Emergency mute is active".to_string())
                        } else {
                            (|| {
                                let mut next_sinks = Vec::new();
                                for (_, handle, bus_gain, _) in &outputs {
                                    let file = File::open(&path).map_err(|e| format!("Cannot open audio file: {e}"))?;
                                    let source = (Decoder::new(BufReader::new(file)).map_err(|e| format!("Unsupported or invalid audio file: {e}"))?).convert_samples::<f32>();
                                    let sink = Sink::try_new(handle).map_err(|e| format!("Audio playback failed: {e}"))?;
                                    sink.set_volume((volume * *bus_gain).clamp(0.0, 1.0));
                                    if config.limiter_enabled { sink.append(PeakLimiter::new(source)); }
                                    else { sink.append(source); }
                                    next_sinks.push(sink);
                                }
                                if next_sinks.is_empty() { return Err("No audio output is active.".into()); }
                                if let Some(old) = sinks.remove(&id) { for sink in old.sinks { sink.stop(); } }
                                sinks.insert(id, ActivePlayback { sinks: next_sinks, sound_volume: volume });
                                Ok(())
                            })()
                        };
                        let _ = reply.send(result);
                    }
                    AudioCommand::Trigger { id, path, volume, mode, pressed, reply } => {
                        let result = (|| {
                            if mode == "hold" && !pressed {
                                if let Some(active) = sinks.remove(&id) { for sink in active.sinks { sink.stop(); } }
                                return Ok(());
                            }
                            if !pressed { return Ok(()); }
                            if muted { return Err("Emergency mute is active".to_string()); }

                            if mode == "toggle" {
                                if let Some(active) = sinks.get(&id) {
                                    if active.sinks.first().map(|s| !s.empty()).unwrap_or(false) {
                                        let should_play = active.sinks.first().map(|s| s.is_paused()).unwrap_or(false);
                                        for sink in &active.sinks { if should_play { sink.play(); } else { sink.pause(); } }
                                        return Ok(());
                                    }
                                }
                            }
                            if mode == "queue" {
                                if let Some(active) = sinks.get(&id) {
                                    if active.sinks.first().map(|s| !s.empty()).unwrap_or(false) {
                                        for sink in &active.sinks {
                                            let file = File::open(&path).map_err(|e| format!("Cannot open audio file: {e}"))?;
                                            let source = (Decoder::new(BufReader::new(file)).map_err(|e| format!("Unsupported or invalid audio file: {e}"))?).convert_samples::<f32>();
                                            if config.limiter_enabled {
                                                sink.append(PeakLimiter::new(source));
                                            } else {
                                                sink.append(source);
                                            }
                                        }
                                        return Ok(());
                                    }
                                }
                            }

                            let mut next_sinks = Vec::new();
                            for (_, handle, bus_gain, _) in &outputs {
                                let file = File::open(&path).map_err(|e| format!("Cannot open audio file: {e}"))?;
                                let source = (Decoder::new(BufReader::new(file)).map_err(|e| format!("Unsupported or invalid audio file: {e}"))?).convert_samples::<f32>();
                                let sink = Sink::try_new(handle).map_err(|e| format!("Audio playback failed: {e}"))?;
                                sink.set_volume((volume * *bus_gain).clamp(0.0, 1.0));
                                if config.limiter_enabled {
                                    if mode == "loop" { sink.append(PeakLimiter::new(source.repeat_infinite())); }
                                    else { sink.append(PeakLimiter::new(source)); }
                                } else if mode == "loop" { sink.append(source.repeat_infinite()); }
                                else { sink.append(source); }
                                next_sinks.push(sink);
                            }
                            if let Some(old) = sinks.remove(&id) { for sink in old.sinks { sink.stop(); } }
                            sinks.insert(id, ActivePlayback { sinks: next_sinks, sound_volume: volume });
                            Ok(())
                        })();
                        let _ = reply.send(result);
                    }
                    AudioCommand::StopOne(id) => {
                        if let Some(active) = sinks.remove(&id) { for sink in active.sinks { sink.stop(); } }
                    }
                    AudioCommand::StopAll => {
                        for (_, active) in sinks.drain() { for sink in active.sinks { sink.stop(); } }
                    }
                    AudioCommand::SetMuted(value) => {
                        muted = value;
                        if muted { for (_, active) in sinks.drain() { for sink in active.sinks { sink.stop(); } } }
                        if let Some(sink) = mic_sink.as_ref() {
                            sink.set_volume(if muted { 0.0 } else { current_microphone_gain.clamp(0.0,1.0) });
                        }
                    }
                    AudioCommand::UpdateGains { personal_gain, virtual_gain, microphone_gain } => {
                        current_microphone_gain = microphone_gain;
                        for (_, _, gain, is_virtual) in &mut outputs {
                            *gain = if *is_virtual { virtual_gain } else { personal_gain };
                        }
                        for active in sinks.values_mut() {
                            for (sink, (_, _, gain, _)) in active.sinks.iter().zip(outputs.iter()) {
                                sink.set_volume((active.sound_volume * *gain).clamp(0.0,1.0));
                            }
                        }
                        if let Some(sink) = mic_sink.as_ref() { sink.set_volume(if muted { 0.0 } else { microphone_gain.clamp(0.0,1.0) }); }
                    }
                }
            }
        }).map_err(|e| format!("Could not start audio worker: {e}"))?;
        ready_rx.recv().map_err(|e| format!("Audio worker stopped during startup: {e}"))??;
        Ok(Self { sender, config: engine_config, muted_state, recovery_requested })
    }

    fn take_recovery_request(&self) -> bool {
        self.recovery_requested.swap(false, Ordering::AcqRel)
    }

    fn reconnect(&mut self) -> Result<(), String> {
        let muted = self.muted_state.load(Ordering::Acquire);
        let replacement = Self::new(self.config.clone(), muted)?;
        *self = replacement;
        Ok(())
    }

    fn play_once(&self, id: String, path: PathBuf, volume: f32) -> Result<(), String> {
        let (reply_tx, reply_rx) = mpsc::sync_channel(1);
        self.sender.send(AudioCommand::Play { id, path, volume, reply: reply_tx })
            .map_err(|e| format!("Audio worker unavailable: {e}"))?;
        reply_rx.recv().map_err(|e| format!("Audio worker did not return playback status: {e}"))?
    }

    fn play(&mut self, id: String, path: PathBuf, volume: f32) -> Result<(), String> {
        match self.play_once(id.clone(), path.clone(), volume) {
            Err(error) if self.config.auto_reconnect && (error.starts_with("Audio playback failed:") || error.starts_with("Audio worker unavailable:") || error.starts_with("Audio worker did not return")) => {
                self.reconnect()?;
                self.play_once(id, path, volume)
            }
            result => result,
        }
    }

    fn trigger_once(&self, id: String, path: PathBuf, volume: f32, mode: String, pressed: bool) -> Result<(), String> {
        let (reply_tx, reply_rx) = mpsc::sync_channel(1);
        self.sender.send(AudioCommand::Trigger { id, path, volume, mode, pressed, reply: reply_tx })
            .map_err(|e| format!("Audio worker unavailable: {e}"))?;
        reply_rx.recv().map_err(|e| format!("Audio worker did not return trigger status: {e}"))?
    }

    fn trigger(&mut self, id: String, path: PathBuf, volume: f32, mode: String, pressed: bool) -> Result<(), String> {
        match self.trigger_once(id.clone(), path.clone(), volume, mode.clone(), pressed) {
            Err(error) if pressed && self.config.auto_reconnect && (error.starts_with("Audio playback failed:") || error.starts_with("Audio worker unavailable:") || error.starts_with("Audio worker did not return")) => {
                self.reconnect()?;
                self.trigger_once(id, path, volume, mode, pressed)
            }
            result => result,
        }
    }

    fn stop_one(&self, id: String) { let _ = self.sender.send(AudioCommand::StopOne(id)); }
    fn stop_all(&self) { let _ = self.sender.send(AudioCommand::StopAll); }
    fn set_muted(&self, muted: bool) {
        self.muted_state.store(muted, Ordering::Release);
        let _ = self.sender.send(AudioCommand::SetMuted(muted));
    }
    fn update_gains(&self, personal_gain: f32, virtual_gain: f32, microphone_gain: f32) {
        let _ = self.sender.send(AudioCommand::UpdateGains { personal_gain, virtual_gain, microphone_gain });
    }
}

struct AppState {
    db: Mutex<Connection>,
    audio: Mutex<Option<AudioEngine>>,
    data_dir: PathBuf,
    emergency_muted: Mutex<bool>,
    portable: bool,
}

#[derive(Serialize, Deserialize)]
struct NewLocalSoundInput {
    board_id: String,
    name: String,
    category: String,
    file_path: String,
    hotkey: Option<String>,
    mouse_button: Option<String>,
    playback_mode: String,
    volume: f64,
    icon_name: String,
}

#[derive(Deserialize)]
struct EditWavInput {
    source_path: String,
    destination_path: String,
    trim_start_ms: u64,
    trim_end_ms: Option<u64>,
    fade_in_ms: u64,
    fade_out_ms: u64,
    normalize: bool,
    speed_ratio: f64,
    gain_db: f64,
    remove_silence: bool,
    silence_threshold_db: f64,
}

#[derive(Deserialize)]
struct NewGameProfileInput {
    name: String,
    executable_name: String,
    board_id: String,
    virtual_mic_enabled: bool,
    personal_audio_enabled: bool,
    voice_triggers_enabled: bool,
}

#[derive(Deserialize)]
struct UpdateSoundInput {
    id: String,
    name: Option<String>,
    category: Option<String>,
    volume: Option<f64>,
    hotkey: Option<Option<String>>,
    mouse_button: Option<Option<String>>,
    playback_mode: Option<String>,
    is_favorite: Option<bool>,
}

fn default_settings() -> Value {
    json!({
      "general":{"launch_on_startup":false,"start_minimized_to_tray":false,"minimize_to_tray_on_close":true,"check_updates_automatically":true,"confirm_before_quit":false,"active_board_id":"board-main"},
      "appearance":{"theme":"obsidian_crimson","accent_color":"#E11D48","compact_tile_mode":false,"show_shortcut_badges":true,"reduce_animations":false,"sidebar_collapsed":false},
      "audio":{"master_volume":90,"sound_effects_volume":85,"personal_output_volume":85,"virtual_mic_volume":80,"personal_output_device":"Default Windows Playback Device","virtual_mic_device":"CABLE Input (VB-Audio Virtual Cable)","route_to_personal":true,"route_to_virtual_mic":false,"limiter_enabled":true,"sample_rate_hz":48000,"latency_ms":30,"auto_reconnect_devices":true},
      "microphone":{"input_device":"Default Windows Microphone","passthrough_enabled":false,"real_mic_volume":95,"noise_gate_enabled":true,"noise_gate_threshold_db":-48,"monitor_self":false},
      "hotkeys":{"toggle_window_shortcut":"Ctrl+Shift+S","stop_all_shortcut":"Ctrl+Shift+X","emergency_mute_shortcut":"Ctrl+Shift+M","global_hotkeys_enabled":false,"enable_mouse_buttons":false,"prevent_shortcut_conflicts":true},
      "game_detection":{"auto_switch_profiles":false,"scan_interval_ms":2000,"fallback_profile_id":"profile-default","notify_on_profile_switch":true},
      "storage":{"cache_limit_mb":512,"reference_local_files_in_place":true,"auto_clean_unused_cache":false},
      "performance":{"background_low_power_mode":true,"hardware_acceleration":true,"max_simultaneous_sounds":16},
      "advanced":{"restore_after_sleep":true,"diagnostic_logging":false,"portable_data_override":false}
    })
}

fn now() -> String { Utc::now().to_rfc3339() }

fn audio_routing_config_from_settings(settings: &Value) -> AudioRoutingConfig {
    let master = settings.pointer("/audio/master_volume").and_then(Value::as_f64).unwrap_or(90.0) / 100.0;
    let effects = settings.pointer("/audio/sound_effects_volume").and_then(Value::as_f64).unwrap_or(85.0) / 100.0;
    let personal = settings.pointer("/audio/personal_output_volume").and_then(Value::as_f64).unwrap_or(85.0) / 100.0;
    let virtual_output = settings.pointer("/audio/virtual_mic_volume").and_then(Value::as_f64).unwrap_or(80.0) / 100.0;
    AudioRoutingConfig {
        personal_device: settings.pointer("/audio/personal_output_device").and_then(Value::as_str).unwrap_or("Default Windows Playback Device").to_string(),
        virtual_device: settings.pointer("/audio/virtual_mic_device").and_then(Value::as_str).unwrap_or("CABLE Input (VB-Audio Virtual Cable)").to_string(),
        route_to_personal: settings.pointer("/audio/route_to_personal").and_then(Value::as_bool).unwrap_or(true),
        route_to_virtual: settings.pointer("/audio/route_to_virtual_mic").and_then(Value::as_bool).unwrap_or(false),
        personal_gain: (master * effects * personal).clamp(0.0,1.0) as f32,
        virtual_gain: (master * effects * virtual_output).clamp(0.0,1.0) as f32,
        microphone_device: settings.pointer("/microphone/input_device").and_then(Value::as_str).unwrap_or("Default Windows Microphone").to_string(),
        microphone_enabled: settings.pointer("/microphone/passthrough_enabled").and_then(Value::as_bool).unwrap_or(false),
        microphone_gain: settings.pointer("/microphone/real_mic_volume").and_then(Value::as_f64).unwrap_or(95.0).clamp(0.0,100.0) as f32 / 100.0,
        noise_gate_enabled: settings.pointer("/microphone/noise_gate_enabled").and_then(Value::as_bool).unwrap_or(false),
        noise_gate_threshold: 10f32.powf(settings.pointer("/microphone/noise_gate_threshold_db").and_then(Value::as_f64).unwrap_or(-48.0) as f32 / 20.0),
        latency_ms: settings.pointer("/audio/latency_ms").and_then(Value::as_u64).unwrap_or(30).clamp(10,200) as u32,
        limiter_enabled: settings.pointer("/audio/limiter_enabled").and_then(Value::as_bool).unwrap_or(true),
        auto_reconnect: settings.pointer("/audio/auto_reconnect_devices").and_then(Value::as_bool).unwrap_or(true),
    }
}

fn audio_routing_config(db: &Connection) -> AudioRoutingConfig {
    let raw = db.query_row("SELECT json FROM settings WHERE id=1", [], |r| r.get::<_,String>(0)).unwrap_or_default();
    let settings: Value = serde_json::from_str(&raw).unwrap_or_default();
    let mut config = audio_routing_config_from_settings(&settings);
    let profile_routes: Option<(String,i64,i64)> = db.query_row(
        "SELECT id,personal_audio_enabled,virtual_mic_enabled FROM game_profiles WHERE is_active=1 LIMIT 1",
        [],
        |r| Ok((r.get(0)?,r.get(1)?,r.get(2)?))
    ).optional().ok().flatten();
    // The built-in desktop profile follows the global mixer switches. Custom game
    // profiles can further restrict which output buses receive soundboard audio.
    if let Some((profile_id,personal_enabled,virtual_enabled)) = profile_routes {
        if profile_id != "profile-default" {
            config.route_to_personal &= personal_enabled != 0;
            config.route_to_virtual &= virtual_enabled != 0;
        }
    }
    config
}

fn init_database(path: &PathBuf) -> Result<Connection, String> {
    let conn = Connection::open(path).map_err(|e| e.to_string())?;
    conn.execute_batch("
      PRAGMA foreign_keys=ON;
      PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK(id=1), json TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS soundboards (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL, accent_color TEXT NOT NULL, sort_order INTEGER NOT NULL, created_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sounds (id TEXT PRIMARY KEY, board_id TEXT NOT NULL, name TEXT NOT NULL, category TEXT NOT NULL, source_type TEXT NOT NULL, source_label TEXT NOT NULL, file_path TEXT, duration_ms INTEGER NOT NULL DEFAULT 0, volume REAL NOT NULL DEFAULT 1, hotkey TEXT, mouse_button TEXT, playback_mode TEXT NOT NULL DEFAULT 'tap', is_favorite INTEGER NOT NULL DEFAULT 0, icon_name TEXT NOT NULL DEFAULT 'zap', play_count INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, FOREIGN KEY(board_id) REFERENCES soundboards(id) ON DELETE CASCADE);
      CREATE TABLE IF NOT EXISTS game_profiles (id TEXT PRIMARY KEY, name TEXT NOT NULL, executable_name TEXT NOT NULL, board_id TEXT NOT NULL, virtual_mic_enabled INTEGER NOT NULL DEFAULT 0, personal_audio_enabled INTEGER NOT NULL DEFAULT 1, voice_triggers_enabled INTEGER NOT NULL DEFAULT 0, is_active INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
    ").map_err(|e| e.to_string())?;
    let count: i64 = conn.query_row("SELECT COUNT(*) FROM soundboards", [], |r| r.get(0)).map_err(|e| e.to_string())?;
    if count == 0 {
        conn.execute("INSERT INTO soundboards VALUES (?1,?2,?3,?4,?5,?6)", params!["board-main","Main Board","Primary soundboard","#E11D48",1,now()]).map_err(|e| e.to_string())?;
        conn.execute("INSERT INTO soundboards VALUES (?1,?2,?3,?4,?5,?6)", params!["board-valorant","Valorant Sounds","Tactical callouts and reactions","#F43F5E",2,now()]).map_err(|e| e.to_string())?;
    }
    let settings_count: i64 = conn.query_row("SELECT COUNT(*) FROM settings", [], |r| r.get(0)).map_err(|e| e.to_string())?;
    if settings_count == 0 {
        conn.execute("INSERT INTO settings(id,json) VALUES(1,?1)", params![default_settings().to_string()]).map_err(|e| e.to_string())?;
    }
    let profile_count: i64 = conn.query_row("SELECT COUNT(*) FROM game_profiles", [], |r| r.get(0)).map_err(|e| e.to_string())?;
    if profile_count == 0 {
        conn.execute("INSERT INTO game_profiles VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)", params!["profile-default","Default Desktop","explorer.exe","board-main",0,1,0,1,now()]).map_err(|e| e.to_string())?;
    }
    Ok(conn)
}

fn row_sound(row: &rusqlite::Row<'_>) -> rusqlite::Result<Value> {
    Ok(json!({
      "id":row.get::<_,String>(0)?,"board_id":row.get::<_,String>(1)?,"name":row.get::<_,String>(2)?,
      "category":row.get::<_,String>(3)?,"source_type":row.get::<_,String>(4)?,"source_label":row.get::<_,String>(5)?,
      "file_path":row.get::<_,Option<String>>(6)?,"duration_ms":row.get::<_,i64>(7)?,"volume":row.get::<_,f64>(8)?,
      "hotkey":row.get::<_,Option<String>>(9)?,"mouse_button":row.get::<_,Option<String>>(10)?,
      "playback_mode":row.get::<_,String>(11)?,"is_favorite":row.get::<_,i64>(12)? != 0,
      "icon_name":row.get::<_,String>(13)?,"play_count":row.get::<_,i64>(14)?,"created_at":row.get::<_,String>(15)?
    }))
}

#[tauri::command]
fn get_audio_devices() -> Result<Vec<Value>,String> {
    use cpal::traits::{DeviceTrait,HostTrait};
    let host = cpal::default_host();
    let default_output = host.default_output_device().and_then(|d|d.name().ok());
    let default_input = host.default_input_device().and_then(|d|d.name().ok());
    let mut devices = Vec::new();
    if let Ok(outputs) = host.output_devices() {
        for device in outputs {
            if let Ok(name) = device.name() {
                devices.push(json!({"name":name,"direction":"output","is_default":default_output.as_deref()==Some(name.as_str())}));
            }
        }
    }
    if let Ok(inputs) = host.input_devices() {
        for device in inputs {
            if let Ok(name) = device.name() {
                devices.push(json!({"name":name,"direction":"input","is_default":default_input.as_deref()==Some(name.as_str())}));
            }
        }
    }
    Ok(devices)
}

#[tauri::command]
fn get_runtime_info(state: State<'_, AppState>, app: tauri::AppHandle) -> Value {
    let hotkey_statuses = [
        ("toggle_window", "Ctrl+Shift+S", "CTRL+SHIFT+S"),
        ("stop_all", "Ctrl+Shift+X", "CTRL+SHIFT+X"),
        ("emergency_mute", "Ctrl+Shift+M", "CTRL+SHIFT+M"),
    ].iter().map(|(action, label, accelerator)| {
        let registered = app.global_shortcut().is_registered(*accelerator);
        json!({
            "action": action,
            "shortcut": label,
            "registered": registered,
            "error": if registered { Value::Null } else { json!("Could not register; this shortcut may already be in use.") }
        })
    }).collect::<Vec<_>>();
    json!({"version":env!("CARGO_PKG_VERSION"),"distribution_mode":if state.portable {"portable"} else {"installed"},
      "data_dir":state.data_dir.to_string_lossy(),"db_path":state.data_dir.join("soundbolt.db").to_string_lossy(),
      "os_platform":std::env::consts::OS,"arch":std::env::consts::ARCH,"started_minimized":false,
      "single_instance_protected":true,"autostart_enabled":app.autolaunch().is_enabled().unwrap_or(false),"emergency_muted":state.emergency_muted.lock().map(|value| *value).unwrap_or(false),
      "hotkey_statuses":hotkey_statuses})
}

#[tauri::command]
fn get_settings(state: State<'_, AppState>) -> Result<Value,String> {
    let db=state.db.lock().map_err(|e|e.to_string())?;
    let raw:String=db.query_row("SELECT json FROM settings WHERE id=1",[],|r|r.get(0)).map_err(|e|e.to_string())?;
    serde_json::from_str(&raw).map_err(|e|e.to_string())
}

#[tauri::command]
fn update_settings(settings: Value, state: State<'_, AppState>, app: tauri::AppHandle) -> Result<Value,String> {
    let db=state.db.lock().map_err(|e|e.to_string())?;
    let old_config = audio_routing_config(&db);
    db.execute("INSERT INTO settings(id,json) VALUES(1,?1) ON CONFLICT(id) DO UPDATE SET json=excluded.json",params![settings.to_string()]).map_err(|e|e.to_string())?;
    let new_config = audio_routing_config(&db);
    drop(db);
    let device_config_changed = old_config.personal_device != new_config.personal_device
        || old_config.virtual_device != new_config.virtual_device
        || old_config.route_to_personal != new_config.route_to_personal
        || old_config.route_to_virtual != new_config.route_to_virtual
        || old_config.microphone_device != new_config.microphone_device
        || old_config.microphone_enabled != new_config.microphone_enabled
        || old_config.noise_gate_enabled != new_config.noise_gate_enabled
        || old_config.latency_ms != new_config.latency_ms
        || old_config.limiter_enabled != new_config.limiter_enabled
        || old_config.auto_reconnect != new_config.auto_reconnect
        || (old_config.noise_gate_threshold - new_config.noise_gate_threshold).abs() > f32::EPSILON;
    // Keep the mute state locked while replacing the engine so a concurrent
    // emergency-mute action cannot be lost between reading and applying it.
    if let Ok(muted) = state.emergency_muted.lock() {
        if let Ok(mut audio) = state.audio.lock() {
            if device_config_changed {
                *audio = None;
                if new_config.route_to_virtual && new_config.microphone_enabled {
                    match AudioEngine::new(new_config.clone(), *muted) {
                        Ok(engine) => *audio = Some(engine),
                        Err(error) => eprintln!("Soundbolt microphone passthrough: {error}"),
                    }
                }
            } else if let Some(engine) = audio.as_ref() {
                engine.update_gains(new_config.personal_gain,new_config.virtual_gain,new_config.microphone_gain);
            }
        }
    }
    let launch = settings.pointer("/general/launch_on_startup").and_then(Value::as_bool).unwrap_or(false);
    if launch { app.autolaunch().enable().map_err(|e|e.to_string())?; }
    else { app.autolaunch().disable().map_err(|e|e.to_string())?; }
    app.emit("soundbolt://settings-updated", settings.clone()).ok();
    Ok(settings)
}

#[tauri::command]
fn reset_settings(state: State<'_, AppState>, app: tauri::AppHandle) -> Result<Value,String> {
    let settings=default_settings();
    let db=state.db.lock().map_err(|e|e.to_string())?;
    db.execute("UPDATE settings SET json=?1 WHERE id=1",params![settings.to_string()]).map_err(|e|e.to_string())?;
    drop(db);
    if let Ok(mut audio) = state.audio.lock() { *audio = None; };
    app.autolaunch().disable().map_err(|e| format!("Settings were reset, but startup registration could not be disabled: {e}"))?;
    app.emit("soundbolt://settings-updated", settings.clone()).map_err(|e| e.to_string())?;
    Ok(settings)
}

#[tauri::command]
fn export_settings_json(state: State<'_, AppState>) -> Result<String,String> {
    let db=state.db.lock().map_err(|e|e.to_string())?;
    db.query_row("SELECT json FROM settings WHERE id=1",[],|r|r.get(0)).map_err(|e|e.to_string())
}

#[tauri::command]
fn import_settings_json(json: String, state: State<'_, AppState>, app: tauri::AppHandle) -> Result<Value,String> {
    let value:Value=serde_json::from_str(&json).map_err(|e|format!("Invalid settings JSON: {e}"))?;
    update_settings(value.clone(),state,app)?;
    Ok(value)
}

#[tauri::command]
fn set_emergency_mute(muted: bool, state: State<'_, AppState>, app: tauri::AppHandle) -> Result<bool,String> {
    *state.emergency_muted.lock().map_err(|e|e.to_string())?=muted;
    if let Ok(mut audio)=state.audio.lock() { if let Some(engine)=audio.as_mut() { engine.set_muted(muted); } }
    app.emit("soundbolt://emergency-mute",muted).ok();
    Ok(muted)
}

#[tauri::command]
fn hide_to_tray(app: tauri::AppHandle) -> Result<(),String> {
    if let Some(window)=app.get_webview_window("main") { window.hide().map_err(|e|e.to_string())?; }
    Ok(())
}

#[tauri::command]
fn quit_app(app: tauri::AppHandle) { app.exit(0); }

#[tauri::command]
fn get_soundboards(state: State<'_, AppState>) -> Result<Vec<Value>,String> {
    let db=state.db.lock().map_err(|e|e.to_string())?;
    let mut stmt=db.prepare("SELECT id,name,description,accent_color,sort_order,created_at FROM soundboards ORDER BY sort_order").map_err(|e|e.to_string())?;
    let rows=stmt.query_map([],|r|Ok(json!({"id":r.get::<_,String>(0)?,"name":r.get::<_,String>(1)?,"description":r.get::<_,String>(2)?,"accent_color":r.get::<_,String>(3)?,"sort_order":r.get::<_,i64>(4)?,"created_at":r.get::<_,String>(5)?}))).map_err(|e|e.to_string())?;
    rows.collect::<Result<Vec<_>,_>>().map_err(|e|e.to_string())
}

#[tauri::command]
fn create_soundboard(name:String,description:String,accent_color:String,state:State<'_,AppState>) -> Result<Value,String> {
    let id=format!("board-{}",Uuid::new_v4());
    let db=state.db.lock().map_err(|e|e.to_string())?;
    let order:i64=db.query_row("SELECT COALESCE(MAX(sort_order),0)+1 FROM soundboards",[],|r|r.get(0)).map_err(|e|e.to_string())?;
    let created=now();
    db.execute("INSERT INTO soundboards VALUES(?1,?2,?3,?4,?5,?6)",params![id,name,description,accent_color,order,created]).map_err(|e|e.to_string())?;
    Ok(json!({"id":id,"name":name,"description":description,"accent_color":accent_color,"sort_order":order,"created_at":created}))
}

#[tauri::command]
fn get_sounds(board_id:Option<String>,state:State<'_,AppState>) -> Result<Vec<Value>,String> {
    let db=state.db.lock().map_err(|e|e.to_string())?;
    let sql="SELECT id,board_id,name,category,source_type,source_label,file_path,duration_ms,volume,hotkey,mouse_button,playback_mode,is_favorite,icon_name,play_count,created_at FROM sounds WHERE (?1 IS NULL OR board_id=?1) ORDER BY created_at DESC";
    let mut stmt=db.prepare(sql).map_err(|e|e.to_string())?;
    let rows=stmt.query_map(params![board_id],row_sound).map_err(|e|e.to_string())?;
    rows.collect::<Result<Vec<_>,_>>().map_err(|e|e.to_string())
}

#[tauri::command]
fn add_local_sound(input:NewLocalSoundInput,state:State<'_,AppState>,app:tauri::AppHandle) -> Result<Value,String> {
    let id=format!("snd-{}",Uuid::new_v4());
    let created=now();
    let file=PathBuf::from(&input.file_path);
    if !file.is_file() { return Err("The selected audio file no longer exists.".into()); }
    let label=file.extension().and_then(|x|x.to_str()).unwrap_or("Audio").to_uppercase();
    let audio_file = File::open(&file).map_err(|e| format!("Could not open selected audio file: {e}"))?;
    let decoder = Decoder::new(BufReader::new(audio_file))
        .map_err(|e| format!("Unsupported or invalid audio file: {e}"))?;
    let duration_ms = decoder.total_duration()
        .map(|duration| duration.as_millis().min(i64::MAX as u128) as i64)
        .unwrap_or(0);
    let db=state.db.lock().map_err(|e|e.to_string())?;
    if let Some(button) = input.mouse_button.as_deref().filter(|value| !value.trim().is_empty()) {
        let duplicate: i64 = db.query_row(
            "SELECT COUNT(*) FROM sounds WHERE board_id=?1 AND lower(trim(mouse_button))=lower(trim(?2))",
            params![input.board_id,button], |r| r.get(0)
        ).map_err(|e| e.to_string())?;
        if duplicate > 0 { return Err(format!("{button} is already assigned on this soundboard.")); }
    }
    if let Some(hotkey) = input.hotkey.as_deref().filter(|value| !value.trim().is_empty()) {
        let duplicate: i64 = db.query_row(
            "SELECT COUNT(*) FROM sounds WHERE board_id=?1 AND lower(trim(hotkey))=lower(trim(?2))",
            params![input.board_id,hotkey], |r| r.get(0)
        ).map_err(|e| e.to_string())?;
        if duplicate > 0 { return Err(format!("The shortcut {hotkey} is already assigned on this soundboard.")); }
        let registered_elsewhere: i64 = db.query_row(
            "SELECT COUNT(*) FROM sounds WHERE lower(trim(hotkey))=lower(trim(?1))",
            params![hotkey], |r| r.get(0)
        ).map_err(|e| e.to_string())?;
        if registered_elsewhere == 0 {
            app.global_shortcut().register(hotkey).map_err(|e| format!("Could not register sound shortcut {hotkey}: {e}"))?;
        }
    }
    db.execute("INSERT INTO sounds(id,board_id,name,category,source_type,source_label,file_path,duration_ms,volume,hotkey,mouse_button,playback_mode,icon_name,created_at) VALUES(?1,?2,?3,?4,'local',?5,?6,?7,?8,?9,?10,?11,?12,?13)",
      params![id,input.board_id,input.name,input.category,label,input.file_path,duration_ms,input.volume,input.hotkey,input.mouse_button,input.playback_mode,input.icon_name,created]).map_err(|e|e.to_string())?;
    Ok(json!({"id":id,"board_id":input.board_id,"name":input.name,"category":input.category,"source_type":"local","source_label":label,"file_path":input.file_path,"duration_ms":duration_ms,"volume":input.volume,"hotkey":input.hotkey,"mouse_button":input.mouse_button,"playback_mode":input.playback_mode,"is_favorite":false,"icon_name":input.icon_name,"play_count":0,"created_at":created}))
}

#[tauri::command]
fn update_sound(patch:UpdateSoundInput,state:State<'_,AppState>,app:tauri::AppHandle) -> Result<Value,String> {
    let db=state.db.lock().map_err(|e|e.to_string())?;
    let (old_hotkey, old_mouse_button, board_id): (Option<String>,Option<String>,String) = db.query_row("SELECT hotkey,mouse_button,board_id FROM sounds WHERE id=?1",params![patch.id],|r|Ok((r.get(0)?,r.get(1)?,r.get(2)?)))
        .optional().map_err(|e|e.to_string())?.ok_or_else(||"Sound not found".to_string())?;
    if let Some(next_button) = patch.mouse_button.as_ref().and_then(|value| value.as_deref()).filter(|value| !value.trim().is_empty()) {
        if old_mouse_button.as_deref().map(normalize_shortcut).as_deref() != Some(normalize_shortcut(next_button).as_str()) {
            let duplicate: i64 = db.query_row(
                "SELECT COUNT(*) FROM sounds WHERE id<>?1 AND board_id=?2 AND lower(trim(mouse_button))=lower(trim(?3))",
                params![patch.id,board_id,next_button], |r| r.get(0)
            ).map_err(|e| e.to_string())?;
            if duplicate > 0 { return Err(format!("{next_button} is already assigned to another sound on this soundboard.")); }
        }
    }
    if let Some(next_hotkey) = patch.hotkey.as_ref() {
        if let Some(hotkey) = next_hotkey.as_deref().filter(|value| !value.trim().is_empty()) {
            let duplicate: i64 = db.query_row(
                "SELECT COUNT(*) FROM sounds WHERE id<>?1 AND board_id=?2 AND lower(trim(hotkey))=lower(trim(?3))",
                params![patch.id,board_id,hotkey], |r| r.get(0)
            ).map_err(|e|e.to_string())?;
            if duplicate > 0 { return Err(format!("The shortcut {hotkey} is already assigned to another sound.")); }
            if old_hotkey.as_deref().map(normalize_shortcut) != Some(normalize_shortcut(hotkey)) {
                let already_registered: i64 = db.query_row(
                    "SELECT COUNT(*) FROM sounds WHERE lower(trim(hotkey))=lower(trim(?1)) AND id<>?2",
                    params![hotkey,patch.id], |r|r.get(0)
                ).map_err(|e|e.to_string())?;
                if already_registered == 0 {
                    app.global_shortcut().register(hotkey).map_err(|e| format!("Could not register sound shortcut {hotkey}: {e}"))?;
                }
            }
        }
    }
    if let Some(v)=patch.name {db.execute("UPDATE sounds SET name=?1 WHERE id=?2",params![v,patch.id]).map_err(|e|e.to_string())?;}
    if let Some(v)=patch.category {db.execute("UPDATE sounds SET category=?1 WHERE id=?2",params![v,patch.id]).map_err(|e|e.to_string())?;}
    if let Some(v)=patch.volume {db.execute("UPDATE sounds SET volume=?1 WHERE id=?2",params![v,patch.id]).map_err(|e|e.to_string())?;}
    if let Some(v)=patch.hotkey {db.execute("UPDATE sounds SET hotkey=?1 WHERE id=?2",params![v,patch.id]).map_err(|e|e.to_string())?;}
    if let Some(v)=patch.mouse_button {db.execute("UPDATE sounds SET mouse_button=?1 WHERE id=?2",params![v,patch.id]).map_err(|e|e.to_string())?;}
    if let Some(v)=patch.playback_mode {db.execute("UPDATE sounds SET playback_mode=?1 WHERE id=?2",params![v,patch.id]).map_err(|e|e.to_string())?;}
    if let Some(v)=patch.is_favorite {db.execute("UPDATE sounds SET is_favorite=?1 WHERE id=?2",params![if v {1} else {0},patch.id]).map_err(|e|e.to_string())?;}
    let mut stmt=db.prepare("SELECT id,board_id,name,category,source_type,source_label,file_path,duration_ms,volume,hotkey,mouse_button,playback_mode,is_favorite,icon_name,play_count,created_at FROM sounds WHERE id=?1").map_err(|e|e.to_string())?;
    let updated = stmt.query_row(params![patch.id],row_sound).map_err(|e|e.to_string())?;
    drop(stmt);
    if let Some(old) = old_hotkey {
        let next = updated.get("hotkey").and_then(Value::as_str);
        if next.map(normalize_shortcut) != Some(normalize_shortcut(&old)) {
            let still_used: i64 = db.query_row("SELECT COUNT(*) FROM sounds WHERE lower(trim(hotkey))=lower(trim(?1)) AND id<>?2",params![old,patch.id],|r|r.get(0)).map_err(|e|e.to_string())?;
            if still_used == 0 { let _ = app.global_shortcut().unregister(old.as_str()); }
        }
    }
    Ok(updated)
}

#[tauri::command]
fn delete_sound(id:String,state:State<'_,AppState>,app:tauri::AppHandle) -> Result<(),String> {
    let db=state.db.lock().map_err(|e|e.to_string())?;
    let old_hotkey: Option<String> = db.query_row("SELECT hotkey FROM sounds WHERE id=?1",params![id],|r|r.get(0)).optional().map_err(|e|e.to_string())?.flatten();
    db.execute("DELETE FROM sounds WHERE id=?1",params![id]).map_err(|e|e.to_string())?;
    if let Some(old) = old_hotkey {
        let still_used: i64 = db.query_row("SELECT COUNT(*) FROM sounds WHERE lower(trim(hotkey))=lower(trim(?1))",params![old],|r|r.get(0)).map_err(|e|e.to_string())?;
        if still_used == 0 { let _ = app.global_shortcut().unregister(old.as_str()); }
    }
    Ok(())
}

#[tauri::command]
fn play_sound(id:String,state:State<'_,AppState>) -> Result<(),String> {
    let (path,volume,config):(String,f32,AudioRoutingConfig)={let db=state.db.lock().map_err(|e|e.to_string())?;
      let (path,volume):(String,f64)=db.query_row("SELECT file_path,volume FROM sounds WHERE id=?1",params![id],|r|Ok((r.get::<_,Option<String>>(0)?.unwrap_or_default(),r.get(1)?))).map_err(|e|e.to_string())?;
      (path,volume as f32,audio_routing_config(&db))};
    if path.is_empty(){return Err("This sound has no local audio file.".into());}
    // Lock mute state before audio, matching the emergency-mute handler.
    let muted = state.emergency_muted.lock().map_err(|e|e.to_string())?;
    if *muted { return Err("Emergency mute is active".into()); }
    let mut guard=state.audio.lock().map_err(|e|e.to_string())?;
    if guard.is_none(){*guard=Some(AudioEngine::new(config,*muted)?);}
    drop(muted);
    let engine=guard.as_mut().unwrap();
    engine.play(id.clone(),PathBuf::from(path),volume)?;
    let db=state.db.lock().map_err(|e|e.to_string())?;
    db.execute("UPDATE sounds SET play_count=play_count+1 WHERE id=?1",params![id]).map_err(|e|e.to_string())?;
    Ok(())
}

#[tauri::command]
fn stop_sound(id:String,state:State<'_,AppState>) -> Result<(),String> {
    let mut audio=state.audio.lock().map_err(|e|e.to_string())?;
    if let Some(engine)=audio.as_mut(){engine.stop_one(id);}
    Ok(())
}

#[tauri::command]
fn stop_all_sounds(state:State<'_,AppState>,app:tauri::AppHandle) -> Result<(),String> {
    if let Ok(mut audio)=state.audio.lock(){if let Some(engine)=audio.as_mut(){engine.stop_all();}}
    app.emit("soundbolt://stop-all",()).ok();
    Ok(())
}

#[tauri::command]
fn get_game_profiles(state:State<'_,AppState>) -> Result<Vec<Value>,String> {
    let db=state.db.lock().map_err(|e|e.to_string())?;
    let mut stmt=db.prepare("SELECT id,name,executable_name,board_id,virtual_mic_enabled,personal_audio_enabled,voice_triggers_enabled,is_active,created_at FROM game_profiles ORDER BY name").map_err(|e|e.to_string())?;
    let rows=stmt.query_map([],|r|Ok(json!({"id":r.get::<_,String>(0)?,"name":r.get::<_,String>(1)?,"executable_name":r.get::<_,String>(2)?,"board_id":r.get::<_,String>(3)?,"virtual_mic_enabled":r.get::<_,i64>(4)?!=0,"personal_audio_enabled":r.get::<_,i64>(5)?!=0,"voice_triggers_enabled":r.get::<_,i64>(6)?!=0,"is_active":r.get::<_,i64>(7)?!=0,"created_at":r.get::<_,String>(8)?}))).map_err(|e|e.to_string())?;
    rows.collect::<Result<Vec<_>,_>>().map_err(|e|e.to_string())
}

#[tauri::command]
fn activate_game_profile(profile_id:String,state:State<'_,AppState>) -> Result<Vec<Value>,String> {
    let db=state.db.lock().map_err(|e|e.to_string())?;
    let board_id: String = db.query_row("SELECT board_id FROM game_profiles WHERE id=?1",params![profile_id],|r|r.get(0))
        .map_err(|e| format!("Game profile not found: {e}"))?;
    let tx = db.unchecked_transaction().map_err(|e|e.to_string())?;
    tx.execute("UPDATE game_profiles SET is_active=CASE WHEN id=?1 THEN 1 ELSE 0 END",params![profile_id]).map_err(|e|e.to_string())?;
    let mut settings: Value = tx.query_row("SELECT json FROM settings WHERE id=1",[],|r|r.get::<_,String>(0))
        .map_err(|e|e.to_string()).and_then(|raw|serde_json::from_str(&raw).map_err(|e|e.to_string()))?;
    settings["general"]["active_board_id"] = Value::String(board_id);
    tx.execute("UPDATE settings SET json=?1 WHERE id=1",params![settings.to_string()]).map_err(|e|e.to_string())?;
    tx.commit().map_err(|e|e.to_string())?;
    drop(db);
    reconfigure_audio_for_active_profile(&state);
    get_game_profiles(state)
}


fn reconfigure_audio_for_active_profile(state: &AppState) {
    let config = state.db.lock().ok().map(|db| audio_routing_config(&db));
    // Use the same lock order as the mute command (mute state, then engine)
    // so profile changes cannot recreate audio with a stale mute value.
    if let Ok(muted) = state.emergency_muted.lock() {
        if let Ok(mut audio) = state.audio.lock() {
            *audio = None;
            if let Some(config) = config.filter(|config| config.route_to_virtual && config.microphone_enabled) {
                match AudioEngine::new(config, *muted) {
                    Ok(engine) => *audio = Some(engine),
                    Err(error) => eprintln!("Soundbolt profile audio routing: {error}"),
                }
            }
        }
    }
}

fn stop_audio_state(state: &AppState) {
    if let Ok(mut audio) = state.audio.lock() {
        if let Some(engine) = audio.as_mut() { engine.stop_all(); }
    }
}

fn build_tray(app: &tauri::App) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Open Soundbolt", true, None::<&str>)?;
    let stop = MenuItem::with_id(app, "stop", "Stop all sounds", true, None::<&str>)?;
    let mute = MenuItem::with_id(app, "mute", "Emergency mute", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit Soundbolt", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &stop, &mute, &quit])?;
    let tray = TrayIconBuilder::new()
        .menu(&menu)
        .tooltip("Soundbolt")
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open" => {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            }
            "stop" => {
                let state = app.state::<AppState>();
                stop_audio_state(&state);
                let _ = app.emit("soundbolt://stop-all", ());
            }
            "mute" => {
                let state = app.state::<AppState>();
                if let Ok(mut muted) = state.emergency_muted.lock() {
                    *muted = !*muted;
                    if let Ok(mut audio) = state.audio.lock() {
                        if let Some(engine) = audio.as_mut() {
                            engine.set_muted(*muted);
                        }
                    }
                    let _ = app.emit("soundbolt://emergency-mute", *muted);
                };
            }
            "quit" => app.exit(0),
            _ => {}
        });
    if let Some(icon) = app.default_window_icon() {
        tray.icon(icon.clone()).build(app)?;
    } else {
        tray.build(app)?;
    }
    Ok(())
}

fn normalize_shortcut(value: &str) -> String {
    value.to_ascii_lowercase().replace(' ', "")
}

fn trigger_sound_shortcut(app: &tauri::AppHandle, shortcut: &str, pressed: bool) {
    let state = app.state::<AppState>();
    let sound = {
        let db = match state.db.lock() { Ok(db) => db, Err(_) => return };
        let active_board: String = match db.query_row("SELECT json_extract(json,'$.general.active_board_id') FROM settings WHERE id=1",[],|r|r.get(0)) {
            Ok(id) => id, Err(_) => return
        };
        let mut stmt = match db.prepare("SELECT id,file_path,volume,playback_mode,hotkey,mouse_button FROM sounds WHERE board_id=?1 AND (hotkey IS NOT NULL OR mouse_button IS NOT NULL)") {
            Ok(stmt) => stmt, Err(_) => return
        };
        let rows = match stmt.query_map(params![active_board], |r| Ok((
            r.get::<_,String>(0)?,
            r.get::<_,Option<String>>(1)?.unwrap_or_default(),
            r.get::<_,f64>(2)?,
            r.get::<_,String>(3)?,
            r.get::<_,Option<String>>(4)?,
            r.get::<_,Option<String>>(5)?
        ))) { Ok(rows) => rows, Err(_) => return };
        let matched = rows
            .filter_map(Result::ok)
            .find(|row| row.4.as_deref().map(normalize_shortcut).as_deref() == Some(normalize_shortcut(shortcut).as_str())
                || row.5.as_deref().map(normalize_shortcut).as_deref() == Some(normalize_shortcut(shortcut).as_str()));
        matched.map(|(id,path,volume,mode,_,_)| (id,path,volume as f32,mode,audio_routing_config(&db)))
    };
    let Some((id, path, volume, mode, config)) = sound else { return; };
    if path.is_empty() { return; }
    // Recheck mute while holding its lock through engine creation; the first
    // check would race with a mute toggle during sound lookup.
    let muted = match state.emergency_muted.lock() { Ok(muted) => muted, Err(_) => return };
    if *muted { return; }
    let mut audio = match state.audio.lock() { Ok(audio) => audio, Err(_) => return };
    if audio.is_none() {
        match AudioEngine::new(config,*muted) { Ok(engine) => *audio = Some(engine), Err(error) => { eprintln!("Soundbolt audio: {error}"); return; } }
    }
    drop(muted);
    if let Some(engine) = audio.as_mut() {
        if let Err(error) = engine.trigger(id.clone(), PathBuf::from(path), volume, mode.clone(), pressed) {
            if pressed { eprintln!("Soundbolt shortcut playback: {error}"); }
        } else if pressed {
            if let Ok(db) = state.db.lock() {
                let _ = db.execute("UPDATE sounds SET play_count=play_count+1 WHERE id=?1", params![id]);
            }
        }
    }
}

#[cfg(target_os = "windows")]
fn start_mouse_listener(app: tauri::AppHandle) {
    std::thread::Builder::new().name("soundbolt-mouse-hook".into()).spawn(move || {
        use rdev::{listen, Button, EventType};
        let callback_app = app.clone();
        if let Err(error) = listen(move |event| {
            let (name, pressed) = match event.event_type {
                EventType::ButtonPress(Button::Middle) => ("Middle Click", true),
                EventType::ButtonRelease(Button::Middle) => ("Middle Click", false),
                EventType::ButtonPress(Button::Unknown(1)) => ("Mouse 4", true),
                EventType::ButtonRelease(Button::Unknown(1)) => ("Mouse 4", false),
                EventType::ButtonPress(Button::Unknown(2)) => ("Mouse 5", true),
                EventType::ButtonRelease(Button::Unknown(2)) => ("Mouse 5", false),
                _ => return,
            };
            let state = callback_app.state::<AppState>();
            let enabled = state.db.lock().ok().and_then(|db| {
                db.query_row("SELECT json_extract(json,'$.hotkeys.enable_mouse_buttons') FROM settings WHERE id=1",[],|r|r.get::<_,bool>(0)).ok()
            }).unwrap_or(false);
            if !enabled { return; }
            trigger_sound_shortcut(&callback_app, name, pressed);
        }) {
            eprintln!("Soundbolt mouse listener stopped: {error:?}");
        }
    }).ok();
}

#[cfg(not(target_os = "windows"))]
fn start_mouse_listener(_app: tauri::AppHandle) {}

fn register_sound_shortcuts(app: &tauri::App) {
    let state = app.state::<AppState>();
    let shortcuts = {
        let db = match state.db.lock() { Ok(db) => db, Err(_) => return };
        let mut stmt = match db.prepare("SELECT DISTINCT hotkey FROM sounds WHERE hotkey IS NOT NULL AND trim(hotkey) <> ''") {
            Ok(stmt) => stmt, Err(_) => return
        };
        let rows = match stmt.query_map([], |r| r.get::<_,String>(0)) { Ok(rows) => rows, Err(_) => return };
        rows.filter_map(Result::ok).collect::<Vec<_>>()
    };
    for shortcut in shortcuts {
        if let Err(error) = app.global_shortcut().register(shortcut.as_str()) {
            eprintln!("Soundbolt: could not register sound shortcut {shortcut}: {error}");
        }
    }
}

fn register_default_shortcuts(app: &tauri::App) {
    for shortcut in ["CTRL+SHIFT+S", "CTRL+SHIFT+X", "CTRL+SHIFT+M"] {
        if let Err(error) = app.global_shortcut().register(shortcut) {
            eprintln!("Soundbolt: could not register {shortcut}: {error}");
        }
    }
    register_sound_shortcuts(app);
}


#[tauri::command]
fn create_game_profile(input: NewGameProfileInput, state: State<'_, AppState>) -> Result<Value,String> {
    let name = input.name.trim();
    let executable_input = input.executable_name.trim();
    let executable_name = executable_input.rsplit(|character| character == '\\' || character == '/').next().unwrap_or(executable_input).trim();
    if name.is_empty() { return Err("Enter a name for this game profile.".into()); }
    if executable_name.is_empty() || !executable_name.to_ascii_lowercase().ends_with(".exe") {
        return Err("Enter a Windows game executable name ending in .exe.".into());
    }
    if !input.personal_audio_enabled && !input.virtual_mic_enabled {
        return Err("Enable at least one audio output for this game profile.".into());
    }
    let id = format!("profile-{}", Uuid::new_v4());
    let created = now();
    let db = state.db.lock().map_err(|e| e.to_string())?;
    let board_exists: i64 = db.query_row("SELECT COUNT(*) FROM soundboards WHERE id=?1", params![input.board_id], |r| r.get(0)).map_err(|e| e.to_string())?;
    if board_exists == 0 { return Err("Select an existing soundboard for this profile.".into()); }
    let duplicate: i64 = db.query_row("SELECT COUNT(*) FROM game_profiles WHERE lower(executable_name)=lower(?1)", params![executable_name], |r| r.get(0)).map_err(|e| e.to_string())?;
    if duplicate > 0 { return Err("A game profile already uses this executable. Edit or delete that profile first.".into()); }
    db.execute("INSERT INTO game_profiles(id,name,executable_name,board_id,virtual_mic_enabled,personal_audio_enabled,voice_triggers_enabled,is_active,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7,0,?8)",
      params![id,name,executable_name,input.board_id,input.virtual_mic_enabled as i32,input.personal_audio_enabled as i32,input.voice_triggers_enabled as i32,created]).map_err(|e|e.to_string())?;
    Ok(json!({"id":id,"name":name,"executable_name":executable_name,"board_id":input.board_id,
      "virtual_mic_enabled":input.virtual_mic_enabled,"personal_audio_enabled":input.personal_audio_enabled,
      "voice_triggers_enabled":input.voice_triggers_enabled,"is_active":false,"created_at":created}))
}

#[tauri::command]
fn delete_game_profile(profile_id: String, state: State<'_, AppState>) -> Result<(),String> {
    if profile_id == "profile-default" { return Err("The default profile cannot be deleted.".into()); }
    let db = state.db.lock().map_err(|e| e.to_string())?;
    db.execute("DELETE FROM game_profiles WHERE id=?1", params![profile_id]).map_err(|e|e.to_string())?;
    Ok(())
}


fn remove_silence_with_padding(samples: &[i16], channels: usize, threshold: f64, padding_frames: usize) -> Vec<i16> {
    let channels = channels.max(1);
    let frame_count = samples.len() / channels;
    let mut keep = vec![false; frame_count];

    for (index, frame) in samples.chunks_exact(channels).enumerate() {
        let peak = frame.iter().map(|sample| (*sample as i32).abs()).max().unwrap_or(0) as f64;
        if peak > threshold {
            let start = index.saturating_sub(padding_frames);
            let end = (index + padding_frames + 1).min(frame_count);
            keep[start..end].fill(true);
        }
    }

    let mut compacted = Vec::with_capacity(samples.len());
    for (index, frame) in samples.chunks_exact(channels).enumerate() {
        if keep[index] {
            compacted.extend_from_slice(frame);
        }
    }
    compacted
}

fn calculate_fade_out_gain(frame: usize, frame_count: usize, fade_out_frames: usize) -> f64 {
    if fade_out_frames == 0 || frame < frame_count.saturating_sub(fade_out_frames) {
        return 1.0;
    }
    if fade_out_frames <= 1 {
        return 0.0;
    }
    let remaining = frame_count.saturating_sub(frame.saturating_add(1)) as f64;
    (remaining / (fade_out_frames - 1) as f64).clamp(0.0, 1.0)
}

#[tauri::command]
fn edit_wav(input: EditWavInput) -> Result<String,String> {
    let mut reader = hound::WavReader::open(&input.source_path)
        .map_err(|e| format!("Could not read WAV file: {e}"))?;
    let spec = reader.spec();
    if spec.sample_format != hound::SampleFormat::Int || spec.bits_per_sample != 16 {
        return Err("The first editor version supports 16-bit PCM WAV files. Convert this file to 16-bit WAV and try again.".into());
    }
    let samples = reader.samples::<i16>().collect::<Result<Vec<_>,_>>()
        .map_err(|e| format!("Could not decode WAV samples: {e}"))?;
    let channels = spec.channels.max(1) as usize;
    let total_frames = samples.len() / channels;
    if total_frames == 0 { return Err("This WAV file contains no audio frames.".into()); }
    let start_frame = ((input.trim_start_ms as u128 * spec.sample_rate as u128) / 1000)
        .min(total_frames.saturating_sub(1) as u128) as usize;
    let end_frame = input.trim_end_ms
        .map(|ms| ((ms as u128 * spec.sample_rate as u128) / 1000).min(total_frames as u128) as usize)
        .unwrap_or(total_frames)
        .clamp(start_frame + 1, total_frames);
    let mut output = samples[start_frame * channels..end_frame * channels].to_vec();
    if input.remove_silence {
        let threshold = 32767.0 * 10f64.powf(input.silence_threshold_db.clamp(-80.0,-10.0) / 20.0);
        // Preserve 10 ms of room tone around detected audio so consonants,
        // transients, and natural decay are not cut at the threshold boundary.
        let padding_frames = ((spec.sample_rate as u64 * 10) / 1000) as usize;
        output = remove_silence_with_padding(&output, channels, threshold, padding_frames);
        if output.is_empty() { return Err("Silence removal would leave no audio. Lower the silence threshold.".into()); }
    }

    // Linked speed/pitch adjustment using linear resampling. This intentionally
    // changes duration and pitch together; independent pitch shifting needs a
    // dedicated time-stretch DSP implementation.
    let source_frames = output.len() / channels;
    let speed = input.speed_ratio.clamp(0.5,2.0);
    if (speed - 1.0).abs() > f64::EPSILON && source_frames > 1 {
        let target_frames = ((source_frames as f64 / speed).ceil() as usize).max(1);
        let source = output;
        let mut resampled = Vec::with_capacity(target_frames * channels);
        for frame in 0..target_frames {
            let position = (frame as f64 * speed).min((source_frames - 1) as f64);
            let left = position.floor() as usize;
            let right = (left + 1).min(source_frames - 1);
            let fraction = position - left as f64;
            for channel in 0..channels {
                let a = source[left * channels + channel] as f64;
                let b = source[right * channels + channel] as f64;
                resampled.push((a + (b - a) * fraction).round().clamp(-32768.0,32767.0) as i16);
            }
        }
        output = resampled;
    }

    let frame_count = output.len() / channels;
    let fade_in = ((input.fade_in_ms as u128 * spec.sample_rate as u128) / 1000).min(frame_count as u128) as usize;
    let fade_out = ((input.fade_out_ms as u128 * spec.sample_rate as u128) / 1000).min(frame_count as u128) as usize;
    let peak = output.iter().map(|s| (*s as i32).abs()).max().unwrap_or(0) as f64;
    let normalize_gain = if input.normalize && peak > 0.0 { 32767.0 / peak } else { 1.0 };
    let user_gain = 10f64.powf(input.gain_db.clamp(-24.0,12.0) / 20.0);
    for frame in 0..frame_count {
        let fade_in_gain = if fade_in > 0 && frame < fade_in { frame as f64 / fade_in as f64 } else { 1.0 };
        let fade_out_gain = calculate_fade_out_gain(frame, frame_count, fade_out);
        let factor = normalize_gain * user_gain * fade_in_gain.min(1.0) * fade_out_gain.min(1.0);
        for channel in 0..channels {
            let index = frame * channels + channel;
            output[index] = ((output[index] as f64 * factor).round().clamp(-32768.0,32767.0)) as i16;
        }
    }
    let mut writer = hound::WavWriter::create(&input.destination_path, spec)
        .map_err(|e| format!("Could not create edited WAV file: {e}"))?;
    for sample in output { writer.write_sample(sample).map_err(|e| e.to_string())?; }
    writer.finalize().map_err(|e| format!("Could not finalize edited WAV file: {e}"))?;
    Ok(input.destination_path)
}

fn select_game_profile(
    profiles: &[(String, String)],
    running: &HashSet<String>,
    fallback: &str,
) -> String {
    profiles.iter()
        .find(|(id, executable)| {
            id.as_str() != fallback
                && !executable.trim().is_empty()
                && !executable.eq_ignore_ascii_case("explorer.exe")
                && running.contains(&executable.to_ascii_lowercase())
        })
        .map(|(id, _)| id.clone())
        .unwrap_or_else(|| fallback.to_string())
}

#[cfg(test)]
mod peak_limiter_tests {
    use super::PeakLimiter;
    use rodio::buffer::SamplesBuffer;

    #[test]
    fn lookahead_limiter_keeps_positive_and_negative_peaks_below_ceiling() {
        let source = SamplesBuffer::new(1, 1_000, vec![-1.5_f32, -0.4, 0.4, 1.5]);
        let output = PeakLimiter::new(source).collect::<Vec<_>>();
        assert!(output.iter().all(|sample| sample.abs() <= 0.980_001));
    }

    #[test]
    fn lookahead_limiter_reduces_gain_before_a_transient() {
        let source = SamplesBuffer::new(1, 1_000, vec![0.5_f32, 0.5, 2.0, 0.0, 0.0]);
        let output = PeakLimiter::new(source).collect::<Vec<_>>();
        assert!(output[0] < 0.5);
        assert!(output[1] < 0.5);
        assert!(output[2].abs() <= 0.980_001);
    }

    #[test]
    fn lookahead_limiter_preserves_quiet_audio_without_gain_reduction() {
        let source = SamplesBuffer::new(1, 48_000, vec![-0.4_f32, 0.2, 0.1]);
        let output = PeakLimiter::new(source).collect::<Vec<_>>();
        assert_eq!(output, vec![-0.4, 0.2, 0.1]);
    }
}

#[cfg(test)]
mod audio_editor_tests {
    use super::{calculate_fade_out_gain, remove_silence_with_padding};

    #[test]
    fn silence_removal_keeps_stereo_frames_together() {
        let samples = [0, 0, 1000, -1000, 0, 0];
        let result = remove_silence_with_padding(&samples, 2, 100.0, 0);
        assert_eq!(result, vec![1000, -1000]);
    }

    #[test]
    fn silence_removal_preserves_configured_context_around_audio() {
        let samples = [0, 0, 0, 1200, 0, 0, 0];
        let result = remove_silence_with_padding(&samples, 1, 100.0, 2);
        assert_eq!(result, vec![0, 0, 1200, 0, 0]);
    }

    #[test]
    fn silence_removal_returns_empty_for_all_silent_audio() {
        let result = remove_silence_with_padding(&[0, 0, 0], 1, 100.0, 1);
        assert!(result.is_empty());
    }

    #[test]
    fn fade_out_reaches_zero_on_last_frame() {
        assert_eq!(calculate_fade_out_gain(9, 10, 4), 0.0);
        assert_eq!(calculate_fade_out_gain(6, 10, 4), 1.0);
        assert_eq!(calculate_fade_out_gain(7, 10, 4), 2.0 / 3.0);
    }

    #[test]
    fn one_frame_fade_out_mutes_the_last_frame() {
        assert_eq!(calculate_fade_out_gain(9, 10, 1), 0.0);
    }
}

#[cfg(test)]
mod profile_detection_tests {
    use super::select_game_profile;
    use std::collections::HashSet;

    fn running(names: &[&str]) -> HashSet<String> {
        names.iter().map(|name| name.to_ascii_lowercase()).collect()
    }

    #[test]
    fn desktop_shell_does_not_override_fallback_profile() {
        let profiles = vec![
            ("profile-default".into(), "explorer.exe".into()),
            ("profile-game".into(), "game.exe".into()),
        ];
        assert_eq!(
            select_game_profile(&profiles, &running(&["explorer.exe"]), "profile-default"),
            "profile-default"
        );
    }

    #[test]
    fn running_game_wins_even_when_desktop_shell_is_running() {
        let profiles = vec![
            ("profile-default".into(), "explorer.exe".into()),
            ("profile-game".into(), "game.exe".into()),
        ];
        assert_eq!(
            select_game_profile(&profiles, &running(&["explorer.exe", "game.exe"]), "profile-default"),
            "profile-game"
        );
    }

    #[test]
    fn process_matching_is_case_insensitive() {
        let profiles = vec![("profile-game".into(), "GAME.EXE".into())];
        assert_eq!(
            select_game_profile(&profiles, &running(&["game.exe"]), "profile-default"),
            "profile-game"
        );
    }

    #[test]
    fn unmatched_processes_return_the_configured_fallback() {
        let profiles = vec![("profile-game".into(), "game.exe".into())];
        assert_eq!(
            select_game_profile(&profiles, &running(&["notepad.exe"]), "profile-default"),
            "profile-default"
        );
    }
}

fn audio_output_device_available(name: &str) -> bool {
    use cpal::traits::{DeviceTrait, HostTrait};
    let host = cpal::default_host();
    if name.is_empty() || name == "Default Windows Playback Device" {
        return host.default_output_device().is_some();
    }
    host.output_devices().map(|devices| {
        devices.into_iter().any(|device| device.name().ok().as_deref() == Some(name))
    }).unwrap_or(false)
}

fn audio_input_device_available(name: &str) -> bool {
    use cpal::traits::{DeviceTrait, HostTrait};
    let host = cpal::default_host();
    if name.is_empty() || name == "Default Windows Microphone" {
        return host.default_input_device().is_some();
    }
    host.input_devices().map(|devices| {
        devices.into_iter().any(|device| device.name().ok().as_deref() == Some(name))
    }).unwrap_or(false)
}

fn start_audio_recovery(app: tauri::AppHandle) {
    std::thread::spawn(move || {
        let mut last_attempt = std::time::Instant::now();
        loop {
            std::thread::sleep(Duration::from_secs(1));
            let state = app.state::<AppState>();
            let config = state.db.lock().ok().map(|db| audio_routing_config(&db));
            let Some(config) = config else { continue; };
            if !config.auto_reconnect || (!config.route_to_personal && !config.route_to_virtual) {
                continue;
            }

            // Drop stale streams while a selected endpoint is absent. Rebuild as
            // soon as Windows enumerates the endpoint again.
            let outputs_ready = (!config.route_to_personal || audio_output_device_available(&config.personal_device))
                && (!config.route_to_virtual || audio_output_device_available(&config.virtual_device));
            let input_ready = !config.route_to_virtual || !config.microphone_enabled
                || audio_input_device_available(&config.microphone_device);
            if !outputs_ready || !input_ready {
                if let Ok(mut audio) = state.audio.lock() { *audio = None; }
                last_attempt = std::time::Instant::now();
                continue;
            }

            let requested = match state.audio.lock() {
                Ok(audio) => match audio.as_ref() {
                    Some(engine) => engine.take_recovery_request(),
                    None => last_attempt.elapsed() >= Duration::from_secs(3),
                },
                Err(_) => false,
            };
            if !requested { continue; }
            last_attempt = std::time::Instant::now();
            // Serialize mute changes with recovery. set_emergency_mute and the
            // tray action take these locks in the same order.
            if let Ok(muted) = state.emergency_muted.lock() {
                if let Ok(mut audio) = state.audio.lock() {
                    *audio = None;
                    match AudioEngine::new(config, *muted) {
                        Ok(engine) => *audio = Some(engine),
                        Err(error) => eprintln!("Soundbolt audio device recovery: {error}"),
                    }
                }
            };
        }
    });
}

fn start_game_detection(app: tauri::AppHandle) {
    std::thread::spawn(move || {
        let mut system = System::new();
        loop {
            let state = app.state::<AppState>();
            let (enabled, interval, fallback, profiles) = {
                let db = match state.db.lock() { Ok(db) => db, Err(_) => { std::thread::sleep(Duration::from_secs(2)); continue; } };
                let raw: String = match db.query_row("SELECT json FROM settings WHERE id=1", [], |r| r.get(0)) {
                    Ok(v) => v, Err(_) => { std::thread::sleep(Duration::from_secs(2)); continue; }
                };
                let settings: Value = serde_json::from_str(&raw).unwrap_or_default();
                let enabled = settings.pointer("/game_detection/auto_switch_profiles").and_then(Value::as_bool).unwrap_or(false);
                let interval = settings.pointer("/game_detection/scan_interval_ms").and_then(Value::as_u64).unwrap_or(2000).clamp(750, 30000);
                let fallback = settings.pointer("/game_detection/fallback_profile_id").and_then(Value::as_str).unwrap_or("profile-default").to_string();
                let mut stmt = match db.prepare("SELECT id, executable_name FROM game_profiles ORDER BY name") { Ok(s) => s, Err(_) => { std::thread::sleep(Duration::from_millis(interval)); continue; } };
                let rows = stmt.query_map([], |r| Ok((r.get::<_,String>(0)?, r.get::<_,String>(1)?)));
                let profiles = match rows { Ok(rows) => rows.filter_map(Result::ok).collect::<Vec<_>>(), Err(_) => Vec::new() };
                (enabled, interval, fallback, profiles)
            };
            if enabled {
                system.refresh_processes(ProcessesToUpdate::All, true);
                let running: HashSet<String> = system.processes().values()
                    .map(|p| p.name().to_string_lossy().to_ascii_lowercase())
                    .collect();
                let target = select_game_profile(&profiles, &running, &fallback);
                let db = match state.db.lock() { Ok(db) => db, Err(_) => { std::thread::sleep(Duration::from_millis(interval)); continue; } };
                let current: Option<(String,String)> = db.query_row(
                    "SELECT p.id,p.board_id FROM game_profiles p WHERE p.is_active=1 LIMIT 1", [], |r| Ok((r.get(0)?,r.get(1)?))
                ).ok();
                let next_board = profiles.iter().find(|(id,_)| id == &target).map(|_| {
                    db.query_row("SELECT board_id FROM game_profiles WHERE id=?1",params![target],|r|r.get::<_,String>(0)).ok()
                }).flatten();
                if current.as_ref().map(|v|v.0.as_str()) != Some(target.as_str()) {
                    if let Some(board_id) = next_board {
                        let tx = match db.unchecked_transaction() { Ok(tx) => tx, Err(_) => { std::thread::sleep(Duration::from_millis(interval)); continue; } };
                        let changed = tx.execute("UPDATE game_profiles SET is_active=CASE WHEN id=?1 THEN 1 ELSE 0 END", params![target]).unwrap_or(0);
                        if changed > 0 {
                            let mut settings: Value = tx.query_row("SELECT json FROM settings WHERE id=1",[],|r|r.get::<_,String>(0))
                                .ok().and_then(|raw|serde_json::from_str(&raw).ok()).unwrap_or_default();
                            settings["general"]["active_board_id"] = Value::String(board_id);
                            let _ = tx.execute("UPDATE settings SET json=?1 WHERE id=1",params![settings.to_string()]);
                            if tx.commit().is_ok() {
                                drop(db);
                                reconfigure_audio_for_active_profile(&state);
                                let _ = app.emit("soundbolt://game-profile-changed", target);
                            }
                        }
                    }
                }
            }
            std::thread::sleep(Duration::from_millis(interval));
        }
    });
}

pub fn run() {
    tauri::Builder::default()
      .plugin(tauri_plugin_dialog::init())
      .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, None))
      .plugin(tauri_plugin_global_shortcut::Builder::new().with_handler(|app, shortcut, event| {
        let pressed = event.state() == ShortcutState::Pressed;
        let key = shortcut.to_string().to_ascii_lowercase().replace(' ', "");
        // Keep registrations stable, but make keyboard shortcuts inert when
        // the user's global-shortcuts master switch is disabled.
        let shortcuts_enabled = app.state::<AppState>().db.lock().ok().and_then(|db| {
            db.query_row(
                "SELECT json_extract(json,'$.hotkeys.global_hotkeys_enabled') FROM settings WHERE id=1",
                [],
                |row| row.get::<_, bool>(0),
            ).ok()
        }).unwrap_or(false);
        if !shortcuts_enabled { return; }
        match key.as_str() {
            "ctrl+shift+s" if pressed => {
                if let Some(window) = app.get_webview_window("main") {
                    if window.is_visible().unwrap_or(false) { let _ = window.hide(); }
                    else { let _ = window.show(); let _ = window.set_focus(); }
                }
            }
            "ctrl+shift+x" if pressed => {
                let state = app.state::<AppState>();
                stop_audio_state(&state);
                let _ = app.emit("soundbolt://stop-all", ());
            }
            "ctrl+shift+m" if pressed => {
                let state = app.state::<AppState>();
                if let Ok(mut muted) = state.emergency_muted.lock() {
                    *muted = !*muted;
                    if let Ok(mut audio) = state.audio.lock() {
                        if let Some(engine) = audio.as_mut() {
                            engine.set_muted(*muted);
                        }
                    }
                    let _ = app.emit("soundbolt://emergency-mute", *muted);
                };
            }
            _ => trigger_sound_shortcut(app, &key, pressed),
        }
      }).build())
      .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| { if let Some(w)=app.get_webview_window("main"){let _=w.show();let _=w.set_focus();} }))
      .setup(|app| {
        let portable=std::env::args().any(|a|a=="--portable") || std::env::current_exe().ok().and_then(|p|p.parent().map(|p|p.join("soundbolt.portable"))).map(|p|p.exists()).unwrap_or(false);
        let data_dir=if portable {std::env::current_exe()?.parent().unwrap_or(&PathBuf::from(".")).join("data")} else {app.path().app_data_dir()?};
        fs::create_dir_all(&data_dir)?;
        let db=init_database(&data_dir.join("soundbolt.db")).map_err(std::io::Error::other)?;
        app.manage(AppState{db:Mutex::new(db),audio:Mutex::new(None),data_dir,emergency_muted:Mutex::new(false),portable});
        {
            let state = app.state::<AppState>();
            let config = state.db.lock().ok().map(|db|audio_routing_config(&db));
            if let Some(config) = config.filter(|config|config.route_to_virtual && config.microphone_enabled) {
                match AudioEngine::new(config,false) {
                    Ok(engine) => if let Ok(mut audio) = state.audio.lock() { *audio = Some(engine); },
                    Err(error) => eprintln!("Soundbolt startup microphone passthrough: {error}"),
                }
            }
        }
        build_tray(app)?;
        register_default_shortcuts(app);
        start_mouse_listener(app.handle().clone());
        start_audio_recovery(app.handle().clone());
        let initial_settings = get_settings(app.state::<AppState>()).unwrap_or_default();
        if initial_settings.pointer("/general/launch_on_startup").and_then(Value::as_bool).unwrap_or(false) {
            let _ = app.autolaunch().enable();
        }
        if initial_settings.pointer("/general/start_minimized_to_tray").and_then(Value::as_bool).unwrap_or(false) {
            if let Some(window) = app.get_webview_window("main") { let _ = window.hide(); }
        }
        start_game_detection(app.handle().clone());
        Ok(())
      })
      .on_window_event(|window, event| {
        if let tauri::WindowEvent::CloseRequested { api, .. } = event {
            let should_hide = window.app_handle().try_state::<AppState>()
                .and_then(|state| state.db.lock().ok().and_then(|db| {
                    db.query_row("SELECT json FROM settings WHERE id=1", [], |r| r.get::<_, String>(0)).ok()
                }))
                .and_then(|raw| serde_json::from_str::<Value>(&raw).ok())
                .and_then(|v| v.pointer("/general/minimize_to_tray_on_close").and_then(Value::as_bool))
                .unwrap_or(true);
            if should_hide {
                api.prevent_close();
                let _ = window.hide();
            }
        }
      })
      .invoke_handler(tauri::generate_handler![
        get_runtime_info,get_audio_devices,get_settings,update_settings,reset_settings,export_settings_json,import_settings_json,
        set_emergency_mute,hide_to_tray,quit_app,get_soundboards,create_soundboard,get_sounds,add_local_sound,
        update_sound,delete_sound,play_sound,stop_sound,stop_all_sounds,get_game_profiles,activate_game_profile,create_game_profile,delete_game_profile,edit_wav
      ])
      .run(tauri::generate_context!())
      .expect("error while running Soundbolt");
}


#[cfg(test)]
mod microphone_buffer_tests {
    use super::{push_microphone_samples, push_microphone_samples_converted};
    use std::{collections::VecDeque, sync::{Arc, Mutex}};

    #[test]
    fn microphone_capture_downmixes_interleaved_stereo_to_mono() {
        let buffer = Arc::new(Mutex::new(VecDeque::new()));
        push_microphone_samples(&buffer, &[1.0, -1.0, 0.5, 0.5], 2, 16, false, 0.0);
        let captured = buffer.lock().unwrap().iter().copied().collect::<Vec<_>>();
        assert_eq!(captured, vec![0.0, 0.5]);
    }

    #[test]
    fn microphone_noise_gate_silences_samples_below_threshold() {
        let buffer = Arc::new(Mutex::new(VecDeque::new()));
        push_microphone_samples(&buffer, &[0.01, -0.2, 0.08], 1, 16, true, 0.05);
        let captured = buffer.lock().unwrap().iter().copied().collect::<Vec<_>>();
        assert_eq!(captured, vec![0.0, -0.2, 0.08]);
    }

    #[test]
    fn microphone_ring_buffer_discards_oldest_samples_at_capacity() {
        let buffer = Arc::new(Mutex::new(VecDeque::new()));
        push_microphone_samples(&buffer, &[0.1, 0.2, 0.3, 0.4], 1, 2, false, 0.0);
        let captured = buffer.lock().unwrap().iter().copied().collect::<Vec<_>>();
        assert_eq!(captured, vec![0.3, 0.4]);
    }

    #[test]
    fn microphone_capture_converts_integer_samples_without_intermediate_buffer() {
        let buffer = Arc::new(Mutex::new(VecDeque::new()));
        push_microphone_samples_converted(&buffer, &[0_i16, 16384, -16384], 1, 16, false, 0.0, |value| value as f32 / 32768.0);
        let captured = buffer.lock().unwrap().iter().copied().collect::<Vec<_>>();
        assert_eq!(captured, vec![0.0, 0.5, -0.5]);
    }

    #[test]
    fn microphone_capture_clamps_samples_to_valid_audio_range() {
        let buffer = Arc::new(Mutex::new(VecDeque::new()));
        push_microphone_samples(&buffer, &[1.5, -1.5], 1, 16, false, 0.0);
        let captured = buffer.lock().unwrap().iter().copied().collect::<Vec<_>>();
        assert_eq!(captured, vec![1.0, -1.0]);
    }
}
