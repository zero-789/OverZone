@echo off
title PUBG 战术地图 - 一键启动
setlocal
cd /d "%~dp0"

set "PY="

where python3 >nul 2>nul
if not errorlevel 1 set "PY=python3"

where py >nul 2>nul
if not errorlevel 1 set "PY=py"

where python >nul 2>nul
if not errorlevel 1 set "PY=python"

if defined PY goto run

echo.
echo [错误] 未找到 Python。
echo 请安装 Python 3.8 及以上版本：https://www.python.org/downloads/
echo 安装时请勾选 Add python.exe to PATH，然后重新运行本文件。
goto end

:run
echo 正在启动 PUBG 战术地图服务器，请勿关闭本窗口...
echo 若浏览器未自动打开，请手动访问：http://127.0.0.1:8123
echo.
"%PY%" "%~dp0server.py" --open
echo.
echo 服务器已退出。

:end
echo.
pause
endlocal
