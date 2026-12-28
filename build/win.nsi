Unicode true
Name "Desk Planner"
OutFile "../dist/Desk-Planner-Windows-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\Desk Planner"
RequestExecutionLevel user
SetCompressor /SOLID zlib
Icon "icon.ico"
UninstallIcon "icon.ico"
!define UK "Software\Microsoft\Windows\CurrentVersion\Uninstall\DeskPlanner"
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles
Section
  nsExec::Exec 'taskkill /IM "Desk Planner.exe" /F'
  Sleep 800
  SetOutPath "$INSTDIR"
  File /r "../dist/Desk Planner-win32-x64/*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortCut "$SMPROGRAMS\Desk Planner.lnk" "$INSTDIR\Desk Planner.exe"
  WriteRegStr HKCU "${UK}" "DisplayName" "Desk Planner"
  WriteRegStr HKCU "${UK}" "DisplayIcon" "$INSTDIR\Desk Planner.exe"
  WriteRegStr HKCU "${UK}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  Exec '"$INSTDIR\Desk Planner.exe"'
  SetAutoClose true
SectionEnd
Section Uninstall
  nsExec::Exec 'taskkill /IM "Desk Planner.exe" /F'
  Sleep 800
  Delete "$SMPROGRAMS\Desk Planner.lnk"
  DeleteRegKey HKCU "${UK}"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "uk.deskplanner.app"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "electron.app.Desk Planner"
  RMDir /r "$INSTDIR"
SectionEnd
