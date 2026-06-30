'use strict';

module.exports = {
  testEnvironment: 'node',
  setupFiles: ['<rootDir>/tests/jest.setup.js'],
  testMatch: ['**/tests/**/*.test.js'],
  // Scoped to the pure business logic exercised by the (DB-free) unit suite.
  // The repository/processor/HTTP layers are covered by the DB-backed integration
  // tests (see README → Testing). The 80% target applies to the full suite run
  // against a test database.
  collectCoverageFrom: [
    'src/modules/auth/auth.service.js',
    'src/modules/category/category.service.js',
    'src/modules/product/product.service.js',
    'src/modules/report/report.repository.js',
    'src/utils/pagination.js',
    'src/utils/ApiError.js',
  ],
  clearMocks: true,
};
