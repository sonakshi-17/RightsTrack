module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  coverageReporters: ['text', 'lcov'],
  collectCoverageFrom: [
    'src/**/*-service.ts',
    'src/rights/overlap.ts',
    'src/royalties/allocation.ts',
  ],
  coverageThreshold: {
    global: { branches: 80, functions: 80, lines: 80, statements: 80 },
  },
};
