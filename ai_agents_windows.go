//go:build windows

/**
 * [INPUT]: depends on os/exec, syscall
 * [OUTPUT]: provides hideAgentConsole to suppress terminal windows when spawning CLI agents on Windows
 * [POS]: Windows-only build shim for ai_agents.go
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
package main

import (
	"os/exec"
	"syscall"
)

func hideAgentConsole(cmd *exec.Cmd) {
	cmd.SysProcAttr = &syscall.SysProcAttr{CreationFlags: 0x08000000}
}
