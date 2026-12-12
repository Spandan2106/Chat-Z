# Chat_Z k6 benchmark comparison

## New benchmark status

No new load-test result is recorded yet. The scripts were inspected for execution settings only; they were not run against a live backend. The repository environment had no available Docker Engine or running backend/Redis service. Do not treat script parsing or unit tests as performance measurements.

## Historical files in this checkout

| VUs | Recorded ws_connecting p95 | Recorded socket failures | Socket.IO checks | Interpretation |
|---:|---:|---:|---:|---|
| 10 | 1.071 s | 645,465 | 0 pass; 645,465 fail | HTTP upgrade and namespace success were conflated; custom latency remained zero. |
| 50 | 6.080 s | 508,584 | 0 pass; 508,584 fail | Same invalid raw protocol behavior in the checked-in summary. |
| 100 | 9.532 s | 497,726 | 0 pass; 497,726 fail | Same invalid raw protocol behavior in the checked-in summary. |
| 250 | 25.130 s | 435,105 | 0 pass; 435,105 fail | Same invalid raw protocol behavior in the checked-in summary. |

The JSON summaries report hundreds of thousands of iterations in about 30 seconds, so they do not represent one sustained socket per VU. They show `data_sent` and `data_received` as zero and custom connection time as zero. These values are not valid message-throughput or authenticated Socket.IO results.

The separately reported latest 50-VU figures (50/50 HTTP upgrade checks, 73.7 ms average and 117.46 ms p95 `ws_connecting`, 100 messages sent, 300 received, 50 custom failures, zero custom connection latency, and 50 interrupted iterations) do not match the checked-in `summary-50.json`; preserve them as a separate run record. The failure mechanism is consistent with the old script: it did not send the JWT in the namespace CONNECT packet, did not answer Engine.IO ping packets, and only scheduled its close after namespace acceptance. An HTTP 101 proves only the WebSocket transport upgrade, not successful Socket.IO authentication.

## Comparability

The new scripts separately measure Engine.IO transport, authenticated Socket.IO namespace connection, server setup acknowledgement, authorized room join, typing events, message acknowledgement, and a matching message event. They use one valid test JWT and an authorized test chat. Therefore their authenticated connection latency and message delivery latency are not directly comparable with the old transport-upgrade-only `ws_connecting` values.

The README's historical 500–5,000 VU table has no corresponding raw JSON artifacts in `k6/` in this checkout. No percentage improvement against those values can be calculated. A fair comparison requires running the new scripts on the same host and isolated database, with matching VUs, ramp, stable period, session duration, and k6 version, then saving the generated summary JSON.

## Run instructions (Windows PowerShell 5.1)

First use a backend connected only to the isolated MongoDB database named `chat_z_k6`, with Redis running locally through Compose. Create the ignored local configuration from `test-config.example.json`; set `token` to a JWT for a dedicated test account, or `tokens` to a pool of dedicated account JWTs (selected round-robin by VU), `chatId` to a chat all selected accounts can join, and `baseUrl` to `http://localhost:5001`. Keep `testMode` and `enableMessages` false for smoke. Set both true only for load runs after confirming the backend points at `chat_z_k6`. Test JWTs must not be committed; `k6/test-config.json` is git-ignored.

From the repository root:

```powershell
Set-Location .\k6
Copy-Item .\test-config.example.json .\test-config.json
notepad .\test-config.json
New-Item -ItemType Directory -Force .\results | Out-Null
k6 run --summary-export .\results\smoke.json .\socket-smoke-test.js
```

The load script uses a `ramping-vus` executor and reads `VUS` from `-e`, so each requested value is an actual scenario target. Run these individually after setting `testMode` and `enableMessages` to `true` in the local ignored config:

```powershell
$runId = "socket-50-$(Get-Date -Format yyyyMMdd-HHmmss)"
k6 run -e "VUS=50" -e "K6_RUN_ID=$runId" --summary-export ".\results\$runId.json" .\socket-load-test.js
$runId = "socket-60-$(Get-Date -Format yyyyMMdd-HHmmss)"
k6 run -e "VUS=60" -e "K6_RUN_ID=$runId" --summary-export ".\results\$runId.json" .\socket-load-test.js
$runId = "socket-70-$(Get-Date -Format yyyyMMdd-HHmmss)"
k6 run -e "VUS=70" -e "K6_RUN_ID=$runId" --summary-export ".\results\$runId.json" .\socket-load-test.js
```

Defaults are 15 seconds ramp-up, 45 seconds steady load, 15 seconds ramp-down, and 15-second socket sessions. `-e RAMP_UP=...`, `-e STEADY=...`, and `-e RAMP_DOWN=...` override the schedule. Each iteration deliberately closes its socket; a close before that timer is counted as unexpected. Message content is tagged with `k6:<runId>:` so the cleanup script can remove only messages from that run.

After each load run, from the `k6` directory set the cleanup variables and run the guarded cleanup from `backend`:

```powershell
$env:K6_TEST_MODE = "true"
$env:K6_RUN_ID = $runId
$env:K6_TEST_CHAT_ID = (Get-Content .\test-config.json -Raw | ConvertFrom-Json).chatId
Set-Location ..\backend
node .\scripts\cleanupK6Messages.js
Set-Location ..\k6
```

Cleanup refuses to run unless `MONGO_URI` selects the dedicated `chat_z_k6` database. The k6 script itself refuses non-loopback URLs. Localhost alone does not make a production Atlas database safe; verify the backend's database before enabling message load.
