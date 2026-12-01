# GitHub Actions rules

Conventions for `.github/workflows/` and `.github/actions/`.

## Runner size and the vp task cache

- **`knip` runs on `ubuntu-latest`, not `ubuntu-slim`.** knip parses with `oxc-parser`,
  which pre-allocates a multi-GB `ArrayBuffer` that fails on `ubuntu-slim`'s ~4.9 GB with
  `RangeError: Array buffer allocation failed`. `oxlint` and `oxfmt` are native binaries and
  do not hit this, so only knip needs the larger runner.
- **`cache-vp-tasks` goes only on jobs that call `vp run`** — today only `lint`. Not on
  `knip`, which doesn't run through vp at all, and not on `test`, whose every step is a
  `bun run --cwd <path> <script>` call.
- The cache action's key must **not** include source or lockfile hashes:

  ```yaml
  path: node_modules/.vite/task-cache
  key: vite-task-${{ runner.os }}-${{ runner.arch }}-${{ github.run_id }}-${{ github.run_attempt }}
  restore-keys: vite-task-${{ runner.os }}-${{ runner.arch }}-
  ```

  vp fingerprints task inputs itself. Hashing sources into the Actions key makes GitHub
  skip restores that would have hit. A per-run primary key means `actions/cache` always
  saves in its post step and `restore-keys` picks the newest compatible entry.
  Restore the cache **after** installing dependencies, before the first `vp run`.
