//go:build !windows

/**
 * [INPUT]: depends on os/exec
 * [OUTPUT]: provides hideAgentConsole no-op for non-Windows platforms
 * [POS]: macOS/Linux build shim for ai_agents.go
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
package main

import "os/exec"

func hideAgentConsole(_ *exec.Cmd) {}
