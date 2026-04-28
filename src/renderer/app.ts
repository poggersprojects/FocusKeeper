/**
 * FocusKeeper Renderer - Settings UI Logic
 */

// Type definitions for the exposed API
interface FocusKeeperAPI {
	getConfig: () => Promise<Config>;
	updateConfig: (updates: Partial<Config>) => Promise<Config>;
	listWindows: (forceRefresh?: boolean) => Promise<WindowInfo[]>;
	startScheduler: () => Promise<boolean>;
	stopScheduler: () => Promise<boolean>;
	getSchedulerState: () => Promise<SchedulerState>;
	getFocusStats: () => Promise<FocusStats>;
	checkPlatform: () => Promise<PlatformDeps>;
	openSettings: () => Promise<boolean>;
	quit: () => Promise<void>;
}

interface Config {
	mode: 'single' | 'cycle';
	selectedWindows: string[];
	intervalMs: number;
	idleThresholdMs: number | null;
	globalShortcut: string;
}

interface WindowInfo {
	id: string;
	title: string;
	processName: string;
}

interface SchedulerState {
	running: boolean;
	mode: 'single' | 'cycle';
	currentIndex: number;
	intervalMs: number;
}

interface FocusStats {
	lastFocusedWindow: string | null;
	focusCount: number;
}

interface PlatformDeps {
	supported: boolean;
	missing: string[];
}

declare global {
	interface Window {
		focusKeeper: FocusKeeperAPI;
	}
}

// DOM Elements
const schedulerStatus = document.getElementById('schedulerStatus') as HTMLElement;
const currentMode = document.getElementById('currentMode') as HTMLElement;
const currentInterval = document.getElementById('currentInterval') as HTMLElement;
const focusCountEl = document.getElementById('focusCount') as HTMLElement;
const windowList = document.getElementById('windowList') as HTMLElement;
const refreshWindowsBtn = document.getElementById('refreshWindows') as HTMLButtonElement;
const modeInputs = document.querySelectorAll('input[name="mode"]') as NodeListOf<HTMLInputElement>;
const intervalInput = document.getElementById('intervalInput') as HTMLInputElement;
const idleInput = document.getElementById('idleInput') as HTMLInputElement;
const startBtn = document.getElementById('startBtn') as HTMLButtonElement;
const stopBtn = document.getElementById('stopBtn') as HTMLButtonElement;
const presetButtons = document.querySelectorAll('.preset-buttons .btn');

// State
let currentConfig: Config | null = null;
let availableWindows: WindowInfo[] = [];

/**
 * Initialize the UI
 */
async function init(): Promise<void> {
	console.log('[Renderer] Initializing');
	
	// Check platform
	const platform = await window.focusKeeper.checkPlatform();
	if (!platform.supported) {
		showError(`Platform not supported. Missing: ${platform.missing.join(', ')}`);
		return;
	}
	
	// Load config
	await loadConfig();
	
	// Load windows
	await loadWindows();
	
	// Load scheduler state
	await updateSchedulerStatus();
	
	// Set up event listeners
	setupEventListeners();
	
	console.log('[Renderer] Initialized');
}

/**
 * Load configuration from main process
 */
async function loadConfig(): Promise<void> {
	try {
		currentConfig = await window.focusKeeper.getConfig();
		
		// Update UI
		modeInputs.forEach(input => {
			input.checked = input.value === currentConfig!.mode;
		});
		
		intervalInput.value = String(currentConfig!.intervalMs);
		
		if (currentConfig!.idleThresholdMs !== null) {
			idleInput.value = String(currentConfig!.idleThresholdMs);
		} else {
			idleInput.value = '';
		}
		
		currentMode.textContent = currentConfig!.mode;
		currentInterval.textContent = formatInterval(currentConfig!.intervalMs);
		
		console.log('[Renderer] Config loaded:', currentConfig);
	} catch (error) {
		console.error('[Renderer] Error loading config:', error);
		showError('Failed to load configuration');
	}
}

/**
 * Load available windows
 */
async function loadWindows(forceRefresh: boolean = false): Promise<void> {
	try {
		windowList.innerHTML = '<div class="loading">Loading windows...</div>';
		refreshWindowsBtn.disabled = true;
		
		availableWindows = await window.focusKeeper.listWindows(forceRefresh);
		
		renderWindowList();
	} catch (error) {
		console.error('[Renderer] Error loading windows:', error);
		windowList.innerHTML = '<div class="empty">Error loading windows</div>';
	} finally {
		refreshWindowsBtn.disabled = false;
	}
}

/**
 * Render the window list
 */
function renderWindowList(): void {
	if (availableWindows.length === 0) {
		windowList.innerHTML = '<div class="empty">No Chromium browser windows found</div>';
		return;
	}
	
	const selectedIds = new Set(currentConfig?.selectedWindows || []);
	
	const html = availableWindows.map(window => {
		const isSelected = selectedIds.has(window.id);
		return `
			<div class="window-item" data-id="${escapeHtml(window.id)}">
				<input type="checkbox" id="window-${window.id}" ${isSelected ? 'checked' : ''}>
				<div class="window-info">
					<div class="window-title">${escapeHtml(window.title)}</div>
					<div class="window-process">${escapeHtml(window.processName)}</div>
				</div>
			</div>
		`;
	}).join('');
	
	windowList.innerHTML = html;
	
	// Add click handlers for checkboxes
	const checkboxes = windowList.querySelectorAll('input[type="checkbox"]');
	checkboxes.forEach(checkbox => {
		checkbox.addEventListener('change', handleWindowSelect);
	});
}

/**
 * Handle window selection
 */
async function handleWindowSelect(event: Event): Promise<void> {
	const target = event.target as HTMLInputElement;
	const windowItem = target.closest('.window-item');
	const windowId = windowItem?.getAttribute('data-id');
	
	if (!windowId || !currentConfig) return;
	
	const isSelected = target.checked;
	const selectedWindows = [...currentConfig.selectedWindows];
	
	if (isSelected) {
		if (!selectedWindows.includes(windowId)) {
			selectedWindows.push(windowId);
		}
	} else {
		const index = selectedWindows.indexOf(windowId);
		if (index > -1) {
			selectedWindows.splice(index, 1);
		}
	}
	
	try {
		currentConfig = await window.focusKeeper.updateConfig({ selectedWindows });
		console.log('[Renderer] Updated selected windows');
	} catch (error) {
		console.error('[Renderer] Error updating config:', error);
		// Revert checkbox state
		target.checked = !isSelected;
	}
}

/**
 * Update scheduler status display
 */
async function updateSchedulerStatus(): Promise<void> {
	try {
		const state = await window.focusKeeper.getSchedulerState();
		const stats = await window.focusKeeper.getFocusStats();
		
		// Update status
		if (state.running) {
			schedulerStatus.textContent = 'Running';
			schedulerStatus.classList.remove('stopped');
			schedulerStatus.classList.add('running');
			startBtn.disabled = true;
			stopBtn.disabled = false;
		} else {
			schedulerStatus.textContent = 'Stopped';
			schedulerStatus.classList.remove('running');
			schedulerStatus.classList.add('stopped');
			startBtn.disabled = false;
			stopBtn.disabled = true;
		}
		
		// Update mode and interval
		currentMode.textContent = state.mode;
		currentInterval.textContent = formatInterval(state.intervalMs);
		
		// Update focus count
		focusCountEl.textContent = String(stats.focusCount);
	} catch (error) {
		console.error('[Renderer] Error updating scheduler status:', error);
	}
}

/**
 * Set up event listeners
 */
function setupEventListeners(): void {
	// Mode selection
	modeInputs.forEach(input => {
		input.addEventListener('change', async () => {
			if (!currentConfig) return;
			
			const mode = input.value as 'single' | 'cycle';
			try {
				currentConfig = await window.focusKeeper.updateConfig({ mode });
				currentMode.textContent = mode;
			} catch (error) {
				console.error('[Renderer] Error updating mode:', error);
				// Revert radio selection
				modeInputs.forEach(m => {
					m.checked = m.value === currentConfig!.mode;
				});
			}
		});
	});
	
	// Interval input
	intervalInput.addEventListener('change', async () => {
		if (!currentConfig) return;
		
		let value = parseInt(intervalInput.value, 10);
		
		// Clamp value
		value = Math.max(1000, Math.min(86400000, value));
		intervalInput.value = String(value);
		
		try {
			currentConfig = await window.focusKeeper.updateConfig({ intervalMs: value });
			currentInterval.textContent = formatInterval(value);
		} catch (error) {
			console.error('[Renderer] Error updating interval:', error);
		}
	});
	
	// Idle threshold input
	idleInput.addEventListener('change', async () => {
		if (!currentConfig) return;
		
		const value = idleInput.value.trim();
		let idleThresholdMs: number | null;
		
		if (value === '') {
			idleThresholdMs = null;
		} else {
			let parsed = parseInt(value, 10);
			parsed = Math.max(1000, Math.min(86400000, parsed));
			idleInput.value = String(parsed);
			idleThresholdMs = parsed;
		}
		
		try {
			currentConfig = await window.focusKeeper.updateConfig({ idleThresholdMs });
		} catch (error) {
			console.error('[Renderer] Error updating idle threshold:', error);
		}
	});
	
	// Preset buttons
	presetButtons.forEach(btn => {
		btn.addEventListener('click', () => {
			const interval = parseInt(btn.getAttribute('data-interval') || '30000', 10);
			intervalInput.value = String(interval);
			intervalInput.dispatchEvent(new Event('change'));
		});
	});
	
	// Refresh windows button
	refreshWindowsBtn.addEventListener('click', () => {
		loadWindows(true);
	});
	
	// Start button
	startBtn.addEventListener('click', async () => {
		try {
			await window.focusKeeper.startScheduler();
			await updateSchedulerStatus();
		} catch (error) {
			console.error('[Renderer] Error starting scheduler:', error);
			showError('Failed to start scheduler');
		}
	});
	
	// Stop button
	stopBtn.addEventListener('click', async () => {
		try {
			await window.focusKeeper.stopScheduler();
			await updateSchedulerStatus();
		} catch (error) {
			console.error('[Renderer] Error stopping scheduler:', error);
			showError('Failed to stop scheduler');
		}
	});
	
	// Periodic status update
	setInterval(updateSchedulerStatus, 2000);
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
 * Escape HTML special characters
 */
function escapeHtml(text: string): string {
	const div = document.createElement('div');
	div.textContent = text;
	return div.innerHTML;
}

/**
 * Show error message
 */
function showError(message: string): void {
	console.error('[Renderer]', message);
	// Could implement a toast notification here
	alert(message);
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', init);