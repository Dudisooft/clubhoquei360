@echo off
setlocal
cd /d "%~dp0" || exit /b 1
set "runtime="
for /f "delims=" %%N in ('powershell.exe -NoProfile -NonInteractive -Command "Get-AppxPackage OpenAI.CodexPrimaryRuntime* | Sort-Object Version -Descending | ForEach-Object {Join-Path $_.InstallLocation 'dependencies/node/bin/node.exe'} | Where-Object {Test-Path -LiteralPath $_} | Select-Object -First 1"') do set "runtime=%%N"
if not defined runtime set "runtime=%ProgramFiles%\nodejs\node.exe"
if not exist "%runtime%" (
 echo No s'ha trobat Node de Codex ni Node de Windows.
 exit /b 1
)
if not "%~1"=="" goto run
echo ClubHoquei360 - Coordinacio local
echo 1. Inicia   2. Estat   3. Repren   4. Pausa   5. Registre   6. Agents   7. Surt
choice /c 1234567 /n
if errorlevel 7 exit /b
if errorlevel 6 (set "op=agents") else if errorlevel 5 (set "op=logs") else if errorlevel 4 (set "op=stop") else if errorlevel 3 (set "op=resume") else if errorlevel 2 (set "op=status") else (set "op=start")
"%runtime%" scripts\coord\orchestrator.mjs "%op%"
pause
exit /b
:run
"%runtime%" scripts\coord\orchestrator.mjs "%~1" "%~2"
exit /b %errorlevel%
