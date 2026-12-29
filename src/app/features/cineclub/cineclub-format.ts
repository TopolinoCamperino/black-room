type ClubMemberIdentity = { displayName: string; role: 'admin' | 'member' };

export function normalizeCineClubSearch(value: string): string {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'").trim().toLocaleLowerCase();
}

export function compareCineClubMembers(a: ClubMemberIdentity, b: ClubMemberIdentity): number {
    return Number(b.role === 'admin') - Number(a.role === 'admin')
        || a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' });
}

export function memberInitials(name: string): string {
    const words = name.trim().split(/\s+/).slice(0, 2);
    return words.map(word => word.match(/[\p{L}\p{N}]\p{M}*/u)?.[0] ?? '').join('').toLocaleUpperCase() || '—';
}

export function formatCineClubRating(value: number | null | undefined): string {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
    const numeric = Number(value);
    return numeric % 1 === 0
        ? numeric.toFixed(1)
        : numeric.toFixed(2).replace(/0+$/, '');
}

export function formatCineClubDate(value: string | null | undefined, long = false): string {
    if (!value) return '';
    const date = new Date(`${value}T00:00:00`);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleDateString('it-IT', {
        day: '2-digit',
        month: long ? 'long' : 'short',
        year: 'numeric'
    });
}

export function cineClubPosterUrl(path: string | null, size: 'w185' | 'w300' = 'w300'): string | null {
    if (!path) return null;
    if (path.startsWith('http')) {
        return path.replace(/\/t\/p\/(?:w\d+|original)\//, `/t/p/${size}/`);
    }
    return `https://image.tmdb.org/t/p/${size}${path}`;
}

export function downloadCineClubFile(content: string, filename: string, mimeType: string): void {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
}
