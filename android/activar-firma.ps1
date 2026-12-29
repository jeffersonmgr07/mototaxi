# Ejecutar una vez en un equipo de confianza con JDK 17 y GitHub CLI.
$ErrorActionPreference = "Stop"
$repo = "jeffersonmgr07/mototaxi"
$store = Join-Path $HOME "MotoDriver-firma.p12"
gh auth status
if ($LASTEXITCODE) { throw "Inicia sesión con gh auth login" }
$existing = gh secret list --repo $repo
if ($LASTEXITCODE -or ($existing -match "ANDROID_KEYSTORE_BASE64|ANDROID_STORE_PASSWORD")) { throw "Revisa los secretos existentes antes de cambiar la firma." }
if (!(Test-Path $store)) {
 keytool -genkeypair -storetype PKCS12 -keystore $store -keyalg RSA -keysize 3072 -validity 12000 -alias pilot -dname "CN=MotoDriver Android"
 if ($LASTEXITCODE) { throw "No se creó la clave" }
}
$secure = Read-Host "Repite la contraseña de la clave para configurar GitHub" -AsSecureString
try {
 $env:MD_TEMP = [System.Net.NetworkCredential]::new("",$secure).Password
 keytool -list -keystore $store -alias pilot -storepass:env MD_TEMP
 if ($LASTEXITCODE) { throw "Clave incorrecta" }
 [Convert]::ToBase64String([IO.File]::ReadAllBytes($store)) | gh secret set ANDROID_KEYSTORE_BASE64 --repo $repo
 if ($LASTEXITCODE) { throw "No se guardó el archivo cifrado" }
 $env:MD_TEMP | gh secret set ANDROID_STORE_PASSWORD --repo $repo
 if ($LASTEXITCODE) { throw "Configura ANDROID_STORE_PASSWORD en GitHub con la misma contraseña" }
} finally { Remove-Item Env:MD_TEMP -ErrorAction SilentlyContinue }
Write-Host "Conserva una copia segura de $store y su contraseña por separado."
gh workflow run android.yml --ref main --repo $repo
if ($LASTEXITCODE) { throw "Ejecuta Android pilot manualmente desde Actions en main" }
