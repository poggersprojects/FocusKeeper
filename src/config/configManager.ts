/**
 * Configuration Manager for FocusKeeper
 * Handles loading, saving, and managing configuration persistence
 */

import { writeFile, readFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { validateConfig, DEFAULT_CONFIG, type FocusKeeperConfig } from './defaultConfig.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Determine config file location
function getConfigPath(): string {
	const userDataPath = process.env.APPDATA || 
		process.env.HOME || 
		process.cwd();
	return join(userDataPath, 'FocusKeeper', 'config.json');
}

/**
 * Configuration Manager class
 * Manages persistent configuration storage
 */
export class ConfigManager {
	private config: FocusKeeperConfig;
	private configPath: string;
	private saveDebounceTimer: NodeJS.Timeout | null = null;

	constructor(configPath?: string) {
		this.configPath = configPath || getConfigPath();
		this.config = { ...DEFAULT_CONFIG };
	}

	/**
	 * Get the current configuration
	 */
	getConfig(): FocusKeeperConfig {
		return { ...this.config };
	}

	/**
	 * Update configuration with new values
	 * Validates and persists changes
	 */
	async updateConfig(updates: Partial<FocusKeeperConfig>): Promise<FocusKeeperConfig> {
		const merged = {
			...this.config,
			...updates
		};
		
		this.config = validateConfig(merged);
		await this.saveConfig();
		
		return this.getConfig();
	}

	/**
	 * Load configuration from file
	 * Creates default config if file doesn't exist
	 */
	async loadConfig(): Promise<FocusKeeperConfig> {
		try {
			if (existsSync(this.configPath)) {
				const data = await readFile(this.configPath, 'utf-8');
				const parsed = JSON.parse(data);
				this.config = validateConfig(parsed);
				console.log('[ConfigManager] Loaded config from:', this.configPath);
			} else {
				console.log('[ConfigManager] No config file found, using defaults');
				this.config = { ...DEFAULT_CONFIG };
				await this.saveConfig();
			}
		} catch (error) {
			console.error('[ConfigManager] Error loading config:', error);
			this.config = { ...DEFAULT_CONFIG };
		}

		return this.getConfig();
	}

	/**
	 * Save configuration to file
	 * Uses debouncing to prevent excessive disk writes
	 */
	async saveConfig(): Promise<void> {
		// Clear existing debounce timer
		if (this.saveDebounceTimer) {
			clearTimeout(this.saveDebounceTimer);
		}

		// Debounce save operations
		return new Promise((resolve) => {
			this.saveDebounceTimer = setTimeout(async () => {
				try {
					const dir = dirname(this.configPath);
					if (!existsSync(dir)) {
						await mkdir(dir, { recursive: true });
					}

					await writeFile(
						this.configPath,
						JSON.stringify(this.config, null, '\t'),
						'utf-8'
					);
					console.log('[ConfigManager] Config saved');
				} catch (error) {
					console.error('[ConfigManager] Error saving config:', error);
				}
				resolve();
			}, 100);
		});
	}

	/**
	 * Force immediate save (bypass debounce)
	 */
	async saveConfigSync(): Promise<void> {
		if (this.saveDebounceTimer) {
			clearTimeout(this.saveDebounceTimer);
			this.saveDebounceTimer = null;
		}

		try {
			const dir = dirname(this.configPath);
			if (!existsSync(dir)) {
				await mkdir(dir, { recursive: true });
			}

			await writeFile(
				this.configPath,
				JSON.stringify(this.config, null, '\t'),
				'utf-8'
			);
			console.log('[ConfigManager] Config saved (sync)');
		} catch (error) {
			console.error('[ConfigManager] Error saving config:', error);
		}
	}

	/**
	 * Get the config file path
	 */
	getConfigPath(): string {
		return this.configPath;
	}
}

// Export singleton instance
export const configManager = new ConfigManager();