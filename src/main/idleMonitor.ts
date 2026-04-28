/**
 * Idle Monitor
 * Tracks user idle time and provides idle state information
 */

import { windowManager } from './windowManager.js';

export interface IdleState {
	isIdle: boolean;
	idleTimeMs: number;
}

/**
 * Idle Monitor class
 * Monitors user idle time and determines if user is idle
 */
export class IdleMonitor {
	private thresholdMs: number | null = null;
	private lastCheck: number = 0;
	private cachedState: IdleState = {
		isIdle: false,
		idleTimeMs: 0
	};

	/**
	 * Set the idle threshold
	 */
	setThreshold(thresholdMs: number | null): void {
		this.thresholdMs = thresholdMs;
		console.log('[IdleMonitor] Threshold set to:', thresholdMs);
	}

	/**
	 * Get current idle state
	 */
	async getIdleState(): Promise<IdleState> {
		// Cache for 1 second to avoid excessive queries
		const now = Date.now();
		if (now - this.lastCheck < 1000) {
			return this.cachedState;
		}

		try {
			const idleTimeMs = await windowManager.getIdleTime();
			const isIdle = this.thresholdMs !== null && idleTimeMs >= this.thresholdMs;

			this.cachedState = { isIdle, idleTimeMs };
			this.lastCheck = now;

			return this.cachedState;
		} catch (error) {
			console.error('[IdleMonitor] Error getting idle state:', error);
			return { isIdle: false, idleTimeMs: 0 };
		}
	}

	/**
	 * Check if user is currently idle
	 */
	async isUserIdle(): Promise<boolean> {
		const state = await this.getIdleState();
		return state.isIdle;
	}

	/**
	 * Get current idle time in milliseconds
	 */
	async getIdleTime(): Promise<number> {
		const state = await this.getIdleState();
		return state.idleTimeMs;
	}

	/**
	 * Get the configured threshold
	 */
	getThreshold(): number | null {
		return this.thresholdMs;
	}
}

// Export singleton instance
export const idleMonitor = new IdleMonitor();