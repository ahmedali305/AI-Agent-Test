$ErrorActionPreference='Stop'
# Nemo AI Windows installer (unsigned until a code-signing certificate is added)
npm.cmd install; if($LASTEXITCODE){exit $LASTEXITCODE}
npm.cmd test; if($LASTEXITCODE){exit $LASTEXITCODE}
npm.cmd run dist:win; if($LASTEXITCODE){exit $LASTEXITCODE}
Write-Host "Installer is in dist\. It is unsigned, so Windows SmartScreen may warn."

if(-not (Get-ChildItem dist\*.exe -ErrorAction SilentlyContinue)){throw 'Installer artifact not found in dist'}
