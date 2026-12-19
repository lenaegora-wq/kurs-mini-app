Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$path = Join-Path $env:LOCALAPPDATA 'KursTelegramBot.xml'
if (Test-Path -LiteralPath $path) { exit 0 }
$form = New-Object Windows.Forms.Form
$form.Text = 'Telegram | @Change_for_travel_bot'
$form.ClientSize = New-Object Drawing.Size(490,146)
$form.StartPosition = 'CenterScreen'
$form.TopMost = $true
$label = New-Object Windows.Forms.Label
$label.SetBounds(14,12,460,40)
$label.Text = 'Paste the API token from @BotFather for @Change_for_travel_bot. It will be encrypted for this Windows account.'
$inputBox = New-Object Windows.Forms.TextBox
$inputBox.SetBounds(14,54,460,26)
$inputBox.UseSystemPasswordChar = $true
$ok = New-Object Windows.Forms.Button
$ok.Text = 'Connect'
$ok.SetBounds(340,92,134,34)
$ok.Add_Click({
  $value = $inputBox.Text.Trim()
  if ($value -notmatch '^[0-9]+:[a-zA-Z0-9_-]{30,}$') {
    $label.Text = 'Invalid format. Paste just the API token for @Change_for_travel_bot.'
    return
  }
  $secret = ConvertTo-SecureString -String $value -AsPlainText -Force
  $secret | Export-Clixml -LiteralPath $path
  $inputBox.Clear()
  $form.Close()
})
$form.Controls.AddRange(@($label,$inputBox,$ok))
$form.AcceptButton = $ok
[void]$form.ShowDialog()
$form.Dispose()
