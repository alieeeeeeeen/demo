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

---

## [ERR-20260816-001] integrated-browser-stale-a11y-reference

**Logged**: 2026-08-16
**Priority**: low
**Status**: resolved
**Area**: tests

### Summary

A browser click used an accessibility reference from a snapshot invalidated by a hot reload.

### Error

`locator.click: Timeout 10000ms exceeded` while waiting for `aria-ref=21_2`.

### Context

The current browser accessibility tree had changed after the application update and no longer contained the focus-backdrop reference.

### Suggested Fix

Take a fresh snapshot immediately before interacting with a hot-reloaded page.

### Metadata

- Reproducible: yes
- Related Files: src/App.jsx

### Resolution

- **Resolved**: 2026-08-16
- **Notes**: Confirmed the latest tree no longer contained the backdrop after dismissal.

---

## [ERR-20260816-002] trace-click-reference-mismatch

**Logged**: 2026-08-16
**Priority**: low
**Status**: resolved
**Area**: tests

### Summary

Performance-trace interaction clicks can time out after the DOM changes despite the click having dispatched.

### Error

`locator.click: Timeout 10000ms exceeded` for a current accessibility snapshot reference.

### Context

The click opened the character overlay, but the automation driver reported a stale reference after the DOM transition.

### Suggested Fix

Use direct DOM event dispatch through page evaluation only when collecting a trace, then validate the resulting application state separately.

### Metadata

- Reproducible: yes
- Related Files: src/App.jsx

### Resolution

- **Resolved**: 2026-08-16
- **Notes**: Verified the overlay reached `is-playing` and mounted all sequence frames.

---

## [ERR-20260816-003] multi-file-patch-style-offset

**Logged**: 2026-08-16
**Priority**: low
**Status**: resolved
**Area**: frontend

### Summary

A combined App and stylesheet patch failed because a stylesheet hunk no longer matched its current location.

### Error

`origIndex 889 > chunk.origIndex 782`

### Context

The CSS file contains later override sections for the same selectors, causing the multi-file patch context to be ambiguous.

### Suggested Fix

Apply App and stylesheet changes in separate, locally anchored patches.

### Metadata

- Reproducible: yes
- Related Files: src/App.jsx, src/styles.css

### Resolution

- **Resolved**: 2026-08-16
- **Notes**: No source changes were applied; continued with a narrower App-only patch.

---

## [ERR-20260816-004] ripgrep-unavailable

**Logged**: 2026-08-16
**Priority**: low
**Status**: resolved
**Area**: tests

### Summary

The workspace shell does not have `rg` installed.

### Error

`zsh: command not found: rg`

### Context

The command was used to inspect emitted Vite asset paths after a successful production build.

### Suggested Fix

Use the workspace text-search tool or a portable shell alternative when validating generated output.

### Metadata

- Reproducible: yes
- Related Files: dist/index.html

### Resolution

- **Resolved**: 2026-08-16
- **Notes**: Switched validation to the workspace search tool.

---

## [ERR-20260816-005] github-push-http-400

**Logged**: 2026-08-16
**Priority**: medium
**Status**: in_progress
**Area**: infra

### Summary

GitHub closed the HTTPS push after receiving the packed objects.

### Error

`RPC failed; HTTP 400 curl 56 The requested URL returned error: 400`

### Context

Pushing `main` to `https://github.com/alieeeeeeeen/demo.git` transferred an 11.55 MiB pack, then the remote hung up.

### Suggested Fix

Verify remote reachability and repository state, inspect packed object sizes, then retry with the smallest viable push.

### Metadata

- Reproducible: unknown
- Related Files: .github/workflows/deploy-pages.yml
