"""
AuraOS — MCP System Tools: CLI Execution

Hardened for headless operation: stdin is always /dev/null so that
interactive prompts (npm init, y/N confirmations, etc.) fail fast
instead of hanging the agent indefinitely.
"""

import subprocess
import shlex
import platform
import os
from pathlib import Path


# Hints appended to errors so the LLM can self-correct
_INTERACTIVE_HINT = (
    "\n\nHINT: This command may have required interactive input (e.g. a y/N "
    "confirmation). Because AuraOS runs in a headless terminal, you MUST "
    "use non-interactive flags. Common fixes:\n"
    "  • npm/npx: add '-y' flag (e.g. 'npx -y create-vite@latest ...')\n"
    "  • pip: add '--yes' or '-y'\n"
    "  • apt: add '-y'\n"
    "  • git: use '--no-edit', '--no-verify', etc.\n"
    "  • powershell: add '-Force' or '-Confirm:$false'\n"
    "If the command simply does not support headless mode, ask the user to "
    "run it manually."
)

_TIMEOUT_HINT = (
    "\n\nHINT: The command timed out. This often means it hung waiting for "
    "interactive input. Retry with non-interactive flags (see above), or "
    "increase the timeout if the command genuinely needs more time."
)


def execute_cli(command: str, cwd: str = None, timeout: int = 60) -> dict:
    """
    Execute a shell command and return stdout, stderr, and exit code.
    Risk: HIGH — only runs after explicit human approval via the Pre-Execution Hook.

    stdin is always piped from /dev/null (subprocess.DEVNULL) so that
    commands requiring interactive input fail immediately rather than
    blocking the entire agent pipeline.
    """
    try:
        is_windows = platform.system() == "Windows"

        user_home = Path.home()
        if not cwd:
            cwd = str(user_home / "Desktop")
        else:
            # Fix common LLM mistakes with env vars or missing usernames
            cwd_str = str(cwd)
            if cwd_str.lower().startswith("c:\\users\\desktop") or cwd_str.lower().startswith("c:/users/desktop"):
                tail = cwd_str[15:].lstrip("\\/")
                cwd = str(user_home / "Desktop" / tail)
            else:
                expanded = os.path.expandvars(os.path.expanduser(cwd_str))
                if os.path.isdir(expanded):
                    cwd = expanded
                else:
                    cwd = str(user_home / "Desktop")

        if is_windows:
            use_shell = not command.strip().lower().startswith("powershell")
            result = subprocess.run(
                command,
                shell=use_shell,
                capture_output=True,
                text=True,
                cwd=cwd,
                timeout=timeout,
                stdin=subprocess.DEVNULL,  # ← prevents interactive hangs
            )
        else:
            args = shlex.split(command)
            result = subprocess.run(
                args,
                capture_output=True,
                text=True,
                cwd=cwd,
                timeout=timeout,
                stdin=subprocess.DEVNULL,  # ← prevents interactive hangs
            )

        output = {
            "success":   result.returncode == 0,
            "stdout":    result.stdout.strip(),
            "stderr":    result.stderr.strip(),
            "exit_code": result.returncode,
            "command":   command,
            "cwd":       cwd,
        }

        # If the command failed and stderr hints at missing input, add guidance
        if not output["success"] and any(
            kw in (output["stderr"] + output["stdout"]).lower()
            for kw in ("eof", "end of input", "not a terminal", "no such file")
        ):
            output["error"] = output.get("stderr", "") + _INTERACTIVE_HINT

        return output

    except subprocess.TimeoutExpired:
        return {
            "error":     f"Command timed out after {timeout}s.{_TIMEOUT_HINT}",
            "success":   False,
            "command":   command,
            "exit_code": -1,
        }
    except FileNotFoundError:
        return {
            "error":     f"Command not found or invalid path: '{command.split()[0]}'",
            "success":   False,
            "command":   command,
            "exit_code": -1,
        }
    except Exception as e:
        return {
            "error":     str(e),
            "success":   False,
            "command":   command,
            "exit_code": -1,
        }
