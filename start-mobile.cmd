@echo off
cd /d "%~dp0"
where node >nul 2>nul
if not errorlevel 1 (
  node scripts\preview-mobile.mjs
) else (
  "C:\Program Files\WindowsApps\OpenAI.CodexPrimaryRuntime.v26-1205-35-0_26.1205.35.0_x64__3k8sg7r9htsxt\dependencies\node\bin\node.exe" scripts\preview-mobile.mjs
)
if errorlevel 1 pause
