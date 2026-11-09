# 枚举可见的顶层窗口：tooltip 类 / 文本含"关闭" / 小尺寸置顶窗
# 注意：脚本存 UTF-8 无 BOM，中文字面量一律用码点拼，避免 PS5.1 按 ANSI 误读
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public class WinEnum {
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
    [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc cb, IntPtr lParam);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder sb, int max);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder sb, int max);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
    [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr hWnd, int nIndex);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)]
    public static extern IntPtr SendMessageTimeout(IntPtr hWnd, uint Msg, UIntPtr wParam, StringBuilder lParam, uint fuFlags, uint uTimeout, out UIntPtr lpdwResult);
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
}
"@
[WinEnum]::SetProcessDPIAware() | Out-Null

$needle = [string][char]0x5173 + [char]0x95ED   # 关闭
$needleHits = New-Object System.Collections.ArrayList
$tooltips   = New-Object System.Collections.ArrayList
$smallTop   = New-Object System.Collections.ArrayList

$cb = [WinEnum+EnumWindowsProc]{
    param([IntPtr]$hWnd, [IntPtr]$lParam)
    try {
        if (-not [WinEnum]::IsWindowVisible($hWnd)) { return $true }
        $cls = New-Object System.Text.StringBuilder 256
        [WinEnum]::GetClassName($hWnd, $cls, 256) | Out-Null
        $className = $cls.ToString()
        $tb = New-Object System.Text.StringBuilder 512
        [WinEnum]::GetWindowText($hWnd, $tb, 512) | Out-Null
        $title = $tb.ToString()
        $mb = New-Object System.Text.StringBuilder 512
        $dummy = [UIntPtr]::Zero
        [WinEnum]::SendMessageTimeout($hWnd, 0x000D, [UIntPtr]512, $mb, 2, 300, [ref]$dummy) | Out-Null
        $msgText = $mb.ToString()
        $rect = New-Object WinEnum+RECT
        [WinEnum]::GetWindowRect($hWnd, [ref]$rect) | Out-Null
        $w = $rect.Right - $rect.Left; $h = $rect.Bottom - $rect.Top
        $ex = [WinEnum]::GetWindowLong($hWnd, -20)
        $topmost = ($ex -band 8) -ne 0
        $procId = [uint32]0
        [WinEnum]::GetWindowThreadProcessId($hWnd, [ref]$procId) | Out-Null
        $p = Get-Process -Id $procId -ErrorAction SilentlyContinue
        $pname = if ($p) { $p.ProcessName } else { '<gone>' }
        $ppath = if ($p -and $p.Path) { $p.Path } else { '' }

        $hasNeedle = ($title -like "*$needle*") -or ($msgText -like "*$needle*")
        $isTooltip = $className -match 'tooltip'
        $small = ($w -gt 0 -and $w -le 420 -and $h -gt 0 -and $h -le 140)

        if ($hasNeedle -or $isTooltip -or ($small -and $topmost)) {
            $row = [PSCustomObject]@{
                HWND  = ('0x{0:X}' -f $hWnd.ToInt64())
                Class = $className
                Title = $title
                WmGetText = $msgText
                Topmost = $topmost
                Rect  = ('{0},{1} {2}x{3}' -f $rect.Left, $rect.Top, $w, $h)
                PID   = $procId
                Process = $pname
                Path  = $ppath
            }
            if ($hasNeedle) { [void]$needleHits.Add($row) }
            elseif ($isTooltip) { [void]$tooltips.Add($row) }
            elseif ($small -and $topmost) { [void]$smallTop.Add($row) }
        }
    } catch {}
    return $true
}
[WinEnum]::EnumWindows($cb, [IntPtr]::Zero) | Out-Null

"=== 1) 文本命中 [$needle] 的窗口 ==="
if ($needleHits.Count -eq 0) { "(none)" } else { $needleHits | Format-List | Out-String -Width 300 }

"=== 2) 可见 tooltip 窗口 ==="
if ($tooltips.Count -eq 0) { "(none)" } else {
    $tooltips | ForEach-Object {
        $t = $_.Title; if ($t.Length -gt 48) { $t = $t.Substring(0,48) + '...' }
        $m = $_.WmGetText; if ($m.Length -gt 48) { $m = $m.Substring(0,48) + '...' }
        '{0}  {1}  rect={2}  top={3}  pid={4}  proc={5}  title=[{6}] wm=[{7}]' -f $_.HWND, $_.Class, $_.Rect, $_.Topmost, $_.PID, $_.Process, $t, $m
    }
}

"=== 3) 其它可见小尺寸置顶窗（<=420x140）==="
if ($smallTop.Count -eq 0) { "(none)" } else {
    $smallTop | ForEach-Object {
        $t = $_.Title; if ($t.Length -gt 48) { $t = $t.Substring(0,48) + '...' }
        '{0}  {1}  rect={2}  pid={3}  proc={4}  title=[{5}]' -f $_.HWND, $_.Class, $_.Rect, $_.PID, $_.Process, $t
    }
}
