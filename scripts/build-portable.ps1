param(
    [ValidateSet("portable", "installer")]
    [string]$Target = "portable"
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot

# Ensure Rust + WinLibs MinGW-w64 are on PATH
$CargoBin = Join-Path $env:USERPROFILE ".cargo\bin"
if (Test-Path $CargoBin) {
    $env:PATH = "$CargoBin;$env:PATH"
}
$MinGwBin = (Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet\Packages\BrechtSanders*" -Recurse -Filter "gcc.exe" -ErrorAction SilentlyContinue | Select-Object -First 1).DirectoryName
if ($MinGwBin) {
    $env:PATH = "$MinGwBin;$env:PATH"
}

# Use a spaceless target directory so GNU windres handles resource include paths reliably
if (-not $env:CARGO_TARGET_DIR) {
    $env:CARGO_TARGET_DIR = Join-Path $env:LOCALAPPDATA "SoundboltBuildTarget"
}

Push-Location $RootDir
try {
    if ($Target -eq "installer") {
        pnpm tauri build
    } else {
        $ExeCandidates = @(
            (Join-Path $RootDir "src-tauri\target\release\soundbolt.exe"),
            (Join-Path $env:CARGO_TARGET_DIR "release\soundbolt.exe"),
            (Join-Path $env:CARGO_TARGET_DIR "x86_64-pc-windows-gnu\release\soundbolt.exe")
        )
        $TargetExe = $ExeCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
        if (-not $TargetExe) {
            Write-Host "Release binary not found; compiling portable target..."
            pnpm tauri build --no-bundle
            $TargetExe = $ExeCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
        }
        if (-not $TargetExe) {
            throw "Release binary soundbolt.exe not found. Run pnpm tauri build first or check the Rust target directory."
        }

        $PortableDir = Join-Path $RootDir "dist-portable\Soundbolt-Portable"
        $ZipPath = Join-Path $RootDir "dist-portable\Soundbolt-Portable-win64.zip"

        if (Test-Path $PortableDir) { Remove-Item $PortableDir -Recurse -Force }
        New-Item -ItemType Directory -Path $PortableDir -Force | Out-Null
        New-Item -ItemType Directory -Path (Join-Path $PortableDir "data") -Force | Out-Null

        Copy-Item $TargetExe (Join-Path $PortableDir "Soundbolt.exe")
        Set-Content -Path (Join-Path $PortableDir "soundbolt.portable") -Value "portable-mode=true`n" -Encoding UTF8

        $TargetDir = Split-Path -Parent $TargetExe
        $WebViewDll = Join-Path $TargetDir "WebView2Loader.dll"
        if (Test-Path $WebViewDll) {
            Copy-Item $WebViewDll (Join-Path $PortableDir "WebView2Loader.dll")
        }

        if ($MinGwBin) {
            foreach ($dll in @("libgcc_s_seh-1.dll", "libstdc++-6.dll", "libwinpthread-1.dll")) {
                $dllPath = Join-Path $MinGwBin $dll
                if (Test-Path $dllPath) {
                    Copy-Item $dllPath (Join-Path $PortableDir $dll)
                }
            }
        }

        if (Test-Path $ZipPath) { Remove-Item $ZipPath -Force }
        Compress-Archive -Path (Join-Path $PortableDir "*") -DestinationPath $ZipPath
        Write-Host "Portable folder ready: $PortableDir"
        Write-Host "Portable ZIP archive ready: $ZipPath"
    }
}
finally {
    Pop-Location
}
