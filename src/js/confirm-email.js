import { SupabaseElectronClient } from './utils/supabase-electron.js';
import './config/supabase.js';

// Confirm Email Change Handler
class ConfirmEmailHandler {
    constructor() {
        this.init();
    }

    async init() {
        try {
            // Aspetta che la configurazione sia disponibile
            await this.waitForConfig();
            
            // Inizializza il client Supabase
            this.supabaseClient = new SupabaseElectronClient(window.supabaseConfig);
            
            // Gestisce la conferma
            await this.handleEmailConfirmation();
            
        } catch (error) {
            console.error('Errore nell\'inizializzazione:', error);
            this.showError('Errore nell\'inizializzazione');
        }
    }

    async waitForConfig() {
        return new Promise((resolve) => {
            const checkConfig = () => {
                if (window.supabaseConfig) {
                    resolve();
                } else {
                    setTimeout(checkConfig, 100);
                }
            };
            checkConfig();
        });
    }

    async handleEmailConfirmation() {
        try {
            // Ottieni i parametri dall'URL
            const urlParams = new URLSearchParams(window.location.search);
            const token = urlParams.get('token');
            const type = urlParams.get('type');
            const tokenHash = urlParams.get('token_hash');
            
            if (!token && !tokenHash) {
                throw new Error('Token di conferma mancante');
            }

            // Usa token_hash se disponibile, altrimenti token
            const confirmationToken = tokenHash || token;

            // Conferma il cambio email
            const { user, error } = await this.supabaseClient.confirmEmailChange(confirmationToken);
            
            if (error) {
                throw error;
            }

            // Mostra successo
            this.showSuccess();
            
        } catch (error) {
            console.error('Errore nella conferma email:', error);
            this.showError(error.message || 'Errore nella conferma del cambio email');
        }
    }

    showSuccess() {
        document.getElementById('loading-state').style.display = 'none';
        document.getElementById('success-state').style.display = 'block';
        
        // Event listener per il pulsante "Vai all'App"
        document.getElementById('go-to-app').addEventListener('click', () => {
            window.location.href = './index.html';
        });
    }

    showError(message) {
        document.getElementById('loading-state').style.display = 'none';
        document.getElementById('error-state').style.display = 'block';
        document.getElementById('error-message').textContent = message;
        
        // Event listener per il pulsante "Riprova"
        document.getElementById('try-again').addEventListener('click', () => {
            window.location.reload();
        });
    }
}

// Inizializza quando il DOM è pronto
document.addEventListener('DOMContentLoaded', () => {
    new ConfirmEmailHandler();
});
