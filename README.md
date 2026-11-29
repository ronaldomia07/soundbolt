# Soundbolt

## Online sound libraries

The Online Sound Libraries screen provides official-site discovery links for Myinstants, Voicy and 101Soundboards, plus a local import workflow for audio files downloaded by the user from those sites. Myinstants search uses its public search page; Voicy and 101Soundboards discovery links open their official sites/search pages.

Provider API integrations are intentionally gated by provider authorization:
- **Voicy:** its REST API requires an API key issued by Voicy and sent using the `X-API-KEY` header. Request access from `support@voicy.network`.
- **Myinstants:** use of its API requires an authorized integration, visible “Powered by Myinstants” branding/logo, and per-result attribution. Automated scraping or bulk indexing is not used.
- **101Soundboards:** its help documentation identifies an MCP search service and a limited TTS API; it does not document a general-purpose public sound-download API. Soundbolt therefore links to the official site rather than extracting audio from pages.

To add a sound, use the provider's own permitted download action, then choose **Import downloaded sounds** in Soundbolt. The imported local file is stored as a normal Soundbolt sound and can be assigned to a board and shortcut. This workflow does not imply that a provider has granted redistribution rights; users remain responsible for respecting each source's terms and content rights.



**Your sounds. Your shortcuts. Your game.**

Soundbolt is a Windows-first soundboard desktop application built with Tauri 2, React, TypeScript, and Rust.

## Current implementation status

### Implemented in the native feature branch
- Tauri 2 desktop runtime with SQLite-backed settings, soundboards, sounds and game profiles
- Local playback through Rodio/Symphonia with a dedicated native audio worker
- Independent personal playback and virtual-microphone playback buses, each with device selection and separate gain
- CPAL playback and microphone device enumeration
- Real microphone capture and passthrough into the virtual output bus, with configurable input gain and a basic noise gate
- Virtual-microphone output through a user-installed compatible playback endpoint (for example, VB-CABLE Input)
- Per-sound keyboard shortcuts with tap, hold, toggle, loop and queue modes
- Windows mouse side-button and middle-click triggers (Mouse 4/5 and Middle Click)
- Shortcut collision checks, profile-scoped trigger lookup and cleanup when bindings are changed or deleted
- Master, effects, personal-output, virtual-output and microphone gain controls
- Stop one sound, Stop All, emergency mute and tray actions
- System tray, close-to-tray, single-instance behavior and startup settings
- Manual and process-name game-profile switching with a desktop fallback that ignores the always-running Windows shell process
- Per-game personal-output and virtual-microphone routing preferences, applied when a profile changes
- 16-bit PCM WAV editing: trim, fades, peak normalization, gain adjustment, silence-frame removal with boundary padding and linked speed/pitch resampling
- Per-source 5 ms look-ahead peak limiter with a 50 ms release on soundboard playback, queued sounds, loops and microphone passthrough (not a post-mix bus limiter)
- Settings import/export and portable data-directory support
- Windows CI pipeline for executable, NSIS/MSI installers and portable ZIP packaging
- Native Rust unit tests for game-process matching and fallback selection

### Still not implemented or not verified
- Online library adapters for Myinstants, Voicy and 101Soundboards. Voicy requires an API key from its provider; no authorized adapter is connected yet. Myinstants and 101Soundboards integrations still need a supported, terms-compliant provider interface.
- Local speech recognition and voice-trigger execution
- Independent pitch shifting (the WAV editor's speed/pitch control is linked)
- Full editor processing for MP3, OGG, FLAC and M4A, waveform editing and preview
- A post-mix master limiter and recovery from silent driver failures; auto-reconnect polls selected device availability, rebuilds streams after endpoints reappear, and retries playback after worker/output failures
- Clean-machine audio-device, microphone, installer and portable-package testing
- Release signing and a published GitHub Release

A configured device name is not proof that the device is installed. Virtual-microphone routing requires a compatible virtual audio driver installed separately; Soundbolt does not install or create that driver. The Windows CI build must pass on the latest commit, and audio behavior must be tested on a real Windows machine before this branch can be called release-ready.

## Requirements

- Windows 10 or Windows 11
- Node.js LTS and pnpm
- Rust stable toolchain
- Microsoft Edge WebView2 Runtime
- Windows build tools required by the selected Rust target
- Optional: VB-CABLE or another compatible virtual audio device for virtual-microphone routing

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

The portable build stores app data in a `data` folder beside the executable when `soundbolt.portable` or `--portable` is present.

## Project principles

- Keep audio processing independent from the React interface.
- Preserve users' original audio files.
- Make unsupported features clearly visible rather than pretending they are active.
- Prioritize low latency, reliability, and low background resource usage.
- Respect provider terms, API authorization and content rights for online-library integrations.
