# What the Windows installer does more than electron-builder's own.

!include nsDialogs.nsh

# The program's own name (packaging/make.ts gives it to the file). The folder, the uninstaller and the line in Windows' list
# of apps stay "Kongrade": they are for both apps.
!macro customHeader
  !undef APP_EXECUTABLE_FILENAME
  !define APP_EXECUTABLE_FILENAME "Kongrade Editor.exe"
!macroend

# The first page: the two apps, both ticked. They are one program, so an empty box only leaves out its app's shortcuts.
!macro customWelcomePage
  Var wantsPatcher
  Var wantsEditor
  Var patcherBox
  Var editorBox

  Page custom chooseApps keepApps

  Function chooseApps
    !insertmacro MUI_HEADER_TEXT "Choose the apps" "Kongrade has two apps: tick the ones you want."
    nsDialogs::Create 1018
    Pop $0
    ${if} $0 == error
      Abort
    ${endIf}
    CreateFont $1 "$(^Font)" "$(^FontSize)" 700

    ${NSD_CreateCheckbox} 0 6u 100% 12u "Kongrade Patcher"
    Pop $patcherBox
    SendMessage $patcherBox ${WM_SETFONT} $1 1
    ${NSD_SetState} $patcherBox $wantsPatcher
    ${NSD_CreateLabel} 12u 20u 95% 20u "Puts mods in your game. To play mods, this is all you need."
    Pop $0

    ${NSD_CreateCheckbox} 0 46u 100% 12u "Kongrade Editor"
    Pop $editorBox
    SendMessage $editorBox ${WM_SETFONT} $1 1
    ${NSD_SetState} $editorBox $wantsEditor
    ${NSD_CreateLabel} 12u 60u 95% 20u "Makes mods: a 3D editor to build new worlds."
    Pop $0

    ${NSD_CreateLabel} 0 96u 100% 20u "Both apps are in one program. An empty box only leaves out the app's shortcuts."
    Pop $0
    nsDialogs::Show
  FunctionEnd

  Function keepApps
    ${NSD_GetState} $patcherBox $wantsPatcher
    ${NSD_GetState} $editorBox $wantsEditor
    ${if} $wantsPatcher != ${BST_CHECKED}
    ${andIf} $wantsEditor != ${BST_CHECKED}
      MessageBox MB_OK|MB_ICONINFORMATION "Tick at least one app."
      Abort
    ${endIf}
  FunctionEnd
!macroend

# Both apps, also when the page is not shown (a silent install).
!macro customInit
  StrCpy $wantsPatcher ${BST_CHECKED}
  StrCpy $wantsEditor ${BST_CHECKED}
!macroend

# One app's shortcuts, with its own words for the program, its icon and its place in the taskbar; none when it is not wanted.
!macro appShortcuts WANTED NAME WORDS ICON PLACE HELP
  ${if} ${WANTED} == ${BST_CHECKED}
    ${ifNot} ${isNoDesktopShortcut}
      # On the desktop, never again once the user took it away.
      ${if} $keepShortcuts == "false"
      ${orIfNot} ${FileExists} "$SMPROGRAMS\${NAME}.lnk"
        CreateShortCut "$DESKTOP\${NAME}.lnk" "$appExe" "${WORDS}" "${ICON}" 0 "" "" "${HELP}"
        WinShell::SetLnkAUMI "$DESKTOP\${NAME}.lnk" "${PLACE}"
      ${endIf}
    ${endIf}
    CreateShortCut "$SMPROGRAMS\${NAME}.lnk" "$appExe" "${WORDS}" "${ICON}" 0 "" "" "${HELP}"
    WinShell::SetLnkAUMI "$SMPROGRAMS\${NAME}.lnk" "${PLACE}"
  ${else}
    !insertmacro removeAppShortcuts "${NAME}"
  ${endIf}
!macroend

!macro removeAppShortcuts NAME
  WinShell::UninstShortcut "$SMPROGRAMS\${NAME}.lnk"
  Delete "$SMPROGRAMS\${NAME}.lnk"
  WinShell::UninstShortcut "$DESKTOP\${NAME}.lnk"
  Delete "$DESKTOP\${NAME}.lnk"
!macroend

!macro customInstall
  !insertmacro appShortcuts $wantsEditor "Kongrade Editor" "" "$appExe" "${APP_ID}" "Makes mods for the game"
  !insertmacro appShortcuts $wantsPatcher "Kongrade Patcher" "--patcher" "$INSTDIR\resources\patcher.ico" "kongrade.patcher" "Puts your mods in the game"
  # In the program's folder too, whatever was ticked: whoever opens it sees both apps.
  CreateShortCut "$INSTDIR\Kongrade Patcher.lnk" "$appExe" "--patcher" "$INSTDIR\resources\patcher.ico" 0 "" "" "Puts your mods in the game"
  WinShell::SetLnkAUMI "$INSTDIR\Kongrade Patcher.lnk" "kongrade.patcher"
  ClearErrors

  # electron-builder keeps a copy of the whole installer for updates by the Internet: there are none here.
  SetShellVarContext current
  RMDir /r "$LOCALAPPDATA\kongrade-editor-updater"
  SetShellVarContext all

  # Windows' own compression of a program's files: about 130 MB on the disk in place of 300, read as usual. Where the
  # disk cannot (not NTFS), the files stay as they are.
  nsExec::Exec '"$SYSDIR\compact.exe" /c /s:"$INSTDIR" /a /i /q /exe:lzx'
  Pop $0
  ClearErrors
!macroend

!macro customUnInstall
  ${ifNot} ${isKeepShortcuts}
    WinShell::UninstAppUserModelId "kongrade.patcher"
    !insertmacro removeAppShortcuts "Kongrade Patcher"
  ${endIf}
!macroend
