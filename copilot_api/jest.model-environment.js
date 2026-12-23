// Jest runs tests in a separate context, with its own typed arrays. The native model runtime
// only accepts the ones of the main context, so this environment shares them.
const { TestEnvironment } = require('jest-environment-node');

module.exports = class ModelEnvironment extends TestEnvironment {
    async setup() {
        await super.setup();
        Object.assign(this.global, { Float32Array, Int32Array, BigInt64Array, Uint8Array, ArrayBuffer });
    }
};
