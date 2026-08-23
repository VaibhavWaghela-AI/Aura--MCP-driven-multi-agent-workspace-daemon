@echo off
powershell -ExecutionPolicy Bypass -Command "New-Item -ItemType Directory -Force -Path '%USERPROFILE%\Desktop\Nebula_Project' | Out-Null; cd '%USERPROFILE%\Desktop\Nebula_Project'; git init"