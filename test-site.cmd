@echo off
rem Test copy of the site on this computer. See docs/12-test-site.md
py -3.12 "%~dp0scripts\test_site.py" || pause
