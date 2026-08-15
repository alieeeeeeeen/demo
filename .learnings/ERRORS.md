# Errors

## [ERR-20260815-001] npm-audit-npmmirror

**Logged**: 2026-08-15
**Priority**: low
**Status**: resolved
**Area**: config

### Summary

The configured npm mirror does not implement the npm audit API.

### Error

`[NOT_IMPLEMENTED] /-/npm/v1/security/* not implemented yet`

### Context

`npm audit --omit=dev` used `https://registry.npmmirror.com`.

### Suggested Fix

Run audits with `--registry=https://registry.npmjs.org`.

### Metadata

- Reproducible: yes
- Related Files: package-lock.json

### Resolution

- **Resolved**: 2026-08-15
- **Notes**: Validation rerun against the official npm registry.

---

## [ERR-20260815-002] integrated-browser-click-timeout

**Logged**: 2026-08-15
**Priority**: low
**Status**: resolved
**Area**: tests

### Summary

Playwright waited for a character element to become visible on a shared browser page whose panel was not visible.

### Error

`locator.click: Timeout 10000ms exceeded`

### Context

The locator resolved correctly, but actionability checks did not complete.

### Suggested Fix

Use a forced click only for visual-state reproduction after confirming the locator is correct.

### Metadata

- Reproducible: unknown
- Related Files: src/App.jsx

### Resolution

- **Resolved**: 2026-08-15
- **Notes**: Continued with the same resolved locator using a forced click.

---

## [ERR-20260815-003] hidden-tab-frame-preload

**Logged**: 2026-08-15
**Priority**: medium
**Status**: resolved
**Area**: frontend

### Summary

Frame preparation gated by `requestIdleCallback` or `requestAnimationFrame` did not start reliably in a hidden tab.

### Error

The first click remained in `正在载入剑式`, and the expected sequence images were not mounted before the test timeout.

### Context

Browsers throttle idle callbacks and animation frames for background pages.

### Suggested Fix

Start sequential preparation from a zero-delay timer inside `useEffect`.

### Metadata

- Reproducible: yes
- Related Files: src/App.jsx

### Resolution

- **Resolved**: 2026-08-15
- **Notes**: Removed hidden-tab-sensitive scheduling gates.
