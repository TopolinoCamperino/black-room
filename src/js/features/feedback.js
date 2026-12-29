import { activateModalAccessibility, deactivateModalAccessibility } from '../utils/modal-accessibility.js';

export const feedbackFeatureMethods = {
// EmailJS Configuration
    async initEmailJS() {
        if (!this.emailJSClientPromise) {
            this.emailJSClientPromise = import('@emailjs/browser').then(({ default: emailjs }) => {
                emailjs.init({ publicKey: 'JItjse8Rnt6qg0aAU' });
                return emailjs;
            }).catch(error => {
                this.emailJSClientPromise = null;
                throw error;
            });
        }
        return this.emailJSClientPromise;
    },

// Bug Report Modal Methods
    setupBugReport() {
        if (this.bugReportListenersSetup) return;
        this.bugReportListenersSetup = true;
        const modal = document.getElementById('bug-report-modal');
        const closeBtn = modal.querySelector('.modal-close');
        const cancelBtn = document.getElementById('bug-report-cancel');
        const sendBtn = document.getElementById('bug-report-send');
        const backdrop = modal.querySelector('.modal-backdrop');

        // Close modal functions
        const closeModal = () => this.hideBugReportModal();
        closeBtn?.addEventListener('click', closeModal);
        cancelBtn?.addEventListener('click', closeModal);
        backdrop?.addEventListener('click', closeModal);
        document.addEventListener('keydown', event => {
            if (event.key === 'Escape' && modal.classList.contains('show')) closeModal();
        });

        // Send bug report
        sendBtn?.addEventListener('click', () => this.sendBugReport());

        // Real-time validation
        const messageField = document.getElementById('report-message');
        messageField?.addEventListener('input', () => this.validateBugReportForm());
    },

showBugReportModal() {
        const modal = document.getElementById('bug-report-modal');
        modal.classList.add('show');
        activateModalAccessibility(modal, '#report-type');
        document.body.style.overflow = 'hidden';

        // Reset form
        this.resetBugReportForm();
        this.validateBugReportForm();
    },

hideBugReportModal() {
        const modal = document.getElementById('bug-report-modal');
        modal.classList.remove('show');
        deactivateModalAccessibility(modal);
        document.body.style.overflow = '';
    },

getUserInfo(includePersonalData = false) {
        if (!includePersonalData) return { email: null, displayName: null };
        // Get user info from authenticated user
        try {
            if (window.authManager && window.authManager.isUserAuthenticated()) {
                return {
                    email: window.authManager.getUserEmail(),
                    displayName: window.authManager.getDisplayName()
                };
            }
        } catch (error) {
            console.error('Error getting user info:', error);
        }
        return {
            email: null,
            displayName: null
        };
    },

resetBugReportForm() {
        document.getElementById('report-type').value = 'bug';
        document.getElementById('report-message').value = '';
        const includeIdentity = document.getElementById('report-include-identity');
        if (includeIdentity) includeIdentity.checked = false;
    },

validateBugReportForm() {
        const message = document.getElementById('report-message').value.trim();
        const sendBtn = document.getElementById('bug-report-send');

        if (message.length === 0) {
            sendBtn.disabled = true;
            return false;
        } else {
            sendBtn.disabled = false;
            return true;
        }
    },

async sendBugReport() {
        if (!this.validateBugReportForm()) {
            this.showNotification('Per favore compila la descrizione');
            return;
        }

        const type = document.getElementById('report-type').value;
        const message = document.getElementById('report-message').value.trim();
        const includePersonalData = document.getElementById('report-include-identity')?.checked === true;
        const userInfo = this.getUserInfo(includePersonalData);

        const sendBtn = document.getElementById('bug-report-send');
        sendBtn.disabled = true;
        sendBtn.textContent = 'Invio...';

        try {
            // Prepare template parameters
            const templateParams = {
                report_type: type === 'bug' ? 'Bug Report' : type === 'feature' ? 'Feature Request' : 'Feedback',
                message: message,
                user_email: userInfo.email || 'Non disponibile',
                user_name: userInfo.displayName || 'Utente anonimo',
                timestamp: new Date().toLocaleString('it-IT')
            };

            // Send email via EmailJS
            const emailjs = await this.initEmailJS();
            await emailjs.send(
                'service_neyy8iw',    // Service ID
                'template_tabs7bl',   // Template ID
                templateParams
            );

            // Show success message
            this.hideBugReportModal();
            this.showNotification('Segnalazione inviata con successo! Grazie per il feedback 🙏');

        } catch (error) {
            console.error('Error sending bug report:', error);

            // Fallback to mailto if EmailJS fails
            try {
                const encodedEmail = this.encodeEmail();
                const subject = `[WatchTracker] ${type === 'bug' ? 'Bug Report' : type === 'feature' ? 'Feature Request' : 'Feedback'}`;
                const body = `Tipo: ${type}\n\nDescrizione:\n${message}\n\n${userInfo.email ? `Email contatto: ${userInfo.email}\n\n` : ''}--- Inviato da WatchTracker ---`;
                const mailtoLink = `mailto:${encodedEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
                const openExternal = window.electronAPI?.openExternal;
                if (typeof openExternal === 'function') {
                    await openExternal(mailtoLink);
                } else {
                    window.location.href = mailtoLink;
                }
                this.showNotification('Email client aperto come fallback');
            } catch (fallbackError) {
                console.error('Fallback failed:', fallbackError);
                this.showNotification('Errore nell\'invio. Riprova più tardi.');
            }
        } finally {
            sendBtn.disabled = false;
            sendBtn.textContent = 'Invia Segnalazione';
        }
    },

encodeEmail() {
        // Split and encode email to make it less obvious in source code
        const parts = ['luca', 'selvaggi', 'majo', 'gmail', 'com'];
        return `${parts[0]}.${parts[1]}.${parts[2]}@${parts[3]}.${parts[4]}`;
    }
};
