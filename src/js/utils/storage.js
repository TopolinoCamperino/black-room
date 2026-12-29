export class Storage {
    constructor() {
        this.prefix = 'movieTracker_';
        this.maxCacheSize = 100; // Massimo numero di film nella cache
        this.cacheExpiry = 24 * 60 * 60 * 1000; // 24 ore in millisecondi
    }

    // Metodi generici per localStorage
    set(key, value) {
        try {
            const data = {
                value: value,
                timestamp: Date.now()
            };
            localStorage.setItem(this.prefix + key, JSON.stringify(data));
            return true;
        } catch (error) {
            return false;
        }
    }

    get(key, defaultValue = null) {
        try {
            const item = localStorage.getItem(this.prefix + key);
            if (!item) return defaultValue;
            
            const data = JSON.parse(item);
            return data.value;
        } catch (error) {
            return defaultValue;
        }
    }

    remove(key) {
        try {
            localStorage.removeItem(this.prefix + key);
            return true;
        } catch (error) {
            return false;
        }
    }

    clear() {
        try {
            const keys = Object.keys(localStorage);
            keys.forEach(key => {
                if (key.startsWith(this.prefix)) {
                    localStorage.removeItem(key);
                }
            });
            return true;
        } catch (error) {
            return false;
        }
    }

    // Cache per i film
    cacheMovie(movieId, movieData) {
        const cacheKey = `movie_${movieId}`;
        const cacheData = {
            data: movieData,
            timestamp: Date.now()
        };
        
        this.set(cacheKey, cacheData);
        this.manageCacheSize();
    }

    getCachedMovie(movieId) {
        const cacheKey = `movie_${movieId}`;
        const cachedData = this.get(cacheKey);
        
        if (!cachedData) return null;
        
        // Controlla se la cache è scaduta
        if (Date.now() - cachedData.timestamp > this.cacheExpiry) {
            this.remove(cacheKey);
            return null;
        }
        
        return cachedData.data;
    }

    manageCacheSize() {
        const movieKeys = this.getMovieKeys();
        
        if (movieKeys.length > this.maxCacheSize) {
            // Ordina per timestamp e rimuovi i più vecchi
            const sortedKeys = movieKeys
                .map(key => ({
                    key: key,
                    timestamp: this.get(key.replace(this.prefix, ''))?.timestamp || 0
                }))
                .sort((a, b) => a.timestamp - b.timestamp);
            
            const keysToRemove = sortedKeys.slice(0, movieKeys.length - this.maxCacheSize);
            keysToRemove.forEach(item => {
                localStorage.removeItem(item.key);
            });
        }
    }

    getMovieKeys() {
        const keys = Object.keys(localStorage);
        return keys.filter(key => key.startsWith(this.prefix + 'movie_'));
    }

    // Preferenze utente
    saveUserPreferences(preferences) {
        return this.set('userPreferences', preferences);
    }

    getUserPreferences() {
        return this.get('userPreferences', {
            theme: 'dark',
            language: 'it',
            autoplay: false,
            notifications: true
        });
    }

    // Lista di ricerche recenti
    addRecentSearch(query) {
        const recentSearches = this.getRecentSearches();
        
        // Rimuovi la query se già presente
        const filtered = recentSearches.filter(search => search !== query);
        
        // Aggiungi all'inizio
        filtered.unshift(query);
        
        // Mantieni solo le ultime 10 ricerche
        const trimmed = filtered.slice(0, 10);
        
        this.set('recentSearches', trimmed);
    }

    getRecentSearches() {
        return this.get('recentSearches', []);
    }

    clearRecentSearches() {
        return this.remove('recentSearches');
    }

    // Sessione temporanea (dati che scadono alla chiusura del browser)
    setSessionData(key, value) {
        try {
            sessionStorage.setItem(this.prefix + key, JSON.stringify(value));
            return true;
        } catch (error) {
            return false;
        }
    }

    getSessionData(key, defaultValue = null) {
        try {
            const item = sessionStorage.getItem(this.prefix + key);
            return item ? JSON.parse(item) : defaultValue;
        } catch (error) {
            return defaultValue;
        }
    }

    // Backup e restore
    exportData() {
        const data = {};
        const keys = Object.keys(localStorage);
        
        keys.forEach(key => {
            if (key.startsWith(this.prefix)) {
                data[key] = localStorage.getItem(key);
            }
        });
        
        return {
            data: data,
            exportDate: new Date().toISOString(),
            version: '1.0'
        };
    }

    importData(backupData) {
        try {
            if (!backupData.data) {
                throw new Error('Invalid backup data format');
            }
            
            // Cancella i dati esistenti
            this.clear();
            
            // Importa i nuovi dati
            Object.entries(backupData.data).forEach(([key, value]) => {
                localStorage.setItem(key, value);
            });
            
            return true;
        } catch (error) {
            return false;
        }
    }

    // Statistiche di utilizzo
    incrementCounter(counterName) {
        const counters = this.get('counters', {});
        counters[counterName] = (counters[counterName] || 0) + 1;
        this.set('counters', counters);
    }

    getCounter(counterName) {
        const counters = this.get('counters', {});
        return counters[counterName] || 0;
    }

    resetCounter(counterName) {
        const counters = this.get('counters', {});
        delete counters[counterName];
        this.set('counters', counters);
    }

    // Log degli errori
    logError(error, context = '') {
        const errorLogs = this.get('errorLogs', []);
        
        const errorEntry = {
            message: error.message || error,
            context: context,
            timestamp: new Date().toISOString(),
            userAgent: navigator.userAgent
        };
        
        errorLogs.push(errorEntry);
        
        // Mantieni solo gli ultimi 50 errori
        if (errorLogs.length > 50) {
            errorLogs.splice(0, errorLogs.length - 50);
        }
        
        this.set('errorLogs', errorLogs);
    }

    getErrorLogs() {
        return this.get('errorLogs', []);
    }

    clearErrorLogs() {
        return this.remove('errorLogs');
    }

    // Utility per dimensioni storage
    getStorageSize() {
        let total = 0;
        
        for (let key in localStorage) {
            if (localStorage.hasOwnProperty(key) && key.startsWith(this.prefix)) {
                total += localStorage[key].length + key.length;
            }
        }
        
        return total;
    }

    getStorageSizeFormatted() {
        const bytes = this.getStorageSize();
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        
        if (bytes === 0) return '0 Byte';
        
        const i = parseInt(Math.floor(Math.log(bytes) / Math.log(1024)));
        return Math.round(bytes / Math.pow(1024, i) * 100) / 100 + ' ' + sizes[i];
    }

    // Controllo disponibilità storage
    isStorageAvailable() {
        try {
            const test = '__storage_test__';
            localStorage.setItem(test, test);
            localStorage.removeItem(test);
            return true;
        } catch (error) {
            return false;
        }
    }

    // Pulizia automatica dati scaduti
    cleanExpiredData() {
        const keys = Object.keys(localStorage);
        let cleanedCount = 0;
        
        keys.forEach(key => {
            if (key.startsWith(this.prefix)) {
                try {
                    const item = localStorage.getItem(key);
                    const data = JSON.parse(item);
                    
                    if (data.timestamp && Date.now() - data.timestamp > this.cacheExpiry) {
                        localStorage.removeItem(key);
                        cleanedCount++;
                    }
                } catch (error) {
                    // Se non riesce a parsare, rimuovi l'item corrotto
                    localStorage.removeItem(key);
                    cleanedCount++;
                }
            }
        });
        
        return cleanedCount;
    }

    // Debug e monitoring
    getStorageInfo() {
        return {
            totalSize: this.getStorageSizeFormatted(),
            itemCount: this.getItemCount(),
            movieCacheCount: this.getMovieKeys().length,
            isAvailable: this.isStorageAvailable(),
            lastCleanup: this.get('lastCleanup'),
            version: '1.0'
        };
    }

    getItemCount() {
        const keys = Object.keys(localStorage);
        return keys.filter(key => key.startsWith(this.prefix)).length;
    }

    // Esegui pulizia automatica all'inizializzazione
    init() {
        if (this.isStorageAvailable()) {
            // Pulisci i dati scaduti se è passato più di un giorno dall'ultima pulizia
            const lastCleanup = this.get('lastCleanup');
            const dayInMs = 24 * 60 * 60 * 1000;
            
            if (!lastCleanup || Date.now() - lastCleanup > dayInMs) {
                const cleaned = this.cleanExpiredData();
                this.set('lastCleanup', Date.now());
                
                if (cleaned > 0) {
                    console.log(`Storage cleanup: removed ${cleaned} expired items`);
                }
            }
        }
    }
}