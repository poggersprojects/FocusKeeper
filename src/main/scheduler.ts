/**
 * Scheduler
 * Manages timed focus operations in single or cycle mode
 */

import { configManager } from '../config/configManager.js';
import { windowManager, type DetectedWindow } from './windowManager.js';
import { idleMonitor } from './idleMonitor.js';
import { focusManager, type FocusResult } from './focusManager.js';

export interface SchedulerState {
	running: boolean;
	mode: 'single' | 'cycle';
	currentIndex: number;
	intervalMs: number;
}

/**
 * Scheduler class
 * Handles timed focus operations based on configuration
 */
export class Scheduler {
	private timer: NodeJS.Timeout | null = null;
	private state: SchedulerState = {
		running: false,
		mode: 'single',
		currentIndex: 0,
		intervalMs: 30000
	};

	/**
	 * Start the scheduler
	 */
	async start(): Promise<boolean> {
		if (this.state.running) {
			console.log('[Scheduler] Already running');
			return true;
		}

		const config = configManager.getConfig();

		// Validate we have windows to work with
		if (config.selectedWindows.length === 0) {
			console.error('[Scheduler] No windows selected');
			return false;
		}

		// Set up idle monitor
		idleMonitor.setThreshold(config.idleThresholdMs);

		this.state = {
			running: true,
			mode: config.mode,
			currentIndex: 0,
			intervalMs: config.intervalMs
		};

		console.log('[Scheduler] Starting in', config.mode, 'mode with interval:', config.intervalMs);

		// Run immediately, then schedule
		await this.tick();
		this.scheduleNext();

		return true;
	}

	/**
	 * Stop the scheduler
	 */
	stop(): void {
		if (this.timer) {
			clearTimeout(this.timer);
			this.timer = null;
		}

		this.state.running = false;
		console.log('[Scheduler] Stopped');
	}

	/**
	 * Check if scheduler is running
	 */
	isRunning(): boolean {
		return this.state.running;
	}

	/**
	 * Get current scheduler state
	 */
	getState(): SchedulerState {
		return { ...this.state };
	}

	/**
	 * Update scheduler with new config
	 */
	async updateFromConfig(): Promise<void> {
		if (!this.state.running) {
			return;
		}

		const config = configManager.getConfig();
		this.state.intervalMs = config.intervalMs;
		this.state.mode = config.mode;

		// Restart with new settings
		this.stop();
		await this.start();
	}

	/**
	 * Schedule the next tick
	 */
	private scheduleNext(): void {
		if (!this.state.running) {
			return;
		}

		this.timer = setTimeout(async () => {
			await this.tick();
			this.scheduleNext();
		}, this.state.intervalMs);
	}

	/**
	 * Execute one scheduler tick
	 */
	private async tick(): Promise<void> {
		if (!this.state.running) {
			return;
		}

		const config = configManager.getConfig();

		// Refresh window list to ensure windows still exist
		const windows = await windowManager.detectBrowserWindows(true);

		if (windows.length === 0) {
			console.log('[Scheduler] No browser windows found');
			return;
		}

		// Filter to only selected windows
		const selectedWindows = windows.filter(w => 
			config.selectedWindows.includes(w.id)
		);

		if (selectedWindows.length === 0) {
			console.log('[Scheduler] Selected windows not found');
			return;
		}

		// Execute based on mode
		let result: FocusResult;

		if (this.state.mode === 'single') {
			// Single mode: focus the first selected window
			result = await focusManager.focusWindow(selectedWindows[0].id);
		} else {
			// Cycle mode: focus next in sequence
			result = await focusManager.focusNextInCycle(
				this.state.currentIndex,
				selectedWindows
			);

			// Advance to next window
			if (result.success && !result.skipped) {
				this.state.currentIndex = (this.state.currentIndex + 1) % selectedWindows.length;
			}
		}

		console.log('[Scheduler] Tick result:', result);
	}
}

// Export singleton instance
export const scheduler = new Scheduler();