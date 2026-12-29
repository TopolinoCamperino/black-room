export class PagedCollection {
    constructor(pageSize = 48) {
        if (!Number.isInteger(pageSize) || pageSize < 1) {
            throw new TypeError('pageSize must be a positive integer');
        }

        this.pageSize = pageSize;
        this.items = [];
        this.page = 1;
    }

    setItems(items, { resetPage = true } = {}) {
        this.items = Array.isArray(items) ? [...items] : [];
        this.page = resetPage ? 1 : this._clampPage(this.page);
        return this.state;
    }

    goTo(page) {
        const requestedPage = Number.isFinite(Number(page)) ? Math.trunc(Number(page)) : 1;
        this.page = this._clampPage(requestedPage);
        return this.state;
    }

    next() {
        return this.goTo(this.page + 1);
    }

    previous() {
        return this.goTo(this.page - 1);
    }

    get pageItems() {
        const start = (this.page - 1) * this.pageSize;
        return this.items.slice(start, start + this.pageSize);
    }

    get totalPages() {
        return Math.max(1, Math.ceil(this.items.length / this.pageSize));
    }

    get state() {
        const start = this.items.length === 0 ? 0 : (this.page - 1) * this.pageSize + 1;
        const end = Math.min(this.page * this.pageSize, this.items.length);

        return {
            page: this.page,
            pageSize: this.pageSize,
            totalPages: this.totalPages,
            totalItems: this.items.length,
            start,
            end,
            hasPrevious: this.page > 1,
            hasNext: this.page < this.totalPages
        };
    }

    _clampPage(page) {
        return Math.min(Math.max(page, 1), this.totalPages);
    }
}
