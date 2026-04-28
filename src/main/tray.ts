/**
 * System Tray and Settings Window Manager
 * Handles tray icon, menu, and settings UI
 */

import { 
	app, 
	Menu, 
	Tray, 
	BrowserWindow, 
	globalShortcut,
	nativeImage 
} from 'electron';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { configManager } from '../config/configManager.js';
import { scheduler } from './scheduler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Track instances
let tray: Tray | null = null;
let settingsWindow: BrowserWindow | null = null;

/**
 * Create a simple tray icon using nativeImage
 */
function createTrayIcon(): nativeImage {
	// Create a simple 16x16 icon programmatically
	// This creates a basic "FK" icon representation
	const size = 16;
	const canvas = Buffer.alloc(size * size * 4);
	
	// Fill with transparent background
	for (let i = 0; i < size * size; i++) {
		canvas[i * 4] = 0;     // R
		canvas[i * 4 + 1] = 0; // G
		canvas[i * 4 + 2] = 0; // B
		canvas[i * 4 + 3] = 0; // A (transparent)
	}
	
	// Draw a simple filled square (icon shape)
	for (let y = 2; y < 14; y++) {
		for (let x = 2; x < 14; x++) {
			const idx = (y * size + x) * 4;
			canvas[idx] = 100;     // R - blue-ish
			canvas[idx + 1] = 150; // G
			canvas[idx + 2] = 255; // B
			canvas[idx + 3] = 255; // A - opaque
		}
	}
	
	return nativeImage.createFromBuffer(canvas, { width: size, height: size });
}

/**
 * Create the system tray
 */
export function createTray(): Tray {
	console.log('[Tray] Creating system tray');
	
	const icon = createTrayIcon();
	tray = new Tray(icon);
	tray.setToolTip('FocusKeeper');
	
	updateTrayMenu();
	
	// Double-click to open settings
	tray.on('double-click', () => {
		createSettingsWindow();
	});
	
	return tray;
}

/**
 * Update the tray menu based on scheduler state
 */
export function updateTrayMenu(): void {
	if (!tray) return;
	
	const isRunning = scheduler.isRunning();
	const config = configManager.getConfig();
	
	const contextMenu = Menu.buildFromTemplate([
		{
			label: isRunning ? '⏹ Stop Scheduler' : '▶ Start Scheduler',
			click: async () => {
				if (isRunning) {
					scheduler.stop();
				} else {
					await scheduler.start();
				}
				updateTrayMenu();
			}
		},
		{ type: 'separator' },
		{
			label: 'Open Settings',
			click: () => {
				createSettingsWindow();
			}
		},
		{ type: 'separator' },
		{
			label: `Mode: ${config.mode}`,
			enabled: false
		},
		{
			label: `Interval: ${formatInterval(config.intervalMs)}`,
			enabled: false
		},
		{
			label: `Windows: ${config.selectedWindows.length}`,
			enabled: false
		},
		{ type: 'separator' },
		{
			label: 'Exit',
			click: () => {
				app.quit();
			}
		}
	]);
	
	tray.setContextMenu(contextMenu);
}

/**
 * Format interval for display
 */
function formatInterval(ms: number): string {
	if (ms < 60000) {
		return `${ms / 1000}s`;
	}
	if (ms < 3600000) {
		return `${Math.floor(ms / 60000)}m`;
	}
	return `${Math.floor(ms / 3600000)}h`;
}

/**
 * Create the settings window
 */
export function createSettingsWindow(): BrowserWindow {
	// If window already exists, focus it
	if (settingsWindow && !settingsWindow.isDestroyed()) {
		settingsWindow.focus();
		return settingsWindow;
	}
	
	console.log('[Tray] Creating settings window');
	
	settingsWindow = new BrowserWindow({
		width: 500,
		height: 600,
		resizable: false,
		center: true,
		webPreferences: {
			nodeIntegration: false,
			contextIsolation: true,
			preload: join(__dirname, 'preload.js')
		},
		icon: createTrayIcon()
	});
	
	// Load the renderer HTML
	const htmlPath = join(__dirname, '..', 'renderer', 'index.html');
	settingsWindow.loadFile(htmlPath);
	
	// Handle window close
	settingsWindow.on('closed', () => {
		settingsWindow = null;
	});
	
	// Remove menu bar
	settingsWindow.setMenuBarVisibility(false);
	
	return settingsWindow;
}

/**
 * Register global shortcut
 */
export function registerGlobalShortcut(): boolean {
	const config = configManager.getConfig();
	const shortcut = config.globalShortcut;
	
	try {
		// Unregister any existing shortcut
		globalShortcut.unregisterAll();
		
		// Register new shortcut
		const registered = globalShortcut.register(shortcut, () => {
			console.log('[Tray] Global shortcut triggered');
			scheduler.stop();
			app.quit();
		});
		
		if (registered) {
			console.log('[Tray] Global shortcut registered:', shortcut);
		} else {
			console.warn('[Tray] Failed to register global shortcut:', shortcut);
		}
		
		return registered;
	} catch (error) {
		console.error('[Tray] Error registering global shortcut:', error);
		return false;
	}
}

/**
 * Unregister global shortcuts
 */
export function unregisterGlobalShortcuts(): void {
	globalShortcut.unregisterAll();
	console.log('[Tray] Global shortcuts unregistered');
}

/**
 * Destroy tray
 */
export function destroyTray(): void {
	if (tray) {
		tray.destroy();
		tray = null;
	}
}

/**
 * Get tray instance
 */
export function getTray(): Tray | null {
	return tray;
}