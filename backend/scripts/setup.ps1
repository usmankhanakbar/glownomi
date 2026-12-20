# First-time setup for the GlowNomi API (Windows PowerShell). Safe to re-run.
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")
if (-not (Test-Path .venv)) { py -m venv .venv }
. .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env; Write-Host "Created backend\.env from .env.example - review it." }
python manage.py migrate
python manage.py seed_catalog
python manage.py seed_workspace
Write-Host ""
Write-Host "Done. Next: python manage.py createsuperuser   (then: python manage.py seed_workspace --owner <that email>)"
Write-Host "      python manage.py runserver 8000"
