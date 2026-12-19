# Contributing to Peptide Journal

Open an issue before a large change, especially one affecting saved data. For small fixes, branch from `main`, reproduce the problem with a failing test, fix it and open a focused pull request. Contributions are under the [MIT license](LICENSE).

**Use a disposable vault and fictional entries.** Never post patient information, real prescriptions, raw logs or identifiers, including in Git history, CI artifacts and images. See [Security](SECURITY.md) for sensitive reports. Do not provide clinical advice in issues.

## Before opening a pull request

- Follow the [build and test guide](README.md#build-and-test). Build before testing: store and mobile tests exercise the bundled runtime. Keep build products, virtual environments, scratch files and vaults out of Git.
- Preserve the plugin ID, links between records, data format, history and disabled or voided entries. Test an upgrade using the frozen synthetic fixture in `fixtures/`. Do not regenerate it to make a test pass. Use a separate fixture for a new format. Never run tests against a personal vault.
- Changes to storage need an explicit migration proposal, verified backup and restore procedure, user consent and recovery tests. Stop if an old journal cannot be read safely.
- Keep the calculator isolated. No suggested doses, inferred preparation volumes, silent rounding or automatic stock or history changes. Add boundary cases for arithmetic changes.
- Keep runtime code offline and mobile-compatible. Test both themes, short screens, keyboard navigation and touch targets above the mobile dock. Check desktop and mobile in Obsidian when possible; report what was emulated.
- Include reproduction steps, tests and limitations. Use only synthetic screenshots. Follow the [Obsidian developer policies](https://docs.obsidian.md/community-directory/developer-policies).

## Releasing

Maintainers only. The GitHub repository is the public source of truth. Do not push a personal vault or a private working history.

1. Choose a new `x.y.z` version. Update `manifest.json`, append the minimum app version to `versions.json` and write `releases/x.y.z.md`. Note compatibility, limitations and recovery instructions. Keep version bumps near release time: Obsidian reads the default branch manifest.
2. Pass all tests on a clean checkout, verify legacy records in a disposable vault and inspect the proposed public files and metadata. For runtime changes, exercise a real Obsidian install before tagging. Never tag unreviewed changes.
3. Push the release commit to `main`. Verify its exact Actions run succeeded. From the clean, up-to-date `main` checkout:

   ```sh
   version=$(node -p 'require("./manifest.json").version')
   git tag -a "$version" -m "Peptide Journal $version"
   git push origin "refs/tags/$version"
   ```

4. Do not prefix a tag with `v`. Keep `main` at the release commit until the tag workflow finishes. The tag run repeats tests and checks the version and built asset digest before publishing. Inspect that run and the public release; compare the three downloaded files to the tested build. Check the community directory for review feedback.
5. Never move a published tag or change released binaries in place. Fix a bad release with a new patch version. If the same commit hit a transient CI error before publication, check for an existing draft or release first. A plugin rollback is not a data restore.
