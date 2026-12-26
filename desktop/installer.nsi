Unicode true
RequestExecutionLevel user
ManifestDPIAware true
SetCompressor /SOLID lzma
!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "x64.nsh"
Name "StarMates"
OutFile "${OUTPUT}"
InstallDir "$LOCALAPPDATA\Programs\StarMates"
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\StarMates"
Icon "${ICON_FILE}"
UninstallIcon "${ICON_FILE}"
VIProductVersion "${APP_VERSION}.0"
VIAddVersionKey "ProductName" "StarMates"
VIAddVersionKey "ProductVersion" "${APP_VERSION}"
VIAddVersionKey "FileVersion" "${APP_VERSION}"
VIAddVersionKey "FileDescription" "伴工室 · StarMates 安装程序"
VIAddVersionKey "LegalCopyright" "StarMates"
ShowInstDetails nevershow
ShowUninstDetails nevershow
!define MUI_ABORTWARNING
!define MUI_ICON "${ICON_FILE}"
!define MUI_UNICON "${ICON_FILE}"
!define MUI_WELCOMEPAGE_TITLE "安装伴工室 · StarMates"
!define MUI_WELCOMEPAGE_TEXT "让 AI 伙伴陪你工作，查看用量、排行和费用。程序将安装到当前 Windows 用户的程序目录。"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\StarMates.exe"
!define MUI_FINISHPAGE_RUN_TEXT "打开 StarMates"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"

!macro CheckIdle
  System::Call 'kernel32::CreateMutexW(p 0, i 0, w "Local\StarMates.Setup.492F2216") p .r0 ?e'
  Pop $1
  ${If} $1 = 183
    MessageBox MB_OK|MB_ICONINFORMATION "另一个安装或卸载程序正在运行。" /SD IDOK
    SetErrorLevel 2
    Abort
  ${EndIf}
  retry:
  System::Call 'kernel32::OpenMutexW(i 0x100000, i 0, w "Local\StarMates.Desktop.492F2216") p .r0'
  ${If} $0 != 0
    System::Call 'kernel32::CloseHandle(p r0)'
    MessageBox MB_RETRYCANCEL|MB_ICONINFORMATION "请从托盘菜单退出 StarMates，然后单击“重试”。" /SD IDCANCEL IDRETRY retry
    SetErrorLevel 2
    Abort
  ${EndIf}
!macroend

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_OK|MB_ICONSTOP "此安装包适用于 64 位 Windows。" /SD IDOK
    SetErrorLevel 1
    Abort
  ${EndIf}
  SetRegView 64
  SetShellVarContext current
  !insertmacro CheckIdle
  ReadRegStr $0 HKCU "${UNINSTALL_KEY}" "InstallLocation"
  ${If} $0 != ""
    StrCpy $INSTDIR $0
  ${EndIf}
FunctionEnd

!macro DecodeArt SOURCE NAME
  File /oname=frame.webp "${SOURCE}"
  nsExec::Exec '"$PLUGINSDIR\dwebp.exe" -quiet "$PLUGINSDIR\frame.webp" -o "$PLUGINSDIR\art\${NAME}"'
  Pop $0
  ${If} $0 != 0
    MessageBox MB_ICONSTOP|MB_OK "无法解压 ${NAME}，请检查临时目录和可用空间。" /SD IDOK
    SetErrorLevel 3
    Abort
  ${EndIf}
!macroend

Section "StarMates 主程序" Core
  SectionIn RO
  InitPluginsDir
  SetOutPath "$PLUGINSDIR"
  CreateDirectory "$PLUGINSDIR\art"
  File /oname=dwebp.exe "${DECODER}"
  DetailPrint "正在准备伙伴动画，请稍候…"
  !include "${ART}"
  SetOutPath "$INSTDIR"
  File /r "${PAYLOAD}\*"
  ClearErrors
  CopyFiles /SILENT "$PLUGINSDIR\art\*.png" "$INSTDIR\app\public"
  IfErrors 0 +3
    SetErrorLevel 4
    Abort "无法写入动画文件，请检查可用空间。"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateDirectory "$SMPROGRAMS\StarMates"
  CreateShortCut "$SMPROGRAMS\StarMates\StarMates.lnk" "$INSTDIR\StarMates.exe"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayName" "StarMates"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayIcon" "$INSTDIR\StarMates.exe"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${UNINSTALL_KEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoRepair" 1
SectionEnd
Section /o "创建桌面快捷方式" Desktop
  CreateShortCut "$DESKTOP\StarMates.lnk" "$INSTDIR\StarMates.exe"
SectionEnd
!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${Core} "桌面窗口、内置运行时和本机采集器。"
  !insertmacro MUI_DESCRIPTION_TEXT ${Desktop} "从桌面打开伴工室。"
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Function un.onInit
  SetRegView 64
  SetShellVarContext current
  !insertmacro CheckIdle
  ReadRegStr $0 HKCU "${UNINSTALL_KEY}" "InstallLocation"
  ${If} $0 != $INSTDIR
    MessageBox MB_OK|MB_ICONSTOP "此目录与当前用户登记的安装位置不符。" /SD IDOK
    SetErrorLevel 1
    Abort
  ${EndIf}
FunctionEnd
Section "Uninstall"
  Delete "$DESKTOP\StarMates.lnk"
  Delete "$SMPROGRAMS\StarMates\StarMates.lnk"
  RMDir "$SMPROGRAMS\StarMates"
  !include "${CLEANUP}"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${UNINSTALL_KEY}"
SectionEnd
