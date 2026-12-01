export default class Resolver { constructor() { this.fns = {}; } define(n, f) { this.fns[n] = f; } getDefinitions() { const fns = this.fns; return async (name, req) => fns[name](req); } }
