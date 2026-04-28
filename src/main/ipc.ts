/**
 * IPC Handler
 * Manages Electron IPC communication between main and renderer processes
 */

import { ipcMain, BrowserWindow, app } from 'electron';
import { configManager } from '../config/configManager.js';
import { windowManager } from './windowManager.js';
import { scheduler } from './scheduler.js';
import { focusManager } from './focusManager.js';
import type { FocusKeeperConfig } from '../config/defaultConfig.js';

/**
 * Register all IPC handlers
 */
export function registerIpcHandlers(): void {
	console.log('[IPC] Registering IPC handlers');

	// Get current configuration
	ipcMain.handle('config:get', async () => {
		return configManager.getConfig();
	});

	// Update configuration
	ipcMain.handle('config:update', async (_event, updates: Partial<FocusKeeperConfig>) => {
		const newConfig = await configManager.updateConfig(updates);
		
		// If scheduler is running, update it with new config
		if (scheduler.isRunning()) {
			await scheduler.updateFromConfig();
		}
		
		return newConfig;
	});

	// Get available windows
	ipcMain.handle('windows:list', async (_event, forceRefresh: boolean = false) => {
		return windowManager.detectBrowserWindows(forceRefresh);
	});

	// Start scheduler
	ipcMain.handle('scheduler:start', async () => {
		return await scheduler.start();
	});

	// Stop scheduler
	ipcMain.handle('scheduler:stop', async () => {
		scheduler.stop();
		return true;
	});

	// Get scheduler state
	ipcMain.handle('scheduler:state', async () => {
		return scheduler.getState();
	});

	// Get focus statistics
	ipcMain.handle('focus:stats', async () => {
		return {
			lastFocusedWindow: focusManager.getLastFocusedWindow(),
			focusCount: focusManager.getFocusCount()
		};
	});

	// Check platform dependencies
	ipcMain.handle('platform:check', async () => {
		return await windowManager.checkPlatformDependencies();
	});

	// Open settings window
	ipcMain.handle('window:openSettings', async () => {
		const { createSettingsWindow } = await import('./tray.js');
		createSettingsWindow();
		return true;
	});

	// Quit application
	ipcMain.handle('app:quit', async () => {
		app.quit();
	});

	console.log('[IPC] IPC handlers registered');
}

/**
 * Remove all IPC handlers
 */
export function removeIpcHandlers(): void {
	ipcMain.removeHandler('config:get');
	ipcMain.removeHandler('config:update');
	ipcMain.removeHandler('windows:list');
	ipcMain.removeHandler('scheduler:start');
	ipcMain.removeHandler('scheduler:stop');
	ipcMain.removeHandler('scheduler:state');
	ipcMain.removeHandler('focus:stats');
	ipcMain.removeHandler('platform:check');
	ipcMain.removeHandler('window:openSettings');
	ipcMain.removeHandler('app:quit');

	console.log('[IPC] IPC handlers removed');
}