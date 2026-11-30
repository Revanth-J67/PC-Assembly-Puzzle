╔══════════════════════════════════════════════════╗
║          PC ASSEMBLY PUZZLE                      ║
║    Interactive 3D PC Building Simulator          ║
╚══════════════════════════════════════════════════╝

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  HOW TO RUN (Choose ONE method)
  ──────────────────────────────

  METHOD 1: DOUBLE-CLICK (Easiest)
  ─────────────────────────────────
    Double-click "Run Game.bat"
    → Server starts automatically
    → Browser opens the game
    → Keep the black terminal window open while playing

  METHOD 2: POWERSHELL COMMAND (Copy & Paste)
  ────────────────────────────────────────────
    1. Open PowerShell (search "PowerShell" in Start Menu)
    2. Copy and paste this entire command:

       powershell -ExecutionPolicy Bypass -File "PASTE_FOLDER_PATH_HERE\run.ps1"

       Example: If you extracted to C:\Games\PC-Assembly-Puzzle then:
       powershell -ExecutionPolicy Bypass -File "C:\Games\PC-Assembly-Puzzle\run.ps1"

    3. Press Enter — browser opens automatically!

  METHOD 3: RIGHT-CLICK (Alternative)
  ────────────────────────────────────
    Right-click "run.ps1" → "Run with PowerShell"

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  REQUIREMENTS
  ────────────

  • Windows 10 or 11 (PowerShell is built-in)
  • A modern web browser (Chrome, Edge, Firefox)
  • Internet connection (for loading the Three.js 3D library)
  • NO extra software needed!

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  GAME INSTRUCTIONS
  ─────────────────

  Build a complete PC by assembling components in order:

  1. MOTHERBOARD  → Auto-placed as the foundation
  2. PROCESSOR    → Drag to the CPU socket
  3. RAM          → Drag to the RAM slot
  4. SSD          → Drag to the M.2 slot
  5. CABINET      → Auto-placed around the build
  6. GRAPHICS CARD → Click to install in GPU slot
  7. PSU          → Click to install in PSU bay

  Drag components to highlighted slots, then lower them
  into position. Watch the 360° showcase when complete!

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  TROUBLESHOOTING
  ───────────────

  Q: Windows SmartScreen blocks the .bat file?
  A: Click "More info" → "Run anyway" (it's safe!)

  Q: PowerShell says "execution policy"?
  A: Use: powershell -ExecutionPolicy Bypass -File "run.ps1"

  Q: Browser shows blank page?
  A: Start the game using Run Game.bat, NOT by
     opening index.html directly.

  Q: Models not loading?
  A: Check your internet connection (Three.js loads from CDN).

  Q: Port 8080 in use?
  A: The launcher auto-tries ports 8081, 8082, etc.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
