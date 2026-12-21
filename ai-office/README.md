# AI 辦公室

把你電腦上正在工作的 Claude Code 畫成像素辦公室裡的員工：
在改檔案的會坐著打字，在讀檔或搜尋的會看螢幕，要你回覆的會站起來舉黃牌，做完的會去倒咖啡、坐沙發。

**完全免費**：hook 只是在你電腦上寫一個小檔案，不會多呼叫 AI、不會多花 token。

## 檔案

| 檔案 | 用途 |
|---|---|
| `index.html` | 辦公室畫面。單獨打開（雙擊）就是示範模式，用假資料跑 |
| `hook.js` | 給 Claude Code 呼叫的 hook，把每個工作階段的狀態寫到 `~/.ai-office/sessions/` |
| `server.js` | 本機小伺服器，提供畫面和 `/status`，只開在 127.0.0.1 |

只需要 Node.js（Claude Code 本來就需要它），不用 `npm install`。

## 接上真的 Claude Code（3 步）

### 1. 把這個資料夾放到你電腦上

記下 `hook.js` 的完整路徑，例如 `/Users/你/Chen047/ai-office/hook.js`。
（Windows 寫成 `C:/Users/你/Chen047/ai-office/hook.js`，用正斜線。）

### 2. 在 `~/.claude/settings.json` 加上 hooks

把下面的 `/完整路徑/ai-office/hook.js` 換成你的路徑。如果檔案裡已經有 `"hooks"`，就把裡面的項目合併進去。

```json
{
  "hooks": {
    "SessionStart":     [{ "hooks": [{ "type": "command", "command": "node /完整路徑/ai-office/hook.js" }] }],
    "UserPromptSubmit": [{ "hooks": [{ "type": "command", "command": "node /完整路徑/ai-office/hook.js" }] }],
    "PreToolUse":       [{ "matcher": "*", "hooks": [{ "type": "command", "command": "node /完整路徑/ai-office/hook.js" }] }],
    "PostToolUse":      [{ "matcher": "*", "hooks": [{ "type": "command", "command": "node /完整路徑/ai-office/hook.js" }] }],
    "Notification":     [{ "hooks": [{ "type": "command", "command": "node /完整路徑/ai-office/hook.js" }] }],
    "Stop":             [{ "hooks": [{ "type": "command", "command": "node /完整路徑/ai-office/hook.js" }] }],
    "SessionEnd":       [{ "hooks": [{ "type": "command", "command": "node /完整路徑/ai-office/hook.js" }] }]
  }
}
```

### 3. 開辦公室

```bash
node server.js
```

打開 <http://localhost:4545>，畫面會自動切到「即時」。再開一個終端機執行 `claude`，就會看到一個新員工走進來。

開幾個 `claude` 就有幾個員工，最多 6 個座位，名牌是專案資料夾的名稱。

## 狀態怎麼對應

| Claude Code 在做 | 畫面上 |
|---|---|
| Edit / Write / Bash | 坐著打字，螢幕跑程式碼 |
| Read / Grep / Glob / 上網 | 坐著看螢幕，螢幕是文件 |
| 剛收到你的訊息、用完一個工具 | 思考中… |
| 要你允許或回覆（Notification） | 站起來，螢幕閃黃色，頭上「等你回覆！」 |
| 做完一輪（Stop） | 去倒咖啡、喝水或坐沙發 |
| 關掉（SessionEnd） | 走出門下班 |

## 其他

- 想關掉：把 settings.json 裡這些 hooks 刪掉就好。狀態檔在 `~/.ai-office/`，可以整個刪除。
- 換連接埠：`PORT=5000 node server.js`。
- 狀態檔超過 30 分鐘沒更新會顯示成休息，超過 6 小時就當作下班。
