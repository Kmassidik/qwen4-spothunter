# SpotHunter — clean-folder rules

Never commit:
- `node_modules/`
- `dist/`, `.next/`, `build/`
- `*.log`, `.env*`
- Playwright artifacts (`test-results/`, `playwright-report/`)

`git status` must be clean after every commit. If a build artifact shows up,
it belongs in `.gitignore`, not in the repo.