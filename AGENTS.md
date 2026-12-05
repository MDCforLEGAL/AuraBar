# AuraBar — agent notes

## Project

- C# / .NET 8 WPF host (`AuraBar.csproj`, `net8.0-windows10.0.19041.0`) plus a transparent WebView2
  frontend in `wwwroot/` (SDF glass engine, mascot, panes).
- Build: `dotnet build AuraBar.csproj -c Release` (needs `EnableWindowsTargeting` on non-Windows).
- The WPF/WebView2 UI cannot run on Linux; desktop transparency and drag-and-drop stay unverified
  there, so say so instead of claiming a visual check.

## Release policy (standing instruction)

Release every completed change without waiting to be asked. After the change builds and is verified:

1. Bump `<Version>` in `AuraBar.csproj` following the rule below.
2. Add a matching `## [x.y.z] - YYYY-MM-DD` section to `CHANGELOG.md` describing what shipped.
3. Commit, then create the tag `vx.y.z` — the tag push is what runs
   `.github/workflows/release.yml`, which builds `AuraBar-win-x64.exe` and publishes the GitHub
   Release with the changelog section as its notes.

Tooling notes for this environment: `cloud_git push` only pushes the branch, and the shell has no
GitHub credentials, so `git push origin vx.y.z` fails. Create the tag through the GitHub
integration instead (`GITHUB_CREATE_A_REFERENCE`, ref `refs/tags/vx.y.z`, sha = the commit now on
`main`); that tag push starts the release workflow. Wait for the run to finish and confirm the
release with `GITHUB_GET_A_RELEASE_BY_TAG_NAME`.

## Versioning

- **Patch release** (`x.y.z`, `z > 0`): fixes only. The changelog section lists `### Fixed` and must
  not contain `### Added`; the workflow rejects a patch tag that documents new features.
- **Feature release** (`x.y.0` or `x.0.0`): anything new or behaviour-changing — new features,
  refactors users can notice, UI redesigns, dependency or platform changes. Use `### Added`,
  `### Changed`, `### Fixed` as needed.

Release titles are generated as `AuraBar vx.y.z — Feature release` or
`AuraBar vx.y.z — Patch release`, and the notes always end with a compare link to the previous tag.
