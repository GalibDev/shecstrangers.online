param([switch]$Production,[switch]$SelfTest,[ValidateSet('Owner','Admin1','Admin2')][string]$Account='Owner')
# Run in Windows PowerShell as the Windows user who provisioned the account.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
$label = if($Production){"production-$Account"}else{$Account}
$path = Join-Path $PSScriptRoot "..\.wrangler\$label-totp.dpapi"
$protected = Get-Content -LiteralPath $path | ConvertTo-SecureString
$password = [System.Net.NetworkCredential]::new('', $protected).Password
$bits = ([Convert]::FromBase64String($password) | ForEach-Object {[Convert]::ToString($_,2).PadLeft(8,'0')}) -join ''
if ($bits.Length -ne 160) { throw 'Invalid key length' }
$password = -join $(for ($i=0; $i -lt 160; $i+=5) { 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[[Convert]::ToInt32($bits.Substring($i,5),2)] })
Remove-Variable bits
# Use npm's local QR encoder. No network, files, command-line secrets or clipboard.
$encoder=Join-Path (Split-Path (Get-Command npm.cmd).Source) 'node_modules\npm\node_modules\qrcode-terminal\vendor\QRCode'
$js=@"
const QR = require(process.argv[1])
const q = new QR(-1,1)
const secret = require('fs').readFileSync(0,'utf8').trim()
if(!/^[A-Z2-7]{32}$/.test(secret))process.exit(1)
q.addData('otpauth://totp/SHEC%20Strangers:${label}?secret='+secret+'&issuer=SHEC%20Strangers&algorithm=SHA1&digits=6&period=30')
q.make()
process.stdout.write(JSON.stringify(q.modules))
"@
$rows=($password | node -e $js $encoder) | ConvertFrom-Json
if($LASTEXITCODE -or $rows.Count -lt 21){throw 'QR generation failed'}
Add-Type -AssemblyName System.Drawing
$size=($rows.Count+8)*8
$pic=[Drawing.Bitmap]::new($size,$size)
$g=[Drawing.Graphics]::FromImage($pic)
$g.Clear([Drawing.Color]::White)
for($y=0;$y -lt $rows.Count;$y++){
    for($x=0;$x -lt $rows.Count;$x++){
        if($rows[$y][$x]){$g.FillRectangle([Drawing.Brushes]::Black,($x+4)*8,($y+4)*8,8,8)}
    }
}
$g.Dispose()
if(!$SelfTest){
    $f=[Windows.Forms.Form]::new()
    $f.Text='SHEC Strangers - Google Authenticator - Scan privately'
    $f.ClientSize=$pic.Size
    $f.BackgroundImage=$pic
    $f.StartPosition='CenterScreen'
    $timer=[Windows.Forms.Timer]::new()
    $timer.Interval=60000
    $timer.Add_Tick({$f.Close()})
    $timer.Start()
    [void]$f.ShowDialog()
    $timer.Dispose()
    $f.Dispose()
}
$pic.Dispose()
Remove-Variable password,protected,rows
