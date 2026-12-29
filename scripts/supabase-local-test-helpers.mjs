import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';

export const projectDirectory = resolve(import.meta.dirname, '..');

export function getLocalSupabase() {
    const cliPath = resolve(
        projectDirectory,
        'node_modules',
        'supabase',
        'dist',
        'supabase.js'
    );
    const result = spawnSync(
        process.execPath,
        [cliPath, 'status', '--output', 'json'],
        {
            cwd: projectDirectory,
            encoding: 'utf8',
            maxBuffer: 1024 * 1024
        }
    );

    if (result.status !== 0) {
        throw new Error(
            result.stderr || 'Impossibile leggere lo stato Supabase locale.'
        );
    }

    const status = JSON.parse(result.stdout);
    return {
        status,
        adminClient: createClient(status.API_URL, status.SERVICE_ROLE_KEY, {
            auth: { persistSession: false }
        }),
        userClient: createClient(status.API_URL, status.ANON_KEY, {
            auth: { persistSession: false }
        })
    };
}

export async function readJsonResponse(response) {
    const text = await response.text();
    try {
        return text ? JSON.parse(text) : {};
    } catch {
        return { raw: text };
    }
}

export async function invokeLocalFunction(status, name, accessToken, options = {}) {
    const headers = {
        apikey: status.ANON_KEY,
        'Content-Type': 'application/json'
    };
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

    const response = await fetch(`${status.API_URL}/functions/v1/${name}`, {
        method: options.method || 'POST',
        headers,
        body: options.body === undefined
            ? undefined
            : JSON.stringify(options.body)
    });

    return {
        status: response.status,
        body: await readJsonResponse(response)
    };
}
