@echo off
chcp 65001 >nul
cd /d C:\code\game
echo === %date% %time% === > .git\push_log.txt
git add -A >> .git\push_log.txt 2>&1
git status --short >> .git\push_log.txt 2>&1
git commit -m "Add Cell Lab (3D cell tutorial) and link it on the index page" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -m "Claude-Session: https://claude.ai/code/session_01Mp8ECVk9QNJqv8BnfLc9xt" >> .git\push_log.txt 2>&1
git push origin main >> .git\push_log.txt 2>&1
git log --oneline -3 >> .git\push_log.txt 2>&1
echo DONE >> .git\push_log.txt
