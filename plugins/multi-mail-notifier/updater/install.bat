@echo off
rem Multi Mail Notifier one-click updater installer (run once)
rem Compiles updater.cs with the built-in .NET Framework csc.exe (tiny exe,
rem no big binary in the extension package) and registers the native host.
rem NOTE: keep this file plain ASCII + CRLF. Chinese text breaks cmd parsing.
set "EXTDIR=%~dp0.."
for %%I in ("%EXTDIR%") do set "EXTDIR=%%~fI"
set "APPDIR=%LOCALAPPDATA%\MMNUpdater"
if not exist "%APPDIR%" mkdir "%APPDIR%"
set "CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "%CSC%" set "CSC=%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe"
if not exist "%CSC%" (
  echo csc.exe not found. .NET Framework 4 is required.
  pause
  exit /b 1
)
"%CSC%" /nologo /optimize /out:"%APPDIR%\mmn-updater.exe" /reference:System.IO.Compression.dll /reference:System.IO.Compression.FileSystem.dll "%~dp0updater.cs"
if errorlevel 1 (
  echo Failed to compile updater.cs. Keep it next to this file.
  pause
  exit /b 1
)
powershell -NoProfile -Command "$ext=$env:EXTDIR; $app=$env:APPDIR; [IO.File]::WriteAllText(\"$app\config.json\",(@{extDir=$ext} | ConvertTo-Json),(New-Object Text.UTF8Encoding $false)); $h=@{name='com.djkyc.mmn_updater';description='Multi Mail Notifier one-click updater';path=\"$app\mmn-updater.exe\";type='stdio';allowed_origins=@('chrome-extension://dhenlcadkkkhhcjmjpgggcojgcajcape/','chrome-extension://ggjdjmgcnfoflhhholenfpkcbdkkhcgo/')}; [IO.File]::WriteAllText(\"$app\com.djkyc.mmn_updater.json\",($h | ConvertTo-Json),(New-Object Text.UTF8Encoding $false))"
reg add "HKCU\Software\Google\Chrome\NativeMessagingHosts\com.djkyc.mmn_updater" /ve /t REG_SZ /d "%APPDIR%\com.djkyc.mmn_updater.json" /f >nul
reg add "HKCU\Software\Microsoft\Edge\NativeMessagingHosts\com.djkyc.mmn_updater" /ve /t REG_SZ /d "%APPDIR%\com.djkyc.mmn_updater.json" /f >nul
echo.
echo Installed. Extension folder: %EXTDIR%
echo Go back to the extension options page; the one-click update button will appear when an update is available.
echo If you move the extension folder later, run this file again.
pause
