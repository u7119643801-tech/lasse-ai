# Windows-Starter für LASSE KI STUDIOS
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
function Need($name, $url) {
  if (-not (Get-Command $name -ErrorAction SilentlyContinue)) {
    throw "$name fehlt. Bitte installieren: $url`nDanach dieses Skript erneut starten."
  }
}
Need 'node' 'https://nodejs.org'
Need 'npm' 'https://nodejs.org'
Need 'python' 'https://www.python.org/downloads/windows/'
Need 'git' 'https://git-scm.com/download/win'
Need 'llama-server' 'https://github.com/ggml-org/llama.cpp/releases'
$major = [int]((node -p "process.versions.node.split('.')[0]").Trim())
if ($major -lt 20) { throw 'Node.js 20 oder neuer wird benötigt.' }
if (-not (Test-Path 'node_modules')) { Write-Host '[LASSE] Installiere Abhängigkeiten …'; npm install }
if (-not (Test-Path '.env')) { Copy-Item '.env.example' '.env' }
$envPath = Join-Path $PSScriptRoot '.env'
$content = Get-Content $envPath -Raw
$updates = @{
  'LASSE_LOCAL_LLM_URL'='http://127.0.0.1:8080/v1/chat/completions'
  'LASSE_LOCAL_LLM_MODEL'='ggml-org/SmolLM3-3B-GGUF:Q4_K_M'
  'LASSE_COMFYUI_URL'='http://127.0.0.1:8188'
}
foreach ($key in $updates.Keys) {
  $line = "$key=`"$($updates[$key])`""
  if ($content -match "(?m)^$key=.*$") { $content = [regex]::Replace($content, "(?m)^$key=.*$", [System.Text.RegularExpressions.MatchEvaluator]{ param($m) $line }) }
  else { $content += "`r`n$line`r`n" }
}
Set-Content -Path $envPath -Value $content -Encoding UTF8

$model = Start-Process -FilePath 'llama-server' -ArgumentList @('-hf','ggml-org/SmolLM3-3B-GGUF:Q4_K_M','--host','127.0.0.1','--port','8080','-c','8192') -PassThru -WindowStyle Normal
$comfyDir = Join-Path $env:USERPROFILE 'LASSE-ComfyUI'
try {
  if (-not (Test-Path $comfyDir)) { git clone https://github.com/comfyanonymous/ComfyUI.git $comfyDir }
  $venvPython = Join-Path $comfyDir 'venv\Scripts\python.exe'
  if (-not (Test-Path $venvPython)) { python -m venv (Join-Path $comfyDir 'venv') }
  if (-not (Test-Path (Join-Path $comfyDir '.lasse-deps-installed'))) {
    & $venvPython -m pip install --upgrade pip
    & $venvPython -m pip install torch torchvision torchaudio
    & $venvPython -m pip install -r (Join-Path $comfyDir 'requirements.txt')
    New-Item -ItemType File -Path (Join-Path $comfyDir '.lasse-deps-installed') | Out-Null
  }
  $checkpoints = Join-Path $comfyDir 'models\checkpoints'
  New-Item -ItemType Directory -Force -Path $checkpoints | Out-Null
  $imageModel = Join-Path $checkpoints 'DreamShaper_8_pruned.safetensors'
  if (-not (Test-Path $imageModel)) {
    Write-Host '[LASSE] Lade lokales Bildmodell (mehrere GB) …'
    Invoke-WebRequest -Uri 'https://huggingface.co/Lykon/DreamShaper/resolve/main/DreamShaper_8_pruned.safetensors' -OutFile $imageModel
  }
  $comfy = Start-Process -FilePath $venvPython -ArgumentList @((Join-Path $comfyDir 'main.py'),'--listen','127.0.0.1','--port','8188') -WorkingDirectory $comfyDir -PassThru -WindowStyle Normal
  Write-Host '[LASSE] Warte auf die lokalen KI-Dienste …'
  $ready = $false
  for ($i=0; $i -lt 240; $i++) { try { Invoke-RestMethod 'http://127.0.0.1:8080/health' -TimeoutSec 2 | Out-Null; $ready=$true; break } catch { Start-Sleep 2 } }
  if (-not $ready) { throw 'Sprachmodell konnte nicht gestartet werden.' }
  $ready = $false
  for ($i=0; $i -lt 180; $i++) { try { Invoke-RestMethod 'http://127.0.0.1:8188/system_stats' -TimeoutSec 2 | Out-Null; $ready=$true; break } catch { Start-Sleep 2 } }
  if (-not $ready) { throw 'ComfyUI konnte nicht gestartet werden.' }
  Start-Process 'http://localhost:3000'
  Write-Host '[LASSE] Öffne http://localhost:3000 – dieses Fenster geöffnet lassen.' -ForegroundColor Green
  npm run dev
}
finally {
  if ($comfy -and -not $comfy.HasExited) { Stop-Process -Id $comfy.Id -Force -ErrorAction SilentlyContinue }
  if ($model -and -not $model.HasExited) { Stop-Process -Id $model.Id -Force -ErrorAction SilentlyContinue }
}
