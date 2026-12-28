# Publish the Wiki from a CI

[Français](README.md)

The Wiki is useful only if it is up to date. A CI job can publish it again at each merge on the main branch: it runs the project's exporter, then sends `data.json`.

## 1. A “publisher” token

In the web interface: project → **Members** → **Agent tokens** → role **Publisher (CI: publish the Wiki, nothing else)**. The token is shown once.

This token can do only two things:

- `POST /api/p/<project>/builds`, to publish;
- `GET /api/p/<project>/builds`, to read the state of the last build.

Everything else is refused (403): it cannot read or answer feedback, write notes or open the live stream. If it leaks, the worst case is a Wiki published with wrong data, which the next build corrects.

Put the token in the **secrets** of the CI, under the name `VAEVIA_TOKEN`. Never put it in the repository: `vaevia` refuses a token found in `.outil.json`.

## 2. The command

```sh
vaevia publish --if-changed --no-notes --json
```

- `--no-notes`: a publisher does not write notes. Dated notes remain the work of the agent or of a person.
- `--if-changed`: nothing is sent if the data is identical to the last build. The export date (`generated`) is not compared. The exit code is then 0, and no build is created.
- The repository must contain `.outil.json` (server, project, `publier.exporteur`), as on a developer's machine.

The runner needs Node 24 or later, the `vaevia` CLI (a clone of this repository) and whatever the exporter needs. For Godot, that means a headless Godot on the runner.

## 3. Examples

Replace `<commit>` with the version of Vaevia you have chosen, and keep it.

### GitHub Actions (`.github/workflows/wiki.yml`)

```yaml
name: Wiki
on:
  push:
    branches: [main]
jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
      - name: Vaevia (pinned version)
        run: |
          git clone https://github.com/SummoningSystems/Vaevia.git "$RUNNER_TEMP/vaevia"
          git -C "$RUNNER_TEMP/vaevia" checkout <commit>
      - name: Publish the Wiki
        env:
          VAEVIA_TOKEN: ${{ secrets.VAEVIA_TOKEN }}
        run: node "$RUNNER_TEMP/vaevia/cli/outil.ts" publish --if-changed --no-notes --json
```

### GitLab CI (`.gitlab-ci.yml`)

```yaml
wiki:
  image: node:24
  rules:
    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH
  script:
    - git clone https://github.com/SummoningSystems/Vaevia.git /tmp/vaevia
    - git -C /tmp/vaevia checkout <commit>
    - node /tmp/vaevia/cli/outil.ts publish --if-changed --no-notes --json
  # VAEVIA_TOKEN: masked and protected variable (Settings → CI/CD → Variables).
```

### Gitea / Forgejo Actions (`.gitea/workflows/wiki.yml`)

Same form as GitHub Actions. Declare the secret in the repository settings, under Actions → Secrets.

## 4. What has not been checked

- These files have not run on a real forge. The command itself is covered by the tests.
- Engine exporters (Godot, Unity) have not been tried headless on a runner.
