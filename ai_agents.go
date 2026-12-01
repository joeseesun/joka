/**
 * [INPUT]: depends on os/exec, encoding/json, context, filepath, runtime, sync
 * [OUTPUT]: provides AgentKind, FoundAgent, detectLocalAgents, runLocalAgent, and CLI output parsers
 * [POS]: local AI CLI bridge modeled on SubCast: discovers Claude Code, Codex, Antigravity CLI, Gemini, Qwen, Kimi, and OpenCode, and runs read-only headless prompts in an empty temp folder
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sort"
	"strings"
	"sync"
	"time"
)

type agentSpec struct {
	Kind       string
	Exe        string
	Name       string
	Vendor     string
	LoginCmd   string
	Plan       string
	InstallURL string
	Models     []string
}

var supportedAgents = []agentSpec{
	{Kind: "claude", Exe: "claude", Name: "Claude Code", Vendor: "Anthropic", LoginCmd: "claude", Plan: "Claude 订阅（Pro / Max）", InstallURL: "https://claude.com/claude-code", Models: []string{"sonnet", "opus", "haiku"}},
	{Kind: "codex", Exe: "codex", Name: "Codex", Vendor: "OpenAI", LoginCmd: "codex login", Plan: "ChatGPT 订阅", InstallURL: "https://developers.openai.com/codex/cli"},
	{Kind: "antigravity", Exe: "agy", Name: "Antigravity CLI", Vendor: "Google", LoginCmd: "agy", Plan: "Google 账号（Gemini）", InstallURL: "https://antigravity.google"},
	{Kind: "qwen", Exe: "qwen", Name: "Qwen Code", Vendor: "阿里通义", LoginCmd: "qwen", Plan: "通义账号", InstallURL: "https://github.com/QwenLM/qwen-code"},
	{Kind: "kimi", Exe: "kimi", Name: "Kimi Code", Vendor: "月之暗面", LoginCmd: "kimi", Plan: "Kimi 账号", InstallURL: "https://www.kimi.com/code"},
	{Kind: "opencode", Exe: "opencode", Name: "OpenCode", Vendor: "OpenCode", LoginCmd: "opencode auth login", Plan: "OpenCode 里登录的服务", InstallURL: "https://opencode.ai"},
	{Kind: "gemini", Exe: "gemini", Name: "Gemini CLI", Vendor: "Google", LoginCmd: "gemini", Plan: "Gemini API Key 或企业版账号", InstallURL: "https://github.com/google-gemini/gemini-cli"},
}

// FoundAgent describes one locally installed AI CLI tool discovered on the user's machine.
type FoundAgent struct {
	Kind       string   `json:"kind"`
	Name       string   `json:"name"`
	Vendor     string   `json:"vendor"`
	Path       string   `json:"path"`
	Version    string   `json:"version"`
	Login      string   `json:"login"` // "ready" | "needsLogin" | "unknown"
	LoginCmd   string   `json:"loginCmd"`
	Plan       string   `json:"plan"`
	InstallURL string   `json:"installUrl"`
	Models     []string `json:"models,omitempty"`
}

func agentSpecOf(kind string) (agentSpec, bool) {
	for _, s := range supportedAgents {
		if s.Kind == kind {
			return s, true
		}
	}
	return agentSpec{}, false
}

func homeDir() string {
	h, _ := os.UserHomeDir()
	return h
}

func agentSearchDirs() []string {
	var dirs []string
	if raw := os.Getenv("PATH"); raw != "" {
		dirs = append(dirs, filepath.SplitList(raw)...)
	}
	h := homeDir()
	if h != "" {
		for _, rel := range []string{
			".local/bin",
			".claude/local",
			".bun/bin",
			".npm-global/bin",
			".cargo/bin",
			".opencode/bin",
			".kimi-code/bin",
			".volta/bin",
			"bin",
		} {
			dirs = append(dirs, filepath.Join(h, rel))
		}
		for _, base := range []string{
			filepath.Join(h, ".nvm", "versions", "node"),
			filepath.Join(h, ".volta", "tools", "image", "node"),
		} {
			if entries, err := os.ReadDir(base); err == nil {
				var vers []string
				for _, e := range entries {
					if e.IsDir() {
						vers = append(vers, filepath.Join(base, e.Name(), "bin"))
					}
				}
				sort.Sort(sort.Reverse(sort.StringSlice(vers)))
				dirs = append(dirs, vers...)
			}
		}
	}
	dirs = append(dirs, "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin")
	if runtime.GOOS == "windows" {
		if appdata := os.Getenv("APPDATA"); appdata != "" {
			dirs = append(dirs, filepath.Join(appdata, "npm"))
		}
		if local := os.Getenv("LOCALAPPDATA"); local != "" {
			dirs = append(dirs, filepath.Join(local, "Programs"))
			dirs = append(dirs, filepath.Join(local, "Microsoft", "WinGet", "Links"))
		}
	}
	seen := make(map[string]struct{}, len(dirs))
	out := make([]string, 0, len(dirs))
	for _, d := range dirs {
		if d == "" {
			continue
		}
		if _, ok := seen[d]; ok {
			continue
		}
		seen[d] = struct{}{}
		out = append(out, d)
	}
	return out
}

func findAgentExecutable(exe string) string {
	names := []string{exe}
	if runtime.GOOS == "windows" {
		names = []string{exe + ".exe", exe + ".cmd", exe + ".bat"}
	}
	for _, dir := range agentSearchDirs() {
		for _, name := range names {
			full := filepath.Join(dir, name)
			info, err := os.Stat(full)
			if err == nil && !info.IsDir() {
				return full
			}
		}
	}
	return ""
}

func agentWorkDir() (string, error) {
	dir := filepath.Join(os.TempDir(), "joka-agent")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}
	return dir, nil
}

func buildAgentCmd(ctx context.Context, binPath string, args []string, proxyURL string) *exec.Cmd {
	var cmd *exec.Cmd
	ext := strings.ToLower(filepath.Ext(binPath))
	if runtime.GOOS == "windows" && (ext == ".cmd" || ext == ".bat") {
		allArgs := append([]string{"/C", binPath}, args...)
		cmd = exec.CommandContext(ctx, "cmd", allArgs...)
	} else {
		cmd = exec.CommandContext(ctx, binPath, args...)
	}
	hideAgentConsole(cmd)

	env := os.Environ()
	joinedPath := strings.Join(agentSearchDirs(), string(os.PathListSeparator))
	env = upsertEnv(env, "PATH", joinedPath)
	if strings.EqualFold(strings.TrimSuffix(filepath.Base(binPath), filepath.Ext(binPath)), "agy") {
		env = upsertEnv(env, "AGY_CLI_DISABLE_AUTO_UPDATE", "1")
	}
	if p := strings.TrimSpace(proxyURL); p != "" {
		env = upsertEnv(env, "HTTPS_PROXY", p)
		env = upsertEnv(env, "HTTP_PROXY", p)
	}
	cmd.Env = env
	if wd, err := agentWorkDir(); err == nil {
		cmd.Dir = wd
	}
	return cmd
}

func upsertEnv(env []string, key, val string) []string {
	prefix := key + "="
	out := make([]string, 0, len(env)+1)
	replaced := false
	for _, entry := range env {
		if strings.HasPrefix(entry, prefix) {
			if !replaced {
				out = append(out, prefix+val)
				replaced = true
			}
			continue
		}
		out = append(out, entry)
	}
	if !replaced {
		out = append(out, prefix+val)
	}
	return out
}

func runProbeOutput(ctx context.Context, binPath string, args []string, timeout time.Duration) string {
	pctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	cmd := buildAgentCmd(pctx, binPath, args, "")
	var out bytes.Buffer
	cmd.Stdout = &out
	cmd.Stderr = &out
	_ = cmd.Run()
	return out.String()
}

func probeAgentLogin(ctx context.Context, kind, binPath string) string {
	h := homeDir()
	switch kind {
	case "claude":
		raw := runProbeOutput(ctx, binPath, []string{"auth", "status", "--json"}, 8*time.Second)
		if idx := strings.IndexByte(raw, '{'); idx >= 0 {
			var parsed struct {
				LoggedIn bool `json:"loggedIn"`
			}
			if json.Unmarshal([]byte(raw[idx:]), &parsed) == nil {
				if parsed.LoggedIn {
					return "ready"
				}
				return "needsLogin"
			}
		}
		return "unknown"
	case "codex":
		codexHome := os.Getenv("CODEX_HOME")
		if codexHome == "" && h != "" {
			codexHome = filepath.Join(h, ".codex")
		}
		if codexHome != "" {
			if _, err := os.Stat(filepath.Join(codexHome, "auth.json")); err == nil {
				return "ready"
			}
		}
		return "needsLogin"
	case "antigravity":
		if runtime.GOOS == "darwin" {
			pctx, cancel := context.WithTimeout(ctx, 4*time.Second)
			defer cancel()
			cmd := exec.CommandContext(pctx, "/usr/bin/security", "find-generic-password", "-s", "gemini", "-a", "antigravity")
			if cmd.Run() == nil {
				return "ready"
			}
			return "needsLogin"
		}
		return "unknown"
	case "gemini":
		if os.Getenv("GEMINI_API_KEY") != "" {
			return "ready"
		}
		if h != "" {
			if _, err := os.Stat(filepath.Join(h, ".gemini", "oauth_creds.json")); err == nil {
				return "ready"
			}
		}
		return "unknown"
	case "kimi":
		if h != "" {
			if _, err := os.Stat(filepath.Join(h, ".kimi", "credentials")); err == nil {
				return "ready"
			}
		}
		return "unknown"
	default:
		return "unknown"
	}
}

func detectLocalAgents(ctx context.Context) []FoundAgent {
	results := make([]*FoundAgent, len(supportedAgents))
	var wg sync.WaitGroup
	for i, spec := range supportedAgents {
		bin := findAgentExecutable(spec.Exe)
		if bin == "" {
			continue
		}
		wg.Add(1)
		go func(idx int, sp agentSpec, path string) {
			defer wg.Done()
			verRaw := runProbeOutput(ctx, path, []string{"--version"}, 6*time.Second)
			ver := ""
			for _, line := range strings.Split(verRaw, "\n") {
				t := strings.TrimSpace(line)
				if t != "" {
					if len(t) > 60 {
						t = t[:60]
					}
					ver = t
					break
				}
			}
			login := probeAgentLogin(ctx, sp.Kind, path)
			results[idx] = &FoundAgent{
				Kind:       sp.Kind,
				Name:       sp.Name,
				Vendor:     sp.Vendor,
				Path:       path,
				Version:    ver,
				Login:      login,
				LoginCmd:   sp.LoginCmd,
				Plan:       sp.Plan,
				InstallURL: sp.InstallURL,
				Models:     sp.Models,
			}
		}(i, spec, bin)
	}
	wg.Wait()

	out := make([]FoundAgent, 0, len(supportedAgents))
	for _, r := range results {
		if r != nil {
			out = append(out, *r)
		}
	}
	return out
}

func runLocalAgent(ctx context.Context, kind, model, systemPrompt, userPrompt, proxyURL string) (string, error) {
	spec, ok := agentSpecOf(kind)
	if !ok {
		return "", fmt.Errorf("未知的本机 AI 工具：%s", kind)
	}
	bin := findAgentExecutable(spec.Exe)
	if bin == "" {
		return "", fmt.Errorf("未在本机找到 %s，请先安装或选择其他 AI 模型", spec.Name)
	}
	if spec.Kind == "antigravity" && probeAgentLogin(ctx, "antigravity", bin) == "needsLogin" {
		return "", errors.New("Antigravity CLI 尚未登录：请先在终端运行 agy 完成登录")
	}

	combined := userPrompt
	if strings.TrimSpace(systemPrompt) != "" && spec.Kind != "claude" {
		combined = systemPrompt + "\n\n---\n\n" + userPrompt
	}

	args := buildAgentArgs(spec.Kind, strings.TrimSpace(model), systemPrompt, combined, userPrompt)
	rctx, cancel := context.WithTimeout(ctx, 180*time.Second)
	defer cancel()

	cmd := buildAgentCmd(rctx, bin, args, proxyURL)
	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr

	err := cmd.Run()
	rawOut := stdout.String()
	rawErr := stderr.String()
	if err != nil {
		if errors.Is(rctx.Err(), context.DeadlineExceeded) {
			return "", fmt.Errorf("%s 响应超时，请稍后重试", spec.Name)
		}
		if text, parseErr := parseAgentOutput(spec.Kind, rawOut); parseErr == nil && strings.TrimSpace(text) != "" {
			return strings.TrimSpace(text), nil
		}
		return "", friendlyAgentError(spec, rawOut+"\n"+rawErr, err)
	}

	text, parseErr := parseAgentOutput(spec.Kind, rawOut)
	if parseErr != nil {
		return "", friendlyAgentError(spec, parseErr.Error()+"\n"+rawErr, parseErr)
	}
	text = strings.TrimSpace(text)
	if text == "" {
		return "", fmt.Errorf("%s 返回了空内容，请重试", spec.Name)
	}
	return text, nil
}

func buildAgentArgs(kind, model, systemPrompt, combinedPrompt, userPrompt string) []string {
	switch kind {
	case "claude":
		args := []string{"-p", userPrompt, "--output-format", "json", "--tools", "", "--strict-mcp-config", "--no-session-persistence"}
		if strings.TrimSpace(systemPrompt) != "" {
			args = append(args, "--system-prompt", systemPrompt)
		}
		if model != "" {
			args = append(args, "--model", model)
		}
		return args
	case "codex":
		args := []string{"exec", combinedPrompt, "--json", "--sandbox", "read-only", "--skip-git-repo-check"}
		if model != "" {
			args = append(args, "-m", model)
		}
		return args
	case "antigravity":
		args := []string{"-p", combinedPrompt, "--output-format", "json", "--print-timeout", "150s"}
		if model != "" {
			args = append(args, "--model", model)
		}
		return args
	case "gemini", "qwen":
		args := []string{"-p", combinedPrompt, "--output-format", "json"}
		if model != "" {
			args = append(args, "-m", model)
		}
		return args
	case "opencode":
		args := []string{"run", combinedPrompt, "--format", "json"}
		if model != "" {
			args = append(args, "-m", model)
		}
		return args
	case "kimi":
		args := []string{"--print", "-p", combinedPrompt}
		if model != "" {
			args = append(args, "--model", model)
		}
		return args
	default:
		return []string{combinedPrompt}
	}
}

func parseAgentOutput(kind, raw string) (string, error) {
	trimmed := strings.TrimSpace(raw)
	switch kind {
	case "claude":
		return parseClaudeJSON(trimmed)
	case "codex":
		return parseCodexJSONL(trimmed)
	case "antigravity":
		return parseAgyJSON(trimmed)
	case "gemini", "qwen":
		return parseGeminiOrQwenJSON(trimmed)
	case "opencode":
		return parseOpenCodeJSONL(trimmed)
	default:
		return trimmed, nil
	}
}

func parseClaudeJSON(raw string) (string, error) {
	jsonStr := raw
	if idx := strings.IndexByte(raw, '{'); idx > 0 {
		jsonStr = raw[idx:]
	}
	var payload struct {
		IsError bool   `json:"is_error"`
		Result  string `json:"result"`
	}
	if err := json.Unmarshal([]byte(jsonStr), &payload); err != nil {
		return raw, nil
	}
	if payload.IsError {
		return "", errors.New(payload.Result)
	}
	return payload.Result, nil
}

func parseCodexJSONL(raw string) (string, error) {
	var collected []string
	var errMsg string
	for _, line := range strings.Split(raw, "\n") {
		t := strings.TrimSpace(line)
		if t == "" || !strings.HasPrefix(t, "{") {
			continue
		}
		var ev map[string]any
		if json.Unmarshal([]byte(t), &ev) != nil {
			continue
		}
		evType, _ := ev["type"].(string)
		if evType == "error" {
			if msg, ok := ev["message"].(string); ok && msg != "" {
				errMsg = msg
			}
		}
		if evType == "turn.failed" {
			if errObj, ok := ev["error"].(map[string]any); ok {
				if msg, ok := errObj["message"].(string); ok {
					errMsg = msg
				}
			}
		}
		if evType == "item.completed" {
			if item, ok := ev["item"].(map[string]any); ok {
				itType, _ := item["type"].(string)
				if itType == "agent_message" || itType == "assistant_message" || itType == "message" {
					if txt, ok := item["text"].(string); ok && txt != "" {
						collected = append(collected, txt)
					} else if content, ok := item["content"].([]any); ok {
						for _, part := range content {
							if pm, ok := part.(map[string]any); ok {
								if txt, ok := pm["text"].(string); ok && txt != "" {
									collected = append(collected, txt)
								}
							}
						}
					}
				}
			}
		}
	}
	if len(collected) > 0 {
		return strings.Join(collected, "\n"), nil
	}
	if errMsg != "" {
		return "", errors.New(errMsg)
	}
	return raw, nil
}

func parseAgyJSON(raw string) (string, error) {
	jsonStr := raw
	if idx := strings.IndexByte(raw, '{'); idx > 0 {
		jsonStr = raw[idx:]
	}
	var payload struct {
		Status   string `json:"status"`
		Response string `json:"response"`
		Result   string `json:"result"`
		Error    string `json:"error"`
	}
	if err := json.Unmarshal([]byte(jsonStr), &payload); err != nil {
		return raw, nil
	}
	if strings.EqualFold(payload.Status, "ERROR") || payload.Error != "" {
		if payload.Error != "" {
			return "", errors.New(payload.Error)
		}
		return "", errors.New("Antigravity CLI 执行失败")
	}
	if payload.Response != "" {
		return payload.Response, nil
	}
	return payload.Result, nil
}

func parseGeminiOrQwenJSON(raw string) (string, error) {
	jsonStr := raw
	if idx := strings.IndexByte(raw, '{'); idx > 0 {
		jsonStr = raw[idx:]
	}
	var payload struct {
		Response string `json:"response"`
		Result   string `json:"result"`
		Text     string `json:"text"`
		Error    any    `json:"error"`
	}
	if err := json.Unmarshal([]byte(jsonStr), &payload); err != nil {
		return raw, nil
	}
	if payload.Error != nil {
		return "", fmt.Errorf("%v", payload.Error)
	}
	if payload.Response != "" {
		return payload.Response, nil
	}
	if payload.Result != "" {
		return payload.Result, nil
	}
	if payload.Text != "" {
		return payload.Text, nil
	}
	return raw, nil
}

func parseOpenCodeJSONL(raw string) (string, error) {
	var out strings.Builder
	var errMsg string
	for _, line := range strings.Split(raw, "\n") {
		t := strings.TrimSpace(line)
		if t == "" || !strings.HasPrefix(t, "{") {
			continue
		}
		var ev map[string]any
		if json.Unmarshal([]byte(t), &ev) != nil {
			continue
		}
		evType, _ := ev["type"].(string)
		if evType == "error" {
			if msg, ok := ev["error"].(string); ok {
				errMsg = msg
			} else if msg, ok := ev["message"].(string); ok {
				errMsg = msg
			}
		}
		if part, ok := ev["part"].(map[string]any); ok {
			if txt, ok := part["text"].(string); ok && txt != "" {
				out.WriteString(txt)
			}
		}
		if txt, ok := ev["text"].(string); ok && txt != "" {
			out.WriteString(txt)
		}
	}
	if out.Len() > 0 {
		return out.String(), nil
	}
	if errMsg != "" {
		return "", errors.New(errMsg)
	}
	return raw, nil
}

func friendlyAgentError(spec agentSpec, detail string, fallback error) error {
	lower := strings.ToLower(detail)
	switch {
	case strings.Contains(lower, "not logged in") || strings.Contains(lower, "login") || strings.Contains(lower, "authentication") || strings.Contains(lower, "unauthor"):
		return fmt.Errorf("%s 需要先登录：请在终端运行 `%s` 完成后，回到底部点「重新检测」", spec.Name, spec.LoginCmd)
	case strings.Contains(lower, "quota") || strings.Contains(lower, "rate limit") || strings.Contains(lower, "429"):
		return fmt.Errorf("%s 当前额度或调用频率受限，请稍后再试或切换其他模型", spec.Name)
	case strings.Contains(lower, "unknown model") || strings.Contains(lower, "model not found") || strings.Contains(lower, "unavailable"):
		return fmt.Errorf("%s 找不到指定的模型名称，请清空自定义模型名以使用默认模型", spec.Name)
	default:
		snippet := strings.TrimSpace(detail)
		if len(snippet) > 220 {
			snippet = snippet[:220] + "…"
		}
		if snippet == "" && fallback != nil {
			snippet = fallback.Error()
		}
		return fmt.Errorf("%s 调用失败：%s", spec.Name, snippet)
	}
}
