<#
.SYNOPSIS
  Run the MarocCraft Vision API on this laptop (Docker Desktop) and publish it on the internet
  through a Cloudflare Tunnel.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File deploy\laptop\start.ps1 -Demo -Email vous@exemple.ma
  # first start: generates .env.prod, builds, loads the demo catalog

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File deploy\laptop\start.ps1 -Quick
  # temporary https://xxxx.trycloudflare.com address (no Cloudflare account / DNS needed)

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File deploy\laptop\start.ps1 -Stop
#>
param(
  [string]$Domain = "maroccraft.fikrielfakir.dev",
  [string]$Email = "",
  [switch]$Demo,
  [switch]$Quick,
  [switch]$Stop
)

$Root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
Set-Location $Root
$EnvFile = Join-Path $Root ".env.prod"
$Utf8 = New-Object System.Text.UTF8Encoding($false)

function Say($msg) { Write-Host "`n==> $msg" -ForegroundColor Green }
function Warn($msg) { Write-Host "[!] $msg" -ForegroundColor Yellow }
function Fail($msg) { Write-Host "[x] $msg" -ForegroundColor Red; exit 1 }
function New-Secret([int]$bytes) {
  $b = New-Object byte[] $bytes
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
  ($b | ForEach-Object { $_.ToString("x2") }) -join ""
}
function Get-EnvValue($name) {
  if (-not (Test-Path $EnvFile)) { return "" }
  $line = Get-Content $EnvFile | Where-Object { $_ -match "^$name=" } | Select-Object -First 1
  if ($line) { return ($line -split "=", 2)[1].Trim() } else { return "" }
}
function Invoke-Compose {
  param([string[]]$Profiles, [string[]]$Rest)
  $cmd = @("compose", "-f", "docker-compose.prod.yml", "-f", "deploy/laptop/docker-compose.laptop.yml", "--env-file", ".env.prod")
  foreach ($p in $Profiles) { $cmd += @("--profile", $p) }
  & docker @($cmd + $Rest)
}
function Get-LanIp {
  # IPv4 of the adapter that has the default gateway (Wi-Fi / Ethernet), not VMware/WSL/VirtualBox adapters
  Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq "Up" } |
    ForEach-Object { $_.IPv4Address.IPAddress } | Select-Object -First 1
}
function Wait-Health([int]$minutes) {
  $deadline = (Get-Date).AddMinutes($minutes)
  while ((Get-Date) -lt $deadline) {
    try {
      $h = Invoke-RestMethod -Uri "http://localhost:8080/api/v1/health/" -TimeoutSec 5
      if ($h.status -eq "ok") { return $h }
    } catch { }
    Start-Sleep -Seconds 10
  }
  return $null
}

# --- Docker Desktop -----------------------------------------------------------------------------
docker info *> $null
if ($LASTEXITCODE -ne 0) {
  Say "Démarrage de Docker Desktop"
  $exe = @("$env:ProgramFiles\Docker\Docker\Docker Desktop.exe", "$env:LOCALAPPDATA\Programs\DockerDesktop\Docker Desktop.exe") |
    Where-Object { Test-Path $_ } | Select-Object -First 1
  if (-not $exe) { Fail "Docker Desktop introuvable : installez-le (https://www.docker.com/products/docker-desktop/)." }
  Start-Process $exe
  for ($i = 0; $i -lt 36; $i++) { Start-Sleep 5; docker info *> $null; if ($LASTEXITCODE -eq 0) { break } }
  if ($LASTEXITCODE -ne 0) { Fail "Docker ne répond pas après 3 min." }
}

if ($Stop) {
  Say "Arrêt de la pile"
  Invoke-Compose -Profiles @("tunnel", "quick", "worker") -Rest @("down")
  exit 0
}

# --- .env.prod ----------------------------------------------------------------------------------
$AdminPassword = ""
if (-not (Test-Path $EnvFile)) {
  Say "Création de .env.prod (secrets générés)"
  $lan = @(Get-LanIp)
  $hosts = (@($Domain, "localhost", "127.0.0.1", ".trycloudflare.com") + $lan) -join ","
  $values = [ordered]@{
    API_DOMAIN = $Domain
    DJANGO_SECRET_KEY = (New-Secret 40)
    DJANGO_ALLOWED_HOSTS = $hosts
    DJANGO_CSRF_TRUSTED_ORIGINS = "https://$Domain"
    POSTGRES_PASSWORD = (New-Secret 24)
    SECURE_SSL_REDIRECT = "false"   # HTTPS is enforced by Cloudflare; LAN access stays on http://IP:8080
  }
  if ($Email) {
    $AdminPassword = (New-Secret 12)
    $values["SEED_ADMIN_EMAIL"] = $Email
    $values["SEED_ADMIN_PASSWORD"] = $AdminPassword
  }
  $lines = Get-Content (Join-Path $Root ".env.prod.example") | ForEach-Object {
    $line = $_
    foreach ($k in $values.Keys) { if ($line -match "^$k=") { $line = "$k=$($values[$k])" } }
    $line
  }
  $lines += @("", "# Cloudflare Tunnel token (Zero Trust > Networks > Tunnels). Empty = temporary trycloudflare.com address.",
    "CLOUDFLARE_TUNNEL_TOKEN=")
  [IO.File]::WriteAllText($EnvFile, (($lines -join "`n") + "`n"), $Utf8)
} else {
  Warn ".env.prod existe déjà : conservé."
}

$Token = Get-EnvValue "CLOUDFLARE_TUNNEL_TOKEN"
$Mode = if ($Token -and -not $Quick) { "tunnel" } else { "quick" }
if ($Mode -eq "quick") { Warn "Pas de CLOUDFLARE_TUNNEL_TOKEN : adresse temporaire trycloudflare.com (change à chaque démarrage)." }

# --- Build + start ------------------------------------------------------------------------------
Say "Construction et démarrage (premier build : 5 à 15 min)"
$other = if ($Mode -eq "tunnel") { "quicktunnel" } else { "tunnel" }
Invoke-Compose -Profiles @("tunnel", "quick") -Rest @("rm", "-sf", $other) *> $null
Invoke-Compose -Profiles @($Mode) -Rest @("up", "-d", "--build", "--remove-orphans")
if ($LASTEXITCODE -ne 0) { Fail "docker compose up a échoué." }

# A cloudflared container started by hand from the Cloudflare dashboard ("docker run ... --token") is
# kept and attached to the app network so its route "http://caddy:80" works.
$manual = docker ps --filter "ancestor=cloudflare/cloudflared:latest" --format '{{.Names}} {{.Label "com.docker.compose.project"}}' |
  Where-Object { ($_ -split " ").Count -eq 1 -or -not ($_ -split " ")[1] } | ForEach-Object { ($_ -split " ")[0] }
foreach ($name in $manual) {
  docker network connect maroccraftvision_default $name 2>$null
  docker update --restart unless-stopped $name *> $null
  Say "Tunnel Cloudflare existant ($name) relié au réseau de l'application"
  if ($Mode -eq "quick") { Invoke-Compose -Profiles @("quick") -Rest @("stop", "quicktunnel") *> $null; $Mode = "manual" }
}

Say "Attente de l'API (chargement des modèles)"
$health = Wait-Health 10
if (-not $health) { Invoke-Compose -Profiles @($Mode) -Rest @("logs", "--tail", "80", "api"); Fail "L'API ne répond pas." }

if ($Demo) {
  Say "Chargement du catalogue de démonstration + vecteurs (quelques minutes)"
  Invoke-Compose -Profiles @($Mode) -Rest @("exec", "-T", "api", "python", "manage.py", "seed_demo")
  Invoke-Compose -Profiles @($Mode) -Rest @("exec", "-T", "api", "python", "manage.py", "generate_thumbnails")
  Invoke-Compose -Profiles @($Mode) -Rest @("restart", "api")
  $health = Wait-Health 5
}

# --- Public address -----------------------------------------------------------------------------
$Public = "https://$Domain"
if ($Mode -eq "quick") {
  $Public = ""
  for ($i = 0; $i -lt 12 -and -not $Public; $i++) {
    $log = (Invoke-Compose -Profiles @("quick") -Rest @("logs", "quicktunnel") 2>&1) -join "`n"
    $m = [regex]::Match($log, "https://[a-z0-9-]+\.trycloudflare\.com")
    if ($m.Success) { $Public = $m.Value } else { Start-Sleep 5 }
  }
}
$ok = $false
if ($Public) {
  for ($i = 0; $i -lt 12 -and -not $ok; $i++) {
    try { $ok = ((Invoke-RestMethod -Uri "$Public/api/v1/health/" -TimeoutSec 10).status -eq "ok") } catch { Start-Sleep 5 }
  }
}

$lanIp = Get-LanIp
Write-Host ""
Write-Host "Terminé. Produits indexés : $($health.cbir.indexed_products)" -ForegroundColor Green
Write-Host "  Local          : http://localhost:8080/api/v1/health/"
if ($lanIp) { Write-Host "  Wi-Fi (LAN)    : http://${lanIp}:8080   (Profil > Serveur dans l'app)" }
if ($Public) {
  $state = if ($ok) { "OK" } else { "pas encore joignable - voir docs/DEPLOY_LAPTOP.md" }
  Write-Host "  Internet       : $Public/api/v1/   [$state]"
  Write-Host "  Administration : $Public/django-admin/"
}
if ($AdminPassword) { Write-Host "  Admin          : $Email / $AdminPassword  (affiché une seule fois ; aussi dans .env.prod)" }
Write-Host "  Arrêter        : powershell -ExecutionPolicy Bypass -File deploy\laptop\start.ps1 -Stop"
