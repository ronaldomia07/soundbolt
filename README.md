# Soundbolt

**Your sounds. Your shortcuts. Your game.**

Soundbolt is a Windows-first soundboard desktop application built with Tauri 2, React, TypeScript, and Rust.

## Current implementation status

This repository contains the Soundbolt dashboard and the first native desktop-runtime foundation.

### Available in this milestone
- Tauri 2 desktop application configuration
- SQLite persistence for settings, soundboards, local sounds, and game profiles
- Import local audio files by reference (original files are not copied)
- Local audio playback through the default Windows output device
- Per-sound volume and playback count
- Stop all playback and emergency mute
- Settings import/export
- Installed and portable data-directory selection

### Verification
- A Windows CI workflow builds the frontend and native Tauri executable on every pull request and feature-branch push.
- The soundboard's play action invokes the native local playback command.
- The global Stop All control invokes the native stop-all command.

### Planned / not implemented yet
- Virtual microphone output and real microphone mixing
- Multiple independently selectable audio output buses
- Global hotkey registration and mouse side-button hooks
- Automatic game process detection
- Online provider adapters (Myinstants, Voicy, 101Soundboards)
- Local voice recognition
- Audio device selection and automatic reconnect
- Full tray menu and Windows startup configuration

The UI includes screens for several planned features. A visible setting or screen does not mean its underlying service is already implemented.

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
