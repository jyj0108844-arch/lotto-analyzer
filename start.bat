@echo off
cd /d "%~dp0"
set PY=%LOCALAPPDATA%\Programs\Python\Python313\python.exe
if not exist "%PY%" set PY=python
start "" http://localhost:8080
"%PY%" server.py 8080
