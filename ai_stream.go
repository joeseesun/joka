/**
 * [INPUT]: depends on bufio, bytes, context, encoding/json, errors, fmt, io, net/http, strings, sync, time, ai_llm.go, ai_agents.go, settings.go
 * [OUTPUT]: provides completeHTTPStream (OpenAI & Anthropic SSE with JSON fallback), runLocalAgentStream (live stdout streaming for Claude/Codex/OpenCode/Kimi + cancellable fallback), and streamCoalescer
 * [POS]: streaming AI inference layer inside package main, called by Studio.AIComplete when StreamID is provided
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
package main

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"sync"
	"time"
)

// streamCoalescer batches tiny token deltas to keep WKWebView IPC smooth (~30fps).
type streamCoalescer struct {
	mu      sync.Mutex
	buf     strings.Builder
	last    time.Time
	emit    func(string)
	minWait time.Duration
}

func newStreamCoalescer(emit func(string)) *streamCoalescer {
	return &streamCoalescer{
		emit:    emit,
		last:    time.Now(),
		minWait: 35 * time.Millisecond,
	}
}

func (c *streamCoalescer) Push(delta string) {
	if delta == "" || c.emit == nil {
		return
	}
	c.mu.Lock()
	c.buf.WriteString(delta)
	shouldFlush := c.buf.Len() >= 28 || strings.ContainsRune(delta, '\n') || time.Since(c.last) >= c.minWait
	var out string
	if shouldFlush {
		out = c.buf.String()
		c.buf.Reset()
		c.last = time.Now()
	}
	c.mu.Unlock()
	if out != "" {
		c.emit(out)
	}
}

func (c *streamCoalescer) Flush() {
	if c.emit == nil {
		return
	}
	c.mu.Lock()
	out := c.buf.String()
	c.buf.Reset()
	c.last = time.Now()
	c.mu.Unlock()
	if out != "" {
		c.emit(out)
	}
}

func completeHTTPStream(
	ctx context.Context,
	cfg AIProviderConfig,
	apiKey, systemPrompt, userPrompt, proxyURL string,
	maxTokens int,
	onDelta func(string),
) (string, error) {
	model := strings.TrimSpace(cfg.Model)
	if model == "" {
		return "", errors.New("请先选择或填写模型名称")
	}
	if cfg.NeedsKey && strings.TrimSpace(apiKey) == "" {
		return "", fmt.Errorf("请先为「%s」配置 API Key", cfg.Name)
	}
	if cfg.Protocol != "anthropic" && strings.TrimSpace(cfg.BaseURL) == "" {
		return "", errors.New("请先填写接口地址 (Base URL)")
	}
	if maxTokens <= 0 {
		maxTokens = 2800
	}

	if cfg.Protocol == "anthropic" {
		return completeAnthropicStream(ctx, cfg.BaseURL, apiKey, model, systemPrompt, userPrompt, proxyURL, maxTokens, onDelta)
	}
	return completeOpenAIStream(ctx, cfg.BaseURL, apiKey, model, systemPrompt, userPrompt, proxyURL, maxTokens, onDelta)
}

func completeOpenAIStream(
	ctx context.Context,
	baseURL, apiKey, model, systemPrompt, userPrompt, proxyURL string,
	maxTokens int,
	onDelta func(string),
) (string, error) {
	messages := make([]map[string]string, 0, 2)
	if strings.TrimSpace(systemPrompt) != "" {
		messages = append(messages, map[string]string{"role": "system", "content": systemPrompt})
	}
	messages = append(messages, map[string]string{"role": "user", "content": userPrompt})

	reqBody := map[string]any{
		"model":      model,
		"messages":   messages,
		"max_tokens": maxTokens,
		"stream":     true,
	}
	raw, err := json.Marshal(reqBody)
	if err != nil {
		return "", err
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, openaiChatURL(baseURL), bytes.NewReader(raw))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "text/event-stream")
	if apiKey != "" {
		req.Header.Set("Authorization", "Bearer "+apiKey)
	}
	if strings.Contains(baseURL, "openrouter.ai") {
		req.Header.Set("HTTP-Referer", "https://joka.qiaomu.ai")
		req.Header.Set("X-Title", "Joka")
	}

	client := newHTTPClient(proxyURL, 180*time.Second)
	resp, err := client.Do(req)
	if err != nil {
		if errors.Is(ctx.Err(), context.Canceled) {
			return "", context.Canceled
		}
		return "", fmt.Errorf("请求模型服务失败：%w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
		return "", formatHTTPError(resp.StatusCode, body)
	}

	ct := strings.ToLower(resp.Header.Get("Content-Type"))
	if strings.Contains(ct, "application/json") {
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
		text, parseErr := parseOpenAIJSONBody(body)
		if parseErr != nil {
			return "", parseErr
		}
		if onDelta != nil {
			onDelta(text)
		}
		return text, nil
	}

	var full strings.Builder
	scanner := bufio.NewScanner(resp.Body)
	scanner.Buffer(make([]byte, 0, 64*1024), 2*1024*1024)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, ":") {
			continue
		}
		if !strings.HasPrefix(line, "data:") {
			continue
		}
		payload := strings.TrimSpace(strings.TrimPrefix(line, "data:"))
		if payload == "" || payload == "[DONE]" {
			continue
		}
		var chunk struct {
			Choices []struct {
				Delta struct {
					Content any `json:"content"`
				} `json:"delta"`
				Message struct {
					Content any `json:"content"`
				} `json:"message"`
			} `json:"choices"`
			Error any `json:"error"`
		}
		if json.Unmarshal([]byte(payload), &chunk) != nil {
			continue
		}
		if chunk.Error != nil && len(chunk.Choices) == 0 {
			return "", formatHTTPError(http.StatusBadGateway, []byte(payload))
		}
		if len(chunk.Choices) == 0 {
			continue
		}
		piece := extractTextContent(chunk.Choices[0].Delta.Content)
		if piece == "" {
			piece = extractTextContent(chunk.Choices[0].Message.Content)
		}
		if piece != "" {
			full.WriteString(piece)
			if onDelta != nil {
				onDelta(piece)
			}
		}
	}
	if err := scanner.Err(); err != nil {
		if errors.Is(ctx.Err(), context.Canceled) {
			return "", context.Canceled
		}
		if strings.TrimSpace(full.String()) == "" {
			return "", fmt.Errorf("读取模型流式响应失败：%w", err)
		}
	}
	text := strings.TrimSpace(full.String())
	if text == "" {
		return "", errors.New("模型返回了空内容，请重试或换一个模型")
	}
	return text, nil
}

func parseOpenAIJSONBody(body []byte) (string, error) {
	var parsed struct {
		Choices []struct {
			Message struct {
				Content any `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if err := json.Unmarshal(body, &parsed); err != nil {
		return "", fmt.Errorf("解析模型返回失败：%w", err)
	}
	if len(parsed.Choices) == 0 {
		return "", errors.New("模型没有返回内容")
	}
	text := strings.TrimSpace(extractTextContent(parsed.Choices[0].Message.Content))
	if text == "" {
		return "", errors.New("模型返回了空内容，请重试或换一个模型")
	}
	return text, nil
}

func completeAnthropicStream(
	ctx context.Context,
	baseURL, apiKey, model, systemPrompt, userPrompt, proxyURL string,
	maxTokens int,
	onDelta func(string),
) (string, error) {
	reqBody := map[string]any{
		"model":      model,
		"max_tokens": maxTokens,
		"stream":     true,
		"messages": []map[string]string{
			{"role": "user", "content": userPrompt},
		},
	}
	if strings.TrimSpace(systemPrompt) != "" {
		reqBody["system"] = systemPrompt
	}
	raw, err := json.Marshal(reqBody)
	if err != nil {
		return "", err
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, anthropicMessagesURL(baseURL), bytes.NewReader(raw))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "text/event-stream")
	req.Header.Set("anthropic-version", "2023-06-01")
	if apiKey != "" {
		req.Header.Set("x-api-key", apiKey)
	}

	client := newHTTPClient(proxyURL, 180*time.Second)
	resp, err := client.Do(req)
	if err != nil {
		if errors.Is(ctx.Err(), context.Canceled) {
			return "", context.Canceled
		}
		return "", fmt.Errorf("请求 Claude 服务失败：%w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
		return "", formatHTTPError(resp.StatusCode, body)
	}

	ct := strings.ToLower(resp.Header.Get("Content-Type"))
	if strings.Contains(ct, "application/json") {
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
		text, parseErr := parseAnthropicJSONBody(body)
		if parseErr != nil {
			return "", parseErr
		}
		if onDelta != nil {
			onDelta(text)
		}
		return text, nil
	}

	var full strings.Builder
	scanner := bufio.NewScanner(resp.Body)
	scanner.Buffer(make([]byte, 0, 64*1024), 2*1024*1024)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if !strings.HasPrefix(line, "data:") {
			continue
		}
		payload := strings.TrimSpace(strings.TrimPrefix(line, "data:"))
		if payload == "" {
			continue
		}
		var ev struct {
			Type  string `json:"type"`
			Delta struct {
				Type string `json:"type"`
				Text string `json:"text"`
			} `json:"delta"`
			Error *struct {
				Message string `json:"message"`
			} `json:"error"`
		}
		if json.Unmarshal([]byte(payload), &ev) != nil {
			continue
		}
		if ev.Type == "error" && ev.Error != nil && ev.Error.Message != "" {
			return "", fmt.Errorf("Claude 流式返回错误：%s", ev.Error.Message)
		}
		if ev.Type == "content_block_delta" && ev.Delta.Type == "text_delta" && ev.Delta.Text != "" {
			full.WriteString(ev.Delta.Text)
			if onDelta != nil {
				onDelta(ev.Delta.Text)
			}
		}
	}
	if err := scanner.Err(); err != nil {
		if errors.Is(ctx.Err(), context.Canceled) {
			return "", context.Canceled
		}
		if strings.TrimSpace(full.String()) == "" {
			return "", fmt.Errorf("读取 Claude 流式响应失败：%w", err)
		}
	}
	text := strings.TrimSpace(full.String())
	if text == "" {
		return "", errors.New("Claude 没有返回文本内容")
	}
	return text, nil
}

func parseAnthropicJSONBody(body []byte) (string, error) {
	var parsed struct {
		Content []struct {
			Type string `json:"type"`
			Text string `json:"text"`
		} `json:"content"`
	}
	if err := json.Unmarshal(body, &parsed); err != nil {
		return "", fmt.Errorf("解析 Claude 返回失败：%w", err)
	}
	var out strings.Builder
	for _, block := range parsed.Content {
		if block.Type == "text" && block.Text != "" {
			out.WriteString(block.Text)
		}
	}
	text := strings.TrimSpace(out.String())
	if text == "" {
		return "", errors.New("Claude 没有返回文本内容")
	}
	return text, nil
}

// extractClaudeStreamDelta parses one line of `claude --output-format stream-json --verbose --include-partial-messages`.
func extractClaudeStreamDelta(line string) (delta string, finalResult string, isErr bool, errMsg string) {
	t := strings.TrimSpace(line)
	if !strings.HasPrefix(t, "{") {
		return "", "", false, ""
	}
	var ev struct {
		Type    string `json:"type"`
		IsError bool   `json:"is_error"`
		Result  string `json:"result"`
		Event   *struct {
			Type  string `json:"type"`
			Delta *struct {
				Type string `json:"type"`
				Text string `json:"text"`
			} `json:"delta"`
		} `json:"event"`
	}
	if json.Unmarshal([]byte(t), &ev) != nil {
		return "", "", false, ""
	}
	if ev.Type == "stream_event" && ev.Event != nil &&
		ev.Event.Type == "content_block_delta" &&
		ev.Event.Delta != nil &&
		ev.Event.Delta.Type == "text_delta" {
		return ev.Event.Delta.Text, "", false, ""
	}
	if ev.Type == "result" {
		if ev.IsError {
			return "", "", true, ev.Result
		}
		return "", ev.Result, false, ""
	}
	return "", "", false, ""
}

func runLocalAgentStream(
	ctx context.Context,
	kind, model, systemPrompt, userPrompt, proxyURL string,
	onDelta func(string),
) (string, error) {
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

	// Only claude needs distinct stream-json flags; codex/opencode/kimi already stream line-by-line.
	var args []string
	if spec.Kind == "claude" {
		args = []string{
			"-p", userPrompt,
			"--output-format", "stream-json",
			"--verbose",
			"--include-partial-messages",
			"--tools", "",
			"--strict-mcp-config",
			"--no-session-persistence",
		}
		if strings.TrimSpace(systemPrompt) != "" {
			args = append(args, "--system-prompt", systemPrompt)
		}
		if m := strings.TrimSpace(model); m != "" {
			args = append(args, "--model", m)
		}
	} else {
		args = buildAgentArgs(spec.Kind, strings.TrimSpace(model), systemPrompt, combined, userPrompt)
	}

	rctx, cancel := context.WithTimeout(ctx, 180*time.Second)
	defer cancel()

	cmd := buildAgentCmd(rctx, bin, args, proxyURL)
	stdoutPipe, err := cmd.StdoutPipe()
	if err != nil {
		return runLocalAgent(ctx, kind, model, systemPrompt, userPrompt, proxyURL)
	}
	var stderr bytes.Buffer
	cmd.Stderr = &stderr

	if err := cmd.Start(); err != nil {
		return "", friendlyAgentError(spec, err.Error(), err)
	}

	var rawOut strings.Builder
	var streamed strings.Builder
	var claudeFinal string
	var claudeErrMsg string

	if spec.Kind == "kimi" {
		buf := make([]byte, 1024)
		for {
			n, rerr := stdoutPipe.Read(buf)
			if n > 0 {
				piece := string(buf[:n])
				rawOut.WriteString(piece)
				streamed.WriteString(piece)
				if onDelta != nil {
					onDelta(piece)
				}
			}
			if rerr != nil {
				break
			}
		}
	} else {
		scanner := bufio.NewScanner(stdoutPipe)
		scanner.Buffer(make([]byte, 0, 64*1024), 4*1024*1024)
		for scanner.Scan() {
			line := scanner.Text()
			rawOut.WriteString(line)
			rawOut.WriteByte('\n')

			switch spec.Kind {
			case "claude":
				delta, finalRes, isErr, msg := extractClaudeStreamDelta(line)
				if isErr && msg != "" {
					claudeErrMsg = msg
				}
				if delta != "" {
					streamed.WriteString(delta)
					if onDelta != nil {
						onDelta(delta)
					}
				}
				if finalRes != "" {
					claudeFinal = finalRes
				}
			case "opencode":
				if piece, parseErr := parseOpenCodeJSONL(line); parseErr == nil && piece != "" && piece != strings.TrimSpace(line) {
					streamed.WriteString(piece)
					if onDelta != nil {
						onDelta(piece)
					}
				}
			case "codex":
				if piece, parseErr := parseCodexJSONL(line); parseErr == nil && piece != "" && piece != strings.TrimSpace(line) {
					if streamed.Len() > 0 {
						streamed.WriteByte('\n')
						if onDelta != nil {
							onDelta("\n")
						}
					}
					streamed.WriteString(piece)
					if onDelta != nil {
						onDelta(piece)
					}
				}
			}
		}
	}

	waitErr := cmd.Wait()
	if errors.Is(ctx.Err(), context.Canceled) {
		return "", context.Canceled
	}
	if errors.Is(rctx.Err(), context.DeadlineExceeded) {
		return "", fmt.Errorf("%s 响应超时，请稍后重试", spec.Name)
	}

	if spec.Kind == "claude" {
		if claudeErrMsg != "" {
			return "", friendlyAgentError(spec, claudeErrMsg, errors.New(claudeErrMsg))
		}
		text := strings.TrimSpace(streamed.String())
		if text == "" {
			text = strings.TrimSpace(claudeFinal)
			if text != "" && onDelta != nil {
				onDelta(text)
			}
		}
		if text != "" {
			return text, nil
		}
		if waitErr != nil {
			return "", friendlyAgentError(spec, rawOut.String()+"\n"+stderr.String(), waitErr)
		}
		return "", fmt.Errorf("%s 返回了空内容，请重试", spec.Name)
	}

	if text := strings.TrimSpace(streamed.String()); text != "" {
		return text, nil
	}

	rawStr := rawOut.String()
	if waitErr != nil {
		if text, parseErr := parseAgentOutput(spec.Kind, rawStr); parseErr == nil && strings.TrimSpace(text) != "" {
			text = strings.TrimSpace(text)
			if onDelta != nil {
				onDelta(text)
			}
			return text, nil
		}
		return "", friendlyAgentError(spec, rawStr+"\n"+stderr.String(), waitErr)
	}

	text, parseErr := parseAgentOutput(spec.Kind, rawStr)
	if parseErr != nil {
		return "", friendlyAgentError(spec, parseErr.Error()+"\n"+stderr.String(), parseErr)
	}
	text = strings.TrimSpace(text)
	if text == "" {
		return "", fmt.Errorf("%s 返回了空内容，请重试", spec.Name)
	}
	if onDelta != nil {
		onDelta(text)
	}
	return text, nil
}
