declare module '@tryghost/logging' {
    interface Logger {
        info(msg: string): void;
        warn(msg: string): void;
        error(msg: string): void;
        debug(msg: string): void;
    }
    const logging: Logger;
    export = logging;
}
