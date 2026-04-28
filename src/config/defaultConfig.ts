/**
 * Default configuration for FocusKeeper
 * Provides safe default values with validation constraints
 */

export interface FocusKeeperConfig {
	mode: 'single' | 'cycle';
	selectedWindows: string[];
	intervalMs: number;
	idleThresholdMs: number | null;
	globalShortcut: string;
}

export const DEFAULT_CONFIG: FocusKeeperConfig = {
	mode: 'single',
	selectedWindows: [],
	intervalMs: 30000, // 30 seconds
	idleThresholdMs: null,
	globalShortcut: 'CommandOrControl+Alt+Q'
};

// Validation constraints
export const CONFIG_LIMITS = {
	intervalMs: {
		min: 1000,    // 1 second minimum
		max: 86400000 // 1 day maximum
	},
	idleThresholdMs: {
		min: 1000,
		max: 86400000
	}
} as const;

/**
 * Clamp a value between min and max
 */
function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, value));
}

/**
 * Validate and sanitize configuration values
 * Ensures all values are within safe bounds
 */
export function validateConfig(config: Partial<FocusKeeperConfig>): FocusKeeperConfig {
	const validated: FocusKeeperConfig = { ...DEFAULT_CONFIG };

	// Validate mode
	if (config.mode === 'single' || config.mode === 'cycle') {
		validated.mode = config.mode;
	}

	// Validate selectedWindows
	if (Array.isArray(config.selectedWindows)) {
		validated.selectedWindows = config.selectedWindows.filter(
			(w): w is string => typeof w === 'string' && w.length > 0
		);
	}

	// Validate intervalMs
	if (typeof config.intervalMs === 'number' && !Number.isNaN(config.intervalMs)) {
		validated.intervalMs = clamp(
			config.intervalMs,
			CONFIG_LIMITS.intervalMs.min,
			CONFIG_LIMITS.intervalMs.max
		);
	}

	// Validate idleThresholdMs
	if (typeof config.idleThresholdMs === 'number' && !Number.isNaN(config.idleThresholdMs)) {
		validated.idleThresholdMs = clamp(
			config.idleThresholdMs,
			CONFIG_LIMITS.idleThresholdMs.min,
			CONFIG_LIMITS.idleThresholdMs.max
		);
	} else if (config.idleThresholdMs === null) {
		validated.idleThresholdMs = null;
	}

	// Validate globalShortcut
	if (typeof config.globalShortcut === 'string' && config.globalShortcut.length > 0) {
		validated.globalShortcut = config.globalShortcut;
	}

	return validated;
}