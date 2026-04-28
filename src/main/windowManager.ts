/**
 * Window Manager
 * Platform-agnostic interface for window detection and focus operations
 */

import { isWindowsPlatform, type DetectedWindow as WindowsWindow } from '../platform/windows.js';
import { 
	isLinuxPlatform, 
	checkDependencies, 
	type DetectedWindow as LinuxWindow 
} from '../platform/linux.js';

export type DetectedWindow = WindowsWindow | LinuxWindow;

/**
 * Get the appropriate platform module based on current OS
 */
function getPlatform() {
	if (isWindowsPlatform()) {
		return import('../platform/windows.js');
	}
	if (isLinuxPlatform()) {
		return import('../platform/linux.js');
	}
	throw new Error(`Unsupported platform: ${process.platform}`);
}

/**
 * Window Manager class
 * Provides unified interface for window operations across platforms
 */
export class WindowManager {
	private cachedWindows: DetectedWindow[] = [];
	private lastRefresh: number = 0;
	private cacheTimeout: number = 5000; // 5 seconds cache

	/**
	 * Detect all open browser windows
	 * Uses caching to avoid excessive queries
	 */
	async detectBrowserWindows(forceRefresh: boolean = false): Promise<DetectedWindow[]> {
		const now = Date.now();

		// Return cached results if still valid
		if (!forceRefresh && 
			this.cachedWindows.length > 0 && 
			now - this.lastRefresh < this.cacheTimeout) {
			return this.cachedWindows;
		}

		try {
			const platform = await getPlatform();
			this.cachedWindows = await platform.detectBrowserWindows();
			this.lastRefresh = now;
			console.log('[WindowManager] Detected windows:', this.cachedWindows.length);
		} catch (error) {
			console.error('[WindowManager] Error detecting windows:', error);
			this.cachedWindows = [];
		}

		return this.cachedWindows;
	}

	/**
	 * Focus a specific window by ID
	 */
	async focusWindow(windowId: string): Promise<boolean> {
		try {
			const platform = await getPlatform();
			const result = await platform.focusWindow(windowId);
			console.log('[WindowManager] Focus result:', result, 'for window:', windowId);
			return result;
		} catch (error) {
			console.error('[WindowManager] Error focusing window:', error);
			return false;
		}
	}

	/**
	 * Get idle time in milliseconds
	 */
	async getIdleTime(): Promise<number> {
		try {
			const platform = await getPlatform();
			return await platform.getIdleTime();
		} catch (error) {
			console.error('[WindowManager] Error getting idle time:', error);
			return 0;
		}
	}

	/**
	 * Check platform dependencies
	 */
	async checkPlatformDependencies(): Promise<{
		supported: boolean;
		missing: string[];
	}> {
		if (isWindowsPlatform()) {
			return { supported: true, missing: [] };
		}

		if (isLinuxPlatform()) {
			const deps = await checkDependencies();
			const missing: string[] = [];
			
			if (!deps.xdotool) missing.push('xdotool');
			if (!deps.xprintidle) missing.push('xprintidle');

			return {
				supported: missing.length === 0,
				missing
			};
		}

		return {
			supported: false,
			missing: [process.platform]
		};
	}

	/**
	 * Clear the window cache
	 */
	clearCache(): void {
		this.cachedWindows = [];
		this.lastRefresh = 0;
	}

	/**
	 * Get platform name
	 */
	getPlatformName(): string {
		if (isWindowsPlatform()) return 'windows';
		if (isLinuxPlatform()) return 'linux';
		return 'unknown';
	}
}

// Export singleton instance
export const windowManager = new WindowManager();