# Opensky Takeover Bridge (`mexxzopensky.json`)

When `aiTakeover` is enabled in `preferences.json`, Opensky starts a localhost-only HTTP bridge bound to `127.0.0.1` with a random port and bearer token.

## Discovery File Locations

- **Windows:** `%APPDATA%\Opensky\mexxzopensky.json`
- **macOS:** `~/Library/Application Support/Opensky/mexxzopensky.json`
- **Linux:** `$XDG_CONFIG_HOME/Opensky/mexxzopensky.json` (defaults to `~/.config/Opensky/mexxzopensky.json`)

Format: `{ "port": 12345, "token": "<hex>", "pid": 1234 }`. The file is removed automatically when takeover is turned off or Opensky exits.

## Endpoints

All requests require `Authorization: Bearer <token>`.

- `GET /status` → `{ "ok": true, "aiTakeover": true, "foreground": { "id": "...", "name": "..." }, "screen": { "x": 0, "y": 0, "width": 1920, "height": 1080 }, "overlayVisible": true, "pointing": false, "logCount": 0, "recording": false, "rateLimit": { "enabled": false, "perMinute": 60 } }`
- `POST /ai-command` → accepts a single JSON command object or an array of command objects, validated and executed sequentially through `runAiCommands()`. Returns `{ "ok": true, "results": [...], "foreground": { "id": "...", "name": "..." } }`.

## Supported Actions

- `click`: `{ "action": "click", "x": 100, "y": 200, "button": "left", "count": 1 }`
- `move`: `{ "action": "move", "x": 100, "y": 200 }`
- `drag`: `{ "action": "drag", "from": { "x": 100, "y": 200 }, "to": { "x": 400, "y": 400 } }`
- `scroll`: `{ "action": "scroll", "dy": -300 }`
- `type`: `{ "action": "type", "text": "hello" }`
- `press` / `hotkey`: `{ "action": "hotkey", "keys": "ctrl+c" }`
- `wait`: `{ "action": "wait", "ms": 250 }` (0–60000)
- `screenshot`: `{ "action": "screenshot" }`
- `find`: `{ "action": "find", "text": "Submit" }`
- `copy`: `{ "action": "copy", "text": "optional" }`
- `paste`: `{ "action": "paste", "text": "optional" }`

## Universal One-Line Agent Prompt

```text
Control this computer through the running Opensky takeover bridge by reading port and token from mexxzopensky.json inside Opensky's userData folder (%APPDATA%\Opensky\mexxzopensky.json on Windows, ~/Library/Application Support/Opensky/mexxzopensky.json on macOS, ~/.config/Opensky/mexxzopensky.json on Linux), then sending Authorization: Bearer <token> to http://127.0.0.1:<port> — GET /status returns foreground app and logCount, and POST /ai-command accepts a JSON command or array of commands using actions click {x,y,button?,count?}, move {x,y}, drag {from:{x,y},to:{x,y}}, scroll {dy}, type {text}, press/hotkey {keys}, wait {ms}, screenshot {}, find {text}, copy {text?}, and paste {text?} (requires aiTakeover: true in preferences.json; launch Opensky with `npm start` in the repo if mexxzopensky.json is missing).
```

## Universal One-Line Node.js Call

```bash
node -e "const fs=require('fs'),os=require('os'),p=require('path'),d=process.platform==='win32'?process.env.APPDATA:process.platform==='darwin'?p.join(os.homedir(),'Library/Application Support'):(process.env.XDG_CONFIG_HOME||p.join(os.homedir(),'.config'));const{port,token}=JSON.parse(fs.readFileSync(p.join(d,'Opensky','mexxzopensky.json'),'utf8'));fetch('http://127.0.0.1:'+port+'/ai-command',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify([{action:'screenshot'}])}).then(r=>r.text()).then(console.log)"
```
