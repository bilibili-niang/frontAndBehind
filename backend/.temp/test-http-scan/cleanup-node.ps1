# 清理 1 小时内启动的 node 进程（测试残留），先列出再清理
$cutoff = (Get-Date).AddHours(-1)
$recent = Get-Process node -ErrorAction SilentlyContinue | Where-Object { $_.StartTime -gt $cutoff }
if ($recent) {
  $recent | ForEach-Object { Write-Output ("KILL {0} {1}" -f $_.Id, $_.StartTime.ToString('HH:mm:ss')); Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue }
} else {
  Write-Output 'NO_RECENT_NODE'
}
