# Run in Windows PowerShell as the Windows user who provisioned staging.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
$path = Join-Path $PSScriptRoot '..\.wrangler\owner-totp.dpapi'
$protected = Get-Content -LiteralPath $path | ConvertTo-SecureString
$password = [System.Net.NetworkCredential]::new('', $protected).Password
$bits = ([Convert]::FromBase64String($password) | ForEach-Object {[Convert]::ToString($_,2).PadLeft(8,'0')}) -join ''
if ($bits.Length -ne 160) { throw 'Invalid key length' }
$password = -join $(for ($i=0; $i -lt 160; $i+=5) { 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[[Convert]::ToInt32($bits.Substring($i,5),2)] })
Remove-Variable bits
$data = New-Object System.Windows.Forms.DataObject
$data.SetText($password)
# Windows clipboard flags exclude this value from history and cloud sync.
foreach ($format in 'CanIncludeInClipboardHistory','CanUploadToCloudClipboard') {
    $data.SetData($format, [IO.MemoryStream]::new([byte[]]@(0,0,0,0)))
}
[Windows.Forms.Clipboard]::SetDataObject($data, $true)
Write-Host 'Paste into your authenticator as a time-based setup key within 30 seconds.'
try { Start-Sleep -Seconds 30 }
finally {
    if ([Windows.Forms.Clipboard]::GetText() -ceq $password) {
        [Windows.Forms.Clipboard]::Clear()
    }
    Remove-Variable password, protected, data
}
