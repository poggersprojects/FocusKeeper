/**
 * Linux Platform Module (X11 only)
 * Implements window detection and focus management for Linux using xdotool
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
 * Check if required dependencies are installed
 */
export async function checkDependencies(): Promise<{ xdotool: boolean; xprintidle: boolean }> {
	try {
		await execAsync('which xdotool');
		await execAsync('which xprintidle');
		return { xdotool: true, xprintidle: true };
	} catch {
		return { xdotool: false, xprintidle: false };
	}
}

/**
 * Verify xdotool is available, throw clear error if missing
 */
async function requireXdotool(): Promise<void> {
	const deps = await checkDependencies();
	if (!deps.xdotool) {
		throw new Error(
			'xdotool is not installed. On Debian/Ubuntu: sudo apt install xdotool'
		);
	}
}

/**
 * Detect all open windows matching Chromium-based browsers
 * Uses xdotool to query windows
 */
export async function detectBrowserWindows(): Promise<DetectedWindow[]> {
	await requireXdotool();

	try {
		// Get all windows with their titles
		const { stdout } = await execAsync(
			'xdotool search --onlyvisible --name ".*" 2>/dev/null | head -100',
			{ timeout: 10000 }
		);

		if (!stdout.trim()) {
			return [];
		}

		const windowIds = stdout.trim().split('\n').filter(Boolean);
		const windows: DetectedWindow[] = [];

		for (const windowId of windowIds) {
			try {
				// Get window name (title)
				const { stdout: titleOut } = await execAsync(
					`xdotool getwindowname ${windowId.trim()}`,
					{ timeout: 3000 }
				);
				const title = titleOut.trim();

				// Get process name using xprop
				const { stdout: pidOut } = await execAsync(
					`xdotool getwindowpid ${windowId.trim()}`,
					{ timeout: 3000 }
				);
				const pid = parseInt(pidOut.trim(), 10);

				if (!isNaN(pid) && title) {
					// Get process name
					let processName = '';
					try {
						const { stdout: procOut } = await execAsync(
							`ps -p ${pid} -o comm=`,
							{ timeout: 3000 }
						);
						processName = procOut.trim().toLowerCase();
					} catch {
						processName = '';
					}

					// Check if it's a Chromium browser
					const isBrowser = BROWSER_PATTERNS.some(pattern => 
						processName.includes(pattern) || title.toLowerCase().includes(pattern)
					);

					if (isBrowser) {
						windows.push({
							id: windowId.trim(),
							title: title,
							processName: processName
						});
					}
				}
			} catch {
				// Skip windows we can't query
				continue;
			}
		}

		return windows;
	} catch (error) {
		console.error('[Linux] Error detecting windows:', error);
		return [];
	}
}

/**
 * Bring a window to foreground on Linux using xdotool
 */
export async function focusWindow(windowId: string): Promise<boolean> {
	await requireXdotool();

	try {
		// First, try to activate the window
		const { stdout: activateOut } = await execAsync(
			`xdotool windowactivate --sync ${windowId} 2>/dev/null`,
			{ timeout: 5000 }
		);

		// Then raise it to top
		await execAsync(
			`xdotool windowraise ${windowId} 2>/dev/null`,
			{ timeout: 5000 }
		);

		// Try to focus using key events as fallback
		await execAsync(
			`xdotool key --window ${windowId} Super_L 2>/dev/null`,
			{ timeout: 5000 }
		);

		console.log('[Linux] Focus window:', windowId);
		return true;
	} catch (error) {
		console.error('[Linux] Error focusing window:', error);
		return false;
	}
}

/**
 * Get idle time in milliseconds using xprintidle
 */
export async function getIdleTime(): Promise<number> {
	const deps = await checkDependencies();
	
	if (!deps.xprintidle) {
		console.warn('[Linux] xprintidle not found, idle detection disabled');
		return 0;
	}

	try {
		const { stdout } = await execAsync('xprintidle', { timeout: 3000 });
		const idleMs = parseInt(stdout.trim(), 10);
		return isNaN(idleMs) ? 0 : idleMs;
	} catch (error) {
		console.error('[Linux] Error getting idle time:', error);
		return 0;
	}
}

/**
 * Check if running on Linux
 */
export function isLinuxPlatform(): boolean {
	return process.platform === 'linux';
}

/**
 * Platform identifier
 */
export const platformName = 'linux' as const;