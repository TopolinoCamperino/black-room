const images = import.meta.glob<string>('../../../assets/friend-covers/web/poster-*.avif', {
    eager: true, import: 'default', query: '?url'
});
export const friendCovers = Object.entries(images)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([path, url]) => ({
        id: path.split('/').pop()!.replace('.avif', ''),
        url
    }));

export const defaultFriendCover = friendCovers[0]!;

const desktopPositions = new Map([
    ['poster-01', 'center 37%'],
    ['poster-11', 'center 25%'],
    ['poster-22', 'center 26%']
]);
const mobilePositions = new Map([
    ['poster-01', '70% center'],
    ['poster-11', '72% center'],
    ['poster-22', '77% center']
]);

export function friendCover(id: unknown) {
    return friendCovers.find(cover => cover.id === id) ?? defaultFriendCover;
}

export function coverStyle(id: unknown) {
    const cover = friendCover(id);
    return {
        '--friend-cover-image': `url("${cover.url}")`,
        '--friend-cover-position': desktopPositions.get(cover.id) ?? 'center',
        '--friend-cover-mobile-position': mobilePositions.get(cover.id) ?? '75% center'
    };
}
