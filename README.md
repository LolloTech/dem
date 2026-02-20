# gummy-query-builder

[![Deploy Pipeline (main)](https://github.com/Lollotech/gummy-query-builder/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/Lollotech/gummy-query-builder/actions/workflows/deploy.yml)
[![License](https://img.shields.io/github/license/Lollotech/gummy-query-builder)](./LICENSE)
[![Open Issues](https://img.shields.io/github/issues/Lollotech/gummy-query-builder)](https://github.com/Lollotech/gummy-query-builder/issues)
[![Open PRs](https://img.shields.io/github/issues-pr/Lollotech/gummy-query-builder)](https://github.com/Lollotech/gummy-query-builder/pulls)
[![Last Commit](https://img.shields.io/github/last-commit/Lollotech/gummy-query-builder/main)](https://github.com/Lollotech/gummy-query-builder/commits/main)
[![Top Language](https://img.shields.io/github/languages/top/Lollotech/gummy-query-builder)](https://github.com/Lollotech/gummy-query-builder)

Gummy is a decorator-first data entity manager and query builder with:

- JSON Schema generation from entities
- Repository-style CRUD methods
- PostgreSQL, MSSQL, and SQLite query builders
- Unit tests + Testcontainers integration tests

## CI Pipeline

The `main` branch workflow runs 4 stages in sequence:

1. Unit tests
2. PostgreSQL integration tests
3. MSSQL integration tests
4. SQLite integration tests

Workflow file: `.github/workflows/deploy.yml`

## Quick Start

Install dependencies:

```bash
npm install
```

Run unit tests:

```bash
npm run test:unit
```

Run PostgreSQL integration tests:

```bash
npm run test:integration:pg
```

Run MSSQL integration tests:

```bash
npm run test:integration:mssql
```

Run SQLite integration tests:

```bash
npm run test:integration:sqlite
```

Run all tests:

```bash
npm test
```

Generate schemas:

```bash
npm run generate-schemas
```

## Notes

- PostgreSQL and MSSQL integration tests require Docker runtime.
- SQLite integration tests run in-memory (`:memory:`), no container required.
- If this repo is forked or renamed, update badge URLs from `Lollotech/gummy-query-builder` to your `<owner>/<repo>`.
