@echo off
rem DDG scan runner - no API key needed. Extra args are passed to the script.
rem Usage: run_ddg_scan.bat [--dry-run] [--input path] [other plagiarism_scan.py options]
rem Examples:
rem   run_ddg_scan.bat
rem   run_ddg_scan.bat --dry-run
rem   run_ddg_scan.bat --input "..\<title>\chapters"
chcp 65001 >nul
cd /d "%~dp0"
python plagiarism_scan.py --backend ddg %*
echo.
echo Finished. Results are in the scan_results folder.
pause
