# 醫學(五) 互動式題庫（GitHub Pages 版本）

功能
- 隨機抽題（可依「題庫」篩選 113-1 / 113-2 / 114-1 / 114-2）
- 作答後立即判分、可顯示正解
- 錯題池（答錯自動加入，跨次保存於瀏覽器 localStorage）
- 只做錯題模式、錯題清單跳題/移除
- 匯出/匯入錯題池（JSON），方便換裝置

注意
- 某些題目在官方答案中以「#」標示，代表：多選接受 / 特殊給分 / 全給分（依公告備註）。
  本題庫會把這些題的 accepted answer 依「備註」轉成：
  - 全給分：A/B/C/D 都算對
  - 多選接受：例如 C 或 D

## 本機啟動
此版本提供「離線備援」：如果瀏覽器因安全限制無法讀取 `data/questions.json`，會自動改用 `questions.js` 內嵌題庫。

不過若你要在本機開發/改檔，仍建議用簡單的本地伺服器開啟（可避免相對路徑與快取問題）：

### Python
```bash
python -m http.server 8000
```
然後打開 `http://localhost:8000`

### Node
```bash
npx serve
```

## 部署到 GitHub Pages
1. 建立一個 GitHub repo（例如 `med-quiz-bank`）
2. 把本資料夾內容 push 上去
3. GitHub → Settings → Pages → Build and deployment
   - Source: Deploy from a branch
   - Branch: `main` / `/ (root)`
4. 等待 Pages URL 生效即可（通常是 `https://<username>.github.io/<repo>/`）

## 資料
題目與答案放在 `data/questions.json`。

如果你未來新增更多 PDF，可用 `scripts/build_questions.py` 產生新的 JSON（需確保 PDF 有可抽取文字）。

