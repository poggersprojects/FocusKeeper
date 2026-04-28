/**
 * Preload Script
 * Exposes safe IPC methods to the renderer process
 */

import { contextBridge, ipcRenderer } from 'electron';

// Expose protected methods to renderer
contextBridge.exposeInMainWorld('focusKeeper', {
	// Configuration
	getConfig: () => ipcRenderer.invoke('config:get'),
	updateConfig: (updates: Record<string, unknown>) => ipcRenderer.invoke('config:update', updates),
	
	// Windows
	listWindows: (forceRefresh?: boolean) => ipcRenderer.invoke('windows:list', forceRefresh),
	
	// Scheduler
	startScheduler: () => ipcRenderer.invoke('scheduler:start'),
	stopScheduler: () => ipcRenderer.invoke('scheduler:stop'),
	getSchedulerState: () => ipcRenderer.invoke('scheduler:state'),
	
	// Focus stats
	getFocusStats: () => ipcRenderer.invoke('focus:stats'),
	
	// Platform
	checkPlatform: () => ipcRenderer.invoke('platform:check'),
	
	// Window management
	openSettings: () => ipcRenderer.invoke('window:openSettings'),
	quit: () => ipcRenderer.invoke('app:quit')
});