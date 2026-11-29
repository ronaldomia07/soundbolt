# Soundbolt

**Your sounds. Your shortcuts. Your game.**

Soundbolt is a Windows-first soundboard desktop application built with Tauri 2, React, TypeScript, and Rust.

## Current implementation status

This repository contains the Soundbolt dashboard and the first native desktop-runtime foundation.

### Implemented in the current feature branch
- Tauri 2 Windows desktop runtime with a SQLite-backed settings, soundboard, sound and game-profile store
- Local audio import by reference and playback to the default Windows playback device
- Dedicated audio worker thread, per-sound volume, playback count, Stop All and emergency mute
- Per-sound keyboard shortcuts with tap, hold, toggle, loop and queue playback modes
- Shortcut collision checks and cleanup when a sound's key binding changes or the sound is deleted
- Master, sound-effects and personal-output gain applied to local sound playback
- System-tray menu (open, stop all, mute, quit) and close-to-tray behavior
- Default global shortcuts: `Ctrl+Shift+S` (toggle window), `Ctrl+Shift+X` (stop all), `Ctrl+Shift+M` (emergency mute)
- Game-profile creation/deletion, manual activation and optional process-name detection
- Non-destructive WAV editor for 16-bit PCM WAV: trim, fade in/out and peak normalization
- Settings import/export, installed/portable data-directory selection
- Windows CI workflow for frontend, native executable, NSIS/MSI installer and portable ZIP build verification

### Still not implemented / not verified
- Dual simultaneous playback buses (headphones + virtual microphone)
- Real microphone capture, passthrough, mixing, noise gate and limiter
- Actual virtual-microphone routing (requires a compatible virtual audio endpoint such as VB-CABLE; preference fields alone do not create a device)
- Mouse side-button bindings (not implemented; keyboard shortcuts are implemented on the feature branch, pending native build verification)
- Audio output device selection and automatic device reconnection
- Myinstants, Voicy and 101Soundboards provider adapters (Voicy documents a REST API; provider terms/authorization and import behavior still need to be integrated and verified)
- Local speech recognition and voice-trigger execution (the UI currently saves preferences only)
- Full editor support for MP3/OGG/FLAC/M4A, waveform preview, pitch and speed processing
- Clean-machine installer/portable package validation and release signing

A screen, saved setting, or control is not proof that a service is active. The items above distinguish implemented behavior from the remaining roadmap. The native Windows build and installer/portable packaging must pass CI before this branch is considered release-verified.

## Requirements

- Windows 10 or Windows 11
- Node.js LTS
- pnpm
- Rust stable toolchain
- Microsoft Edge WebView2 Runtime
- Windows build tools required by the selected Rust target

## Development

```powershell
pnpm install
pnpm tauri dev
```

Frontend-only preview:

```powershell
pnpm dev
```

## Build

```powershell
pnpm build
pnpm build:installer
pnpm build:portable
```

Build scripts and Rust target requirements may need adjustment for the toolchain installed on your PC.

## Audio format note

The bundled decoder supports common formats through Symphonia. Actual support depends on the decoder feature set and source file encoding. Soundbolt currently plays to the default system output; virtual-microphone routing is not part of this milestone.

## Data locations

- Installed mode: Tauri application data directory.
- Portable mode: a `data` folder next to the executable when `soundbolt.portable` or `--portable` is present.

## Project principles

- Keep audio processing independent from the React interface.
- Preserve users' original audio files.
- Make unsupported features clearly visible rather than pretending they are active.
- Prioritize low latency, reliability, and low background resource usage.
- Respect provider terms and content rights for future online-library integrations.
