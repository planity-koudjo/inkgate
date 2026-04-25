const { register } = require('tsx/cjs/api');
register();
const mod = require('./src/index.ts');
module.exports = mod.default ?? mod;
