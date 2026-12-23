# 项目协作规则

## 自动提交与推送到 GitHub
- 每次修改完项目代码并完成必要验证后，**自动执行** `git add`、`git commit` 与 `git push` 将改动提交并推送到 GitHub（服务器已配置从 GitHub 自动拉取更新）。
- `git add` 时仅暂存本次实际修改的项目文件，**不要**使用 `git add .` 或 `git add -A`，避免将本地未跟踪文件（如包含服务器信息的 `运维.txt`）误提交到仓库。
- 提交说明使用简洁清晰的中文描述本次改动内容。

## 更新日志
- 每次更新任何游戏或网站，都在 `index.html` 的“更新日志”（`#logList`）最上面加一条简洁记录：`<li><time>月-日</time><b class="l游戏">游戏名</b><span>一句话说明</span></li>`（标签 class：lsea 迷茫蓝海 / lmom 大战妈妈 / lcell 细胞实验室 / lsword 造剑 / lweb 网站）。页面会自动按游戏分页，只显示最近两周的记录（每个游戏最多 6 条），不用加 `hidden`。
