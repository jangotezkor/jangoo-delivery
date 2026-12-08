# Interactive helper: stores the Worker secrets in Cloudflare.
# You type each value yourself; nothing is written to the repository.
#   powershell -ExecutionPolicy Bypass -File scripts\set_secrets.ps1

$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

Write-Host "`n=== Jangoo: Cloudflare secretlarini kiritish ===`n" -ForegroundColor Cyan

# Bot tokens: pass -WithBotTokens to (re)enter them as well
$names = @('ADMIN_LOGIN', 'ADMIN_PASSWORD')
if ($args -contains '-WithBotTokens') { $names = @('BOT_TOKEN', 'STAFF_BOT_TOKEN') + $names }

foreach ($name in $names) {
  $hint = switch ($name) {
    'BOT_TOKEN'       { 'Mijoz botining tokeni (BotFather)' }
    'STAFF_BOT_TOKEN' { 'Xodimlar botining tokeni (BotFather)' }
    'ADMIN_LOGIN'     { 'Admin login, masalan: Jangoenter' }
    'ADMIN_PASSWORD'  { "Yangi admin parol: kamida 10 belgi, harf va raqam (eski Jangojony03 ishlamaydi)" }
  }
  Write-Host "$name - $hint" -ForegroundColor Yellow
  npx wrangler secret put $name
  if ($LASTEXITCODE -ne 0) { throw "$name saqlanmadi" }
}

# Random webhook secret (also needed by bot/configure_bot.js)
$chars = [char[]](48..57 + 65..90 + 97..122)
$bytes = New-Object byte[] 48
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$secret = -join ($bytes | ForEach-Object { $chars[$_ % $chars.Length] })
Set-Content -Path .webhook_secret.txt -Value $secret -NoNewline
$secret | npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
if ($LASTEXITCODE -ne 0) { throw 'TELEGRAM_WEBHOOK_SECRET saqlanmadi' }

Write-Host "`n✅ Barcha secretlar saqlandi. Claude'ga 'tayyor' deb yozing." -ForegroundColor Green
