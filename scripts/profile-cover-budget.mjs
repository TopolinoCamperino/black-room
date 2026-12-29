import { basename } from 'node:path';

export const MAX_PROFILE_COVER_BYTES = 1_600_000;

export function isProfileCoverAsset(path) {
    return /^poster-\d{2}-[\w-]+\.avif$/.test(basename(path));
}
