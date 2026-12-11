# 本命誌 BENMING

紫微斗數白話解析站。純靜態網站，沒有後端：排盤與解讀都在訪客的瀏覽器完成。

## 檔案

| 檔案 | 用途 |
|---|---|
| `index.html` / `app.js` / `style.css` | 解析站本體 |
| `content.js` | 所有解讀文字（十四主星原型、十二宮、四化、AI 問題包、FAQ） |
| `partner.html` / `partner.js` | 老師合作頁與品牌預覽產生器 |
| `partners.json` | 已開通的老師名單 |
| `vendor/iztro.min.js` | 排盤引擎 iztro v2.6.5（MIT License，授權見 `vendor/iztro-LICENSE.txt`） |

## 開通一位老師

在 `partners.json` 加一筆，鍵名就是網址代號（小寫英數與連字號）：

```json
"qinghe": {
  "name": "青禾命理",
  "title": "紫微斗數諮詢師",
  "tagline": "先看懂自己，再決定下一步。",
  "accent": "#2f6f6a",
  "label": "預約一對一解讀",
  "url": "https://lin.ee/xxxx",
  "unlockHash": "（選填）通行碼的 SHA-256"
}
```

老師的網址就是 `index.html?t=qinghe`。

`unlockHash` 有填時，十年節奏、流年、AI 提問包與專業盤面需要通行碼才看得到。產生方式：

```
printf '%s' '你的通行碼' | sha256sum
```

通行碼只是管理用的門檻，不是防破解的加密。

## 上線前要填的

- `partner.js` 最上方的 `OWNER_CONTACT`：老師申請開通時要把資料傳到哪裡。
- `partners.json` 裡的 `demo`、`demo-lock` 是示範，可保留或刪除。

## 本機預覽

```
cd benming && python3 -m http.server 8000
```
