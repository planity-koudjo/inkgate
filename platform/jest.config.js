/** @type {import('jest').Config} */
module.exports = {
    testEnvironment: 'node',
    transform: {
        '^.+\\.ts$': ['ts-jest', {
            tsconfig: {
                module: 'CommonJS',
                moduleResolution: 'node',
                esModuleInterop: true,
                strict: true,
                target: 'ES2022',
                skipLibCheck: true,
            },
        }],
    },
    testMatch: ['**/__tests__/**/*.test.ts'],
    clearMocks: true,
};
