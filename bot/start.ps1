$ErrorActionPreference = 'Stop'
$path = Join-Path $env:LOCALAPPDATA 'KursTelegramBot.xml'
if (!(Test-Path -LiteralPath $path)) {
  $secret = Read-Host 'Telegram bot token from @BotFather' -AsSecureString
  $secret | Export-Clixml -LiteralPath $path
}
$secret = Import-Clixml -LiteralPath $path
try {
  $env:TELEGRAM_BOT_TOKEN = [System.Net.NetworkCredential]::new('', $secret).Password
  node (Join-Path $PSScriptRoot 'main.mjs')
} finally {
  Remove-Item Env:TELEGRAM_BOT_TOKEN -ErrorAction SilentlyContinue
}
