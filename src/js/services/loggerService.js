export class LoggerService {
    constructor() {
        this.logLevel = 'info';
    }

    async log(level, message, details = null) {
        this.consoleLog(level, message, details);
    }

    consoleLog(level, message, details) {
        const method = typeof console[level] === 'function' ? console[level] : console.log;
        if (details !== null) method.call(console, `[${level.toUpperCase()}] ${message}`, details);
        else method.call(console, `[${level.toUpperCase()}] ${message}`);
    }

    info(message, details) { return this.log('info', message, details); }
    warn(message, details) { return this.log('warn', message, details); }
    error(message, details) { return this.log('error', message, details); }
    debug(message, details) { return this.log('debug', message, details); }
}

export const logger = new LoggerService();
