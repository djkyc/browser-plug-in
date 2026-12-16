@echo off
rem Multi Mail Notifier 一键更新助手安装（只需运行一次）
rem 本文件放在扩展文件夹的 updater 子文件夹里，扩展文件夹 = 上一级目录
rem 注意：本文件是 GBK 编码 + Windows 换行，不要改成 UTF-8，cmd 会读错中文
set "EXTDIR=%~dp0.."
for %%I in ("%EXTDIR%") do set "EXTDIR=%%~fI"
set "APPDIR=%LOCALAPPDATA%\MMNUpdater"
if not exist "%APPDIR%" mkdir "%APPDIR%"
copy /y "%~dp0mmn-updater.exe" "%APPDIR%\mmn-updater.exe" >nul
if errorlevel 1 (
  echo 复制助手程序失败，请确认 mmn-updater.exe 和本文件在同一文件夹。
  pause
  exit /b 1
)
powershell -NoProfile -Command "$ext=$env:EXTDIR; $app=$env:APPDIR; (@{extDir=$ext} | ConvertTo-Json) | Set-Content -Encoding UTF8 \"$app\config.json\"; $h=@{name='com.djkyc.mmn_updater';description='Multi Mail Notifier one-click updater';path=\"$app\mmn-updater.exe\";type='stdio';allowed_origins=@('chrome-extension://dhenlcadkkkhhcjmjpgggcojgcajcape/','chrome-extension://ggjdjmgcnfoflhhholenfpkcbdkkhcgo/')}; ($h | ConvertTo-Json) | Set-Content -Encoding UTF8 \"$app\com.djkyc.mmn_updater.json\""
reg add "HKCU\Software\Google\Chrome\NativeMessagingHosts\com.djkyc.mmn_updater" /ve /t REG_SZ /d "%APPDIR%\com.djkyc.mmn_updater.json" /f >nul
reg add "HKCU\Software\Microsoft\Edge\NativeMessagingHosts\com.djkyc.mmn_updater" /ve /t REG_SZ /d "%APPDIR%\com.djkyc.mmn_updater.json" /f >nul
echo.
echo 安装完成。扩展文件夹：%EXTDIR%
echo 回到插件设置页，更新区会显示一键更新按钮（有新版时）。
echo 如果扩展文件夹以后挪了位置，重新运行一次本文件即可。
pause
