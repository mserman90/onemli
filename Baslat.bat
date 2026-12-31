@echo off
chcp 65001 >nul
title SÇD (2000/60/EC) Havza Önceliklendirme Sistemi
echo SÇD (2000/60/EC) Havza Önceliklendirme Sistemi başlatılıyor...
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1"
pause
