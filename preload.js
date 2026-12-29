const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
    if (typeof callback !== 'function') throw new TypeError('Callback IPC non valido');
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
}

// Espone soltanto le capacita desktop effettivamente usate dal renderer.
contextBridge.exposeInMainWorld('electronAPI', {
    // Configurazione pubblica: nessun segreto viene esposto al renderer.
    getSupabaseConfig: () => ipcRenderer.invoke('get-supabase-config'),
    openExternal: (url) => ipcRenderer.invoke('open-external', url),

    // Auth Events
    onAuthConfirmed: (callback) => subscribe('auth-confirmed', callback),
    onDeepLinkError: (callback) => subscribe('deep-link-error', callback),
    onResetPasswordReceived: (callback) => subscribe('reset-password-received', callback)
});

// Additional security measures
window.addEventListener('DOMContentLoaded', () => {
    // Remove node integration artifacts if any
    delete window.require;
    delete window.exports;
    delete window.module;
});
