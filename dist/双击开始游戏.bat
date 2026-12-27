@echo off
chcp 65001 >nul
echo 正在启动「体感切水果」游戏，请稍候...
echo 浏览器打开后请点击【允许】使用摄像头。
echo 关闭此窗口即可停止游戏服务。
echo.
start "" "http://localhost:8765"
python -m http.server 8765 --bind 127.0.0.1
pause
