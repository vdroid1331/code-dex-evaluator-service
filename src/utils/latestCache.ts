/** Keeps the latest version of the values that were used last, up to `size` of them. */
export default class LatestCache<T extends { version: string }> {
    private readonly values = new Map<string, T>(); // the first one is the least recently used

    constructor(private readonly size: number) {}

    get(key: string, version?: string) : T | undefined {
        const value = this.values.get(key);
        if(!value || value.version !== version) return undefined;
        this.set(key, value);
        return value;
    }

    set(key: string, value: T) : void {
        this.values.delete(key);
        this.values.set(key, value);
        if(this.values.size > this.size) {
            this.values.delete(this.values.keys().next().value!);
        }
    }
}
