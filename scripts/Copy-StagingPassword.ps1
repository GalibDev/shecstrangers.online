# Run in Windows PowerShell as the Windows user who provisioned staging.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
$path = Join-Path $PSScriptRoot '..\.wrangler\staging-password.dpapi'
$protected = Get-Content -LiteralPath $path | ConvertTo-SecureString
$password = [System.Net.NetworkCredential]::new('', $protected).Password
$data = New-Object System.Windows.Forms.DataObject
$data.SetText($password)
# Windows clipboard flags exclude this value from history and cloud sync.
foreach ($format in 'CanIncludeInClipboardHistory','CanUploadToCloudClipboard') {
    $data.SetData($format, [IO.MemoryStream]::new([byte[]]@(0,0,0,0)))
}
[Windows.Forms.Clipboard]::SetDataObject($data, $true)
Write-Host 'Paste into the staging sign-in form within 30 seconds.'
try { Start-Sleep -Seconds 30 }
finally {
    if ([Windows.Forms.Clipboard]::GetText() -ceq $password) {
        [Windows.Forms.Clipboard]::Clear()
    }
    Remove-Variable password, protected, data
}
