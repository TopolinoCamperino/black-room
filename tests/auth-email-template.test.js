import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const template = readFileSync(resolve(process.cwd(), 'supabase/templates/confirmation.html'), 'utf8');
const config = readFileSync(resolve(process.cwd(), 'supabase/config.toml'), 'utf8');

describe('Supabase confirmation email template', () => {
    it('is wired to the confirmation template and provides the button and fallback URL', () => {
        expect(config).toContain('[auth.email.template.confirmation]');
        expect(config).toContain('subject = "Conferma la tua email · Black Room"');
        expect(config).toContain('content_path = "./supabase/templates/confirmation.html"');
        expect(template.match(/\{\{ \.ConfirmationURL \}\}/g)).toHaveLength(3);
        expect(template).toContain('Conferma email</a>');
        expect(template).toContain('Se il pulsante non funziona, copia questo link nel browser:');
        expect(template).not.toMatch(/<script\b|<style\b|fonts\.googleapis\.com/i);
    });
});
