@echo off
title FOREST-MIND Cameroun - serveur de demonstration
cd /d "%~dp0"
where python >nul 2>nul && (start "" http://localhost:8000/dashboard & python server.py) || (where py >nul 2>nul && (start "" http://localhost:8000/dashboard & py -3 server.py) || echo Python 3 est introuvable : installez-le depuis python.org en cochant "Add python.exe to PATH".)
pause
