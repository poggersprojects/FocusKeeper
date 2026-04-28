/**
 * Focus Manager
 * Handles bringing browser windows to foreground with safety checks
 */

import { windowManager, type DetectedWindow } from './windowManager.js';
import { idleMonitor } from './idleMonitor.js';
import { configManager } from '../config/configManager.js';

export interface FocusResult {
	success: boolean;
	skipped: boolean;
	reason?: string;
	windowId?: string;
}

/**
 * Focus Manager class
 * Manages window focusing with idle detection and safety checks
 */
export class FocusManager {
	private lastFocusedWindow: string | null = null;
	private focusCount: number = 0;

	/**
	 * Focus a window by ID with safety checks
	 */
	async focusWindow(windowId: string): Promise<FocusResult> {
		const config = configManager.getConfig();

		// Check if already focused (skip if same window)
		if (this.lastFocusedWindow === windowId) {
			console.log('[FocusManager] Skipping - already focused:', windowId);
			return {
				success: true,
				skipped: true,
				reason: 'already_focused',
				windowId
			};
		}

		// Check idle state if threshold is configured
		if (config.idleThresholdMs !== null) {
			const isIdle = await idleMonitor.isUserIdle();
			if (!isIdle) {
				const idleTime = await idleMonitor.getIdleTime();
				console.log('[FocusManager] Skipping - user not idle:', idleTime, 'ms');
				return {
					success: true,
					skipped: true,
					reason: 'not_idle',
					windowId
				};
			}
			console.log('[FocusManager] User is idle, proceeding with focus');
		}

		// Verify window still exists
		const windows = await windowManager.detectBrowserWindows(true);
		const windowExists = windows.some(w => w.id === windowId);

		if (!windowExists) {
			console.log('[FocusManager] Skipping - window no longer exists:', windowId);
			return {
				success: false,
				skipped: true,
				reason: 'window_not_found',
				windowId
			};
		}

		// Attempt to focus the window
		const success = await windowManager.focusWindow(windowId);

		if (success) {
			this.lastFocusedWindow = windowId;
			this.focusCount++;
			console.log('[FocusManager] Successfully focused window:', windowId);
		} else {
			console.error('[FocusManager] Failed to focus window:', windowId);
		}

		return {
			success,
			skipped: false,
			windowId
		};
	}

	/**
	 * Focus the next window in cycle mode
	 */
	async focusNextInCycle(currentIndex: number, windows: DetectedWindow[]): Promise<FocusResult> {
		if (windows.length === 0) {
			return {
				success: false,
				skipped: true,
				reason: 'no_windows'
			};
		}

		// Find next valid window
		let attempts = 0;
		const startIndex = currentIndex;

		while (attempts < windows.length) {
			const nextIndex = (currentIndex + attempts) % windows.length;
			const window = windows[nextIndex];

			// Skip if it was the last focused window
			if (window.id !== this.lastFocusedWindow) {
				const result = await this.focusWindow(window.id);
				if (result.success || !result.skipped) {
					return result;
				}
			}

			attempts++;
		}

		// If all windows were skipped, try the first one
		const firstWindow = windows[0];
		if (firstWindow) {
			return this.focusWindow(firstWindow.id);
		}

		return {
			success: false,
			skipped: true,
			reason: 'all_windows_skipped'
		};
	}

	/**
	 * Get the last focused window ID
	 */
	getLastFocusedWindow(): string | null {
		return this.lastFocusedWindow;
	}

	/**
	 * Get total focus count
	 */
	getFocusCount(): number {
		return this.focusCount;
	}

	/**
	 * Reset focus tracking
	 */
	reset(): void {
		this.lastFocusedWindow = null;
		this.focusCount = 0;
	}
}

// Export singleton instance
export const focusManager = new FocusManager();