/**
 * Windows Platform Module
 * Implements window detection and focus management for Windows
 */

import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

/**
 * Browser process patterns for Chromium-based browsers
 */
const BROWSER_PATTERNS = [
	'chrome',
	'chromium',
	'msedge',
	'brave'
];

/**
 * Represents a detected window
 */
export interface DetectedWindow {
	id: string;
	title: string;
	processName: string;
}

/**
 * Detect all open windows matching Chromium-based browsers
 * Uses PowerShell to query Windows API
 */
export async function detectBrowserWindows(): Promise<DetectedWindow[]> {
	try {
		// PowerShell script to get window information
		const psScript = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;
using System.Collections.Generic;

public class WindowInfo {
	[DllImport(\"user32.dll\")]
	public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
	
	[DllImport(\"user32.dll\")]
	public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);
	
	[DllImport(\"user32.dll\")]
	public static extern int GetWindowTextLength(IntPtr hWnd);
	
	[DllImport(\"user32.dll\")]
	public static extern bool IsWindowVisible(IntPtr hWnd);
	
	[DllImport(\"user32.dll\")]
	public static extern int GetWindowThreadProcessId(IntPtr hWnd, out int lpdwProcessId);
	
	[DllImport(\"user32.dll\")]
	public static extern bool SetForegroundWindow(IntPtr hWnd);
	
	[DllImport(\"user32.dll\")]
	public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
	
	public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
	
	public const int SW_RESTORE = 9;
}
"@

$windows = @()
$processes = Get-Process | Where-Object { $_.MainWindowTitle -ne "" }

foreach ($p in $processes) {
	$name = $p.ProcessName.ToLower()
	$isBrowser = $name -match "chrome|chromium|msedge|brave"
	if ($isBrowser) {
		$windows += [PSCustomObject]@{
			PID = $p.Id
			Title = $p.MainWindowTitle
			ProcessName = $p.ProcessName
		}
	}
}

$windows | ConvertTo-Json -Compress
`;

		const { stdout } = await execAsync(
			`powershell -NoProfile -Command "${psScript.replace(/"/g, '\\"').replace(/\n/g, ' ')}"`,
			{ timeout: 10000 }
		);

		if (!stdout.trim()) {
			return [];
		}

		const parsed = JSON.parse(stdout);
		const windows = Array.isArray(parsed) ? parsed : [parsed];

		return windows.map((w: { PID: number; Title: string; ProcessName: string }) => ({
			id: String(w.PID),
			title: w.Title,
			processName: w.ProcessName
		}));
	} catch (error) {
		console.error('[Windows] Error detecting windows:', error);
		return [];
	}
}

/**
 * Bring a window to foreground on Windows
 * Uses PowerShell to invoke Windows API
 */
export async function focusWindow(windowId: string): Promise<boolean> {
	try {
		const psScript = `
Add-Type @"
using System;
using System.Runtime.InteropServices;

public class WindowFocus {
	[DllImport(\"user32.dll\")]
	public static extern bool SetForegroundWindow(IntPtr hWnd);
	
	[DllImport(\"user32.dll\")]
	public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
	
	[DllImport(\"user32.dll\")]
	public static extern IntPtr FindWindow(string lpClassName, string lpWindowName);
	
	[DllImport(\"user32.dll\")]
	public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
	
	public const int SW_RESTORE = 9;
	public static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);
	public static readonly IntPtr HWND_NOTOPMOST = new IntPtr(-2);
	public const uint SWP_NOMOVE = 0x0002;
	public const uint SWP_NOSIZE = 0x0001;
}
"@

$proc = Get-Process -Id ${windowId} -ErrorAction SilentlyContinue
if ($proc) {
	$hwnd = $proc.MainWindowHandle
	if ($hwnd -ne [IntPtr]::Zero) {
		[WindowFocus]::ShowWindow($hwnd, 9) | Out-Null
		[WindowFocus]::SetForegroundWindow($hwnd) | Out-Null
		[WindowFocus]::SetWindowPos($hwnd, [WindowFocus]::HWND_TOPMOST, 0, 0, 0, 0, 0x0002 -bor 0x0001) | Out-Null
		Write-Output "success"
	} else {
		Write-Output "no-window"
	}
} else {
	Write-Output "no-process"
}
`;

		const { stdout } = await execAsync(
			`powershell -NoProfile -Command "${psScript.replace(/"/g, '\\"').replace(/\n/g, ' ')}"`,
			{ timeout: 10000 }
		);

		const result = stdout.trim();
		console.log('[Windows] Focus result:', result);
		return result === 'success';
	} catch (error) {
		console.error('[Windows] Error focusing window:', error);
		return false;
	}
}

/**
 * Get idle time in milliseconds using PowerShell
 * Uses GetLastInputInfo API
 */
export async function getIdleTime(): Promise<number> {
	try {
		const psScript = `
Add-Type @"
using System;
using System.Runtime.InteropServices;

public class IdleTime {
	[StructLayout(LayoutKind.Sequential)]
	public struct LASTINPUTINFO {
		public uint cbSize;
		public uint dwTime;
	}
	
	[DllImport(\"user32.dll\")]
	public static extern bool GetLastInputInfo(ref LASTINPUTINFO plii);
}

$lastInput = New-Object IdleTime+LASTINPUTINFO
$lastInput.cbSize = [uint32]8

if ([IdleTime]::GetLastInputInfo([ref]$lastInput)) {
	$idleTime = [Environment]::TickCount - $lastInput.dwTime
	if ($idleTime -lt 0) { $idleTime = 0 }
	Write-Output $idleTime
} else {
	Write-Output 0
}
`;

		const { stdout } = await execAsync(
			`powershell -NoProfile -Command "${psScript.replace(/"/g, '\\"').replace(/\n/g, ' ')}"`,
			{ timeout: 5000 }
		);

		const idleTime = parseInt(stdout.trim(), 10);
		return isNaN(idleTime) ? 0 : idleTime;
	} catch (error) {
		console.error('[Windows] Error getting idle time:', error);
		return 0;
	}
}

/**
 * Check if running on Windows
 */
export function isWindowsPlatform(): boolean {
	return process.platform === 'win32';
}

/**
 * Platform identifier
 */
export const platformName = 'windows' as const;