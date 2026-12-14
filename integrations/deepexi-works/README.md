# DeepexiWorks for Multica 0.15.0

Integration release `deepexi-works-v0.1.0` for macOS. This standalone launcher connects a custom DSH runtime to the TokenHub models configured in 滴普Works. The Multica desktop app, daemon and server remain at v0.15.0.

## Requirements

- Multica CLI 0.15.0 and a local daemon in the intended workspace.
- 滴普Works 2.0.0-beta.9 in /Applications, signed in with access to TokenHub. Wait for models to appear in the desktop app.
- An existing Multica DSH bridge built for DSH 0.2.2-alpha.2 in the application's `dsh/profiles/multica` profile. The bridge and desktop app are not distributed here. For an existing compatible bridge archive, install with the app's `runtime/cli/bin/dsh plugin --profile multica add /absolute/path/to/bridge.tgz`. Check compatibility before upgrading either dependency.

Run these commands from this directory. Keep it in a stable location.

```sh
chmod +x dsh
./dsh --version
./dsh --profile multica --probe
./dsh --profile multica --list-models
multica runtime profile list
```

Expect protocol version 1 and model IDs beginning with `tokenhub/`. These checks do not submit an inference request. If a DSH profile already exists on this machine, reuse its ID. Otherwise create one in the intended workspace with the appropriate workspace permissions.

```sh
multica runtime profile create --display-name '滴普 Works' --runtime-type dsh --command-name dsh
```

Set the local path using the returned ID. Use the same Multica CLI profile for all steps. Record the previous path before changing it.

```sh
multica runtime profile set-path PROFILE_ID --path "$PWD/dsh"
multica daemon status
```

Start a stopped daemon with `multica daemon start`. A running daemon can reload its configuration with `multica daemon restart` once active tasks finish. Check `multica runtime list`, select the new runtime on an agent and choose a full model ID from the list. For rollback, restore the previous path with `set-path` or run `multica runtime profile unset-path PROFILE_ID` if there was no previous override. Restart the daemon when idle.

## Behavior and scope

Each invocation creates a private temporary DSH home and loads the installed bridge there. The launcher selects only the desktop TokenHub provider, the model catalog and the credential reference. DSH resolves the credential from its native store at request time. The launcher does not parse the credential store, export keys or modify the desktop profile. A valid desktop TokenHub default is retained, otherwise the first advertised model is used. Multica supplies its own session root for resumed tasks. Direct invocations without that root are ephemeral.

Use only for trusted tasks and authorized accounts. Like other local agents, tools can run with the current user's permissions. Temporary profiles isolate state and locks, not filesystem access. Model requests consume the account's quota. Refresh sign-in in the desktop app if authorization expires. Unsupported versions, missing settings or inaccessible credentials can prevent startup.

Run offline fixture tests with `node --test launch.test.cjs`. A live task is separate and requires account authorization. This release covers protocol discovery and a single-turn text request. Session resume, concurrent tasks, account switching and tool execution have not been verified end to end.
