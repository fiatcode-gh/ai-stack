# Curl fallback — API-only ops `tea` doesn't expose

Use only when `tea` has no command for what you need. The ops below are all
**repository-scoped**, which the stored libsecret push credential covers — so
they reuse it via `git credential fill`, no separate token. (If a call ever
403s on scope, use the dedicated `tea` token instead — see SKILL.md Setup.)

```bash
# Pull the PAT once into the shell
PAT=$(printf 'protocol=https\nhost=git.fiatcode.dev\n\n' \
  | git credential fill | sed -n 's/^password=//p')
API=https://git.fiatcode.dev/api/v1
```

## Toggle the Actions unit (migration one-off)

Migrated repos default with Actions off. Enable before CI will dispatch:

```bash
curl -fsS -X PATCH "$API/repos/<owner>/<repo>" \
  -H "Authorization: token $PAT" \
  -H "Content-Type: application/json" \
  -d '{"has_actions": true}'
```

## Watch a run to completion (`gh run watch` equivalent)

`tea` has no live run-watch. Poll the tasks endpoint until terminal:

```bash
# Latest task status for the repo (status: success | failure | running | ...)
curl -fsS "$API/repos/<owner>/<repo>/actions/tasks" \
  -H "Authorization: token $PAT" | jq '.workflow_runs[0] // .tasks[0]'
```

Loop: re-poll every ~10s until status is no longer `running`/`waiting`, then
report success/failure. On failure, fetch the run's logs from the web UI run
page (linked in the task payload) — endpoint shape varies by Forgejo version,
so confirm against the live API if scripting it.

## Secrets (names are readable; values are write-only)

```bash
# List secret NAMES (values never returned)
curl -fsS "$API/repos/<owner>/<repo>/actions/secrets" \
  -H "Authorization: token $PAT" | jq '.[].name'
```
