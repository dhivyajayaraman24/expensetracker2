module.exports = {
  collectCoverageFrom: ['src/**/*.{js,jsx}'],
  moduleNameMapper: {
    '\\.(css)$': '<rootDir>/test/styleMock.cjs',
  },
  testEnvironment: 'jsdom',
};
