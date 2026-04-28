/**
 * FocusKeeper - Main Entry Point
 * Cross-platform desktop application to automatically bring browser windows to foreground
 */

import { app, BrowserWindow } from 'electron';
import { configManager } from '../config/configManager.js';
import { registerIpcHandlers, removeIpcHandlers } from './ipc.js';
import { 
	createTray, 
	destroyTray, 
	registerGlobalShortcut, 
	unregisterGlobalShortcuts,
	createSettingsWindow,
	updateTrayMenu
} from './tray.js';
import { scheduler } from './scheduler.js';
import { windowManager } from './windowManager.js';

// Disable GPU acceleration for compatibility
app.disableHardwareAcceleration();

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
	console.error('[Main] Uncaught exception:', error);
});

process.on('unhandledRejection', (reason) => {
	console.error('[Main] Unhandled rejection:', reason);
});

/**
 * Initialize the application
 */
async function initialize(): Promise<void> {
	console.log('[Main] Initializing FocusKeeper');
	console.log('[Main] Platform:', process.platform);
	console.log('[Main] Electron version:', process.versions.electron);
	console.log('[Main] Node version:', process.versions.node);

	// Check platform support
	const deps = await windowManager.checkPlatformDependencies();
	
	if (!deps.supported) {
		console.error('[Main] Platform dependencies missing:', deps.missing);
		if (process.platform !== 'win32' && process.platform !== 'linux') {
			console.error('[Main] Unsupported platform:', process.platform);
			app.quit();
			return;
		}
	}

	// Load configuration
	await configManager.loadConfig();
	console.log('[Main] Config loaded:', configManager.getConfig());

	// Register IPC handlers
	registerIpcHandlers();

	// Create system tray
	createTray();

	// Register global shortcut
	registerGlobalShortcut();

	console.log('[Main] FocusKeeper initialized');
}

/**
 * App ready event
 */
app.whenReady().then(async () => {
	console.log('[Main] App ready');
	
	await initialize();
	
	// macOS: Re-create window if dock icon clicked
	app.on('activate', () => {
		if (BrowserWindow.getAllWindows().length === 0) {
			createSettingsWindow();
		}
	});
});

/**
 * App window all closed event
 * On macOS, apps typically stay active until explicitly quit
 */
app.on('window-all-closed', () => {
	// Don't quit on macOS
	if (process.platform !== 'darwin') {
		// On Windows/Linux, keep running in tray
		// App will only quit via tray menu or global shortcut
	}
});

/**
 * Before quit event
 */
app.on('before-quit', () => {
	console.log('[Main] App quitting');
	
	// Stop scheduler
	scheduler.stop();
	
	// Unregister shortcuts
	unregisterGlobalShortcuts();
	
	// Remove IPC handlers
	removeIpcHandlers();
	
	// Destroy tray
	destroyTray();
});

/**
 * Will quit event
 */
app.on('will-quit', () => {
	console.log('[Main] App will quit');
});

// Export for testing
export { initialize };