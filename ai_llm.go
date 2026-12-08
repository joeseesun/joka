/**
 * [INPUT]: depends on mygo.Secrets, net/http, net/url, encoding/json, and AIProviderConfig from settings.go
 * [OUTPUT]: provides Keychain secret helpers (getAPIKey, hasAPIKey, setAPIKey), listProviderModels, completeHTTP, URL builders
 * [POS]: the HTTP LLM + OS Keychain backend of Joka. Runs in Go so WKWebView/WebView2 never hit browser CORS limits.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"sort"
	"strings"
	"time"

	"github.com/egoist/mygo"
)

const secretKeyPrefix = "apikey:"

var stdEnvByProvider = map[string]string{
	"openai":        "OPENAI_API_KEY",
	"anthropic":     "ANTHROPIC_API_KEY",
	"deepseek":      "DEEPSEEK_API_KEY",
	"openrouter":    "OPENROUTER_API_KEY",
	"siliconflow":   "SILICONFLOW_API_KEY",
	"google-gemini": "GEMINI_API_KEY",
	"moonshot":      "MOONSHOT_API_KEY",
	"zhipu":         "ZHIPU_API_KEY",
	"qwen-cn":       "DASHSCOPE_API_KEY",
	"doubao":        "ARK_API_KEY",
	"groq":          "GROQ_API_KEY",
	"xai":           "XAI_API_KEY",
	"minimax-cn":    "MINIMAX_API_KEY",
	"stepfun":       "STEPFUN_API_KEY",
	"unsplash":      "UNSPLASH_ACCESS_KEY",
}

func envAPIKeyFor(providerID string) string {
	var b strings.Builder
	for _, r := range providerID {
		if (r >= 'a' && r <= 'z') || (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
		} else {
			b.WriteByte('_')
		}
	}
	prefixed := "JOKA_API_KEY_" + strings.ToUpper(b.String())
	if v := strings.TrimSpace(os.Getenv(prefixed)); v != "" {
		return v
	}
	if name, ok := stdEnvByProvider[providerID]; ok {
		if v := strings.TrimSpace(os.Getenv(name)); v != "" {
			return v
		}
	}
	return ""
}

func getAPIKey(providerID string) string {
	providerID = strings.TrimSpace(providerID)
	if providerID == "" {
		return ""
	}
	if v := envAPIKeyFor(providerID); v != "" {
		return v
	}
	raw, err := mygo.Secrets.Get(secretKeyPrefix + providerID)
	if err != nil {
		return ""
	}
	return strings.TrimSpace(string(raw))
}

func hasAPIKey(providerID string) bool {
	return getAPIKey(providerID) != ""
}

func setAPIKey(providerID, key string) error {
	providerID = strings.TrimSpace(providerID)
	if providerID == "" {
		return errors.New("服务商 ID 不能为空")
	}
	trimmed := strings.TrimSpace(key)
	secretKey := secretKeyPrefix + providerID
	if trimmed == "" {
		err := mygo.Secrets.Delete(secretKey)
		if errors.Is(err, mygo.ErrSecretNotFound) {
			return nil
		}
		return err
	}
	return mygo.Secrets.Set(secretKey, []byte(trimmed))
}

func isLoopbackHost(host string) bool {
	h := strings.ToLower(strings.TrimSpace(host))
	return h == "localhost" || h == "127.0.0.1" || h == "::1" || h == "0.0.0.0"
}

func newHTTPClient(proxyURL string, timeout time.Duration) *http.Client {
	transport := &http.Transport{
		Proxy:               http.ProxyFromEnvironment,
		MaxIdleConns:        16,
		IdleConnTimeout:     60 * time.Second,
		TLSHandshakeTimeout: 12 * time.Second,
	}
	if p := strings.TrimSpace(proxyURL); p != "" {
		if parsed, err := url.Parse(p); err == nil && parsed.Scheme != "" {
			transport.Proxy = func(req *http.Request) (*url.URL, error) {
				if req != nil && req.URL != nil && isLoopbackHost(req.URL.Hostname()) {
					return nil, nil
				}
				return parsed, nil
			}
		}
	} else {
		transport.Proxy = func(req *http.Request) (*url.URL, error) {
			if req != nil && req.URL != nil && isLoopbackHost(req.URL.Hostname()) {
				return nil, nil
			}
			return http.ProxyFromEnvironment(req)
		}
	}
	return &http.Client{
		Transport: transport,
		Timeout:   timeout,
	}
}

func syncUpdaterProxy(proxyURL string) {
	p := strings.TrimSpace(proxyURL)
	if p == "" {
		mygo.Updater.SetHTTPClient(nil)
		return
	}
	parsed, err := url.Parse(p)
	if err != nil || parsed.Scheme == "" {
		mygo.Updater.SetHTTPClient(nil)
		return
	}
	mygo.Updater.SetHTTPClient(&http.Client{
		Transport: &http.Transport{
			Proxy:               http.ProxyURL(parsed),
			TLSHandshakeTimeout: 12 * time.Second,
		},
	})
}

func openaiChatURL(base string) string {
	b := strings.TrimRight(strings.TrimSpace(base), "/")
	if strings.HasSuffix(b, "/chat/completions") {
		return b
	}
	return b + "/chat/completions"
}

func openaiModelsURL(base string) string {
	b := strings.TrimRight(strings.TrimSpace(base), "/")
	b = strings.TrimSuffix(b, "/chat/completions")
	if strings.HasSuffix(b, "/models") {
		return b
	}
	return b + "/models"
}

func anthropicBase(base string) string {
	b := strings.TrimRight(strings.TrimSpace(base), "/")
	if b == "" {
		return "https://api.anthropic.com"
	}
	return b
}

func anthropicMessagesURL(base string) string {
	b := anthropicBase(base)
	if strings.HasSuffix(b, "/messages") {
		return b
	}
	if strings.HasSuffix(b, "/v1") {
		return b + "/messages"
	}
	return b + "/v1/messages"
}

func anthropicModelsURL(base string) string {
	b := anthropicBase(base)
	b = strings.TrimSuffix(b, "/messages")
	if strings.HasSuffix(b, "/models") {
		return b
	}
	if strings.HasSuffix(b, "/v1") {
		return b + "/models"
	}
	return b + "/v1/models"
}

func formatHTTPError(status int, body []byte) error {
	var parsed struct {
		Error any    `json:"error"`
		Msg   string `json:"message"`
	}
	msg := ""
	if json.Unmarshal(body, &parsed) == nil {
		switch e := parsed.Error.(type) {
		case string:
			msg = e
		case map[string]any:
			if m, ok := e["message"].(string); ok {
				msg = m
			}
		}
		if msg == "" {
			msg = parsed.Msg
		}
	}
	if msg == "" {
		s := strings.TrimSpace(string(body))
		if len(s) > 220 {
			s = s[:220] + "…"
		}
		msg = s
	}
	switch status {
	case http.StatusUnauthorized, http.StatusForbidden:
		return fmt.Errorf("API Key 无效或无权限：%s", msg)
	case http.StatusNotFound:
		return fmt.Errorf("模型或接口地址不存在：%s", msg)
	case http.StatusTooManyRequests:
		return fmt.Errorf("请求太频繁或额度不足：%s", msg)
	default:
		return fmt.Errorf("模型服务返回错误 (%d)：%s", status, msg)
	}
}

func listProviderModels(ctx context.Context, cfg AIProviderConfig, apiKey, proxyURL string) ([]string, error) {
	if strings.TrimSpace(cfg.BaseURL) == "" && cfg.Protocol != "anthropic" {
		return nil, errors.New("请先填写接口地址 (Base URL)")
	}
	if cfg.NeedsKey && strings.TrimSpace(apiKey) == "" {
		return nil, errors.New("请先填写或保存 API Key")
	}

	endpoint := openaiModelsURL(cfg.BaseURL)
	if cfg.Protocol == "anthropic" {
		endpoint = anthropicModelsURL(cfg.BaseURL)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, err
	}
	if cfg.Protocol == "anthropic" {
		if apiKey != "" {
			req.Header.Set("x-api-key", apiKey)
		}
		req.Header.Set("anthropic-version", "2023-06-01")
	} else if apiKey != "" {
		req.Header.Set("Authorization", "Bearer "+apiKey)
	}

	client := newHTTPClient(proxyURL, 25*time.Second)
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("连接模型服务失败：%w", err)
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
	if resp.StatusCode >= 400 {
		return nil, formatHTTPError(resp.StatusCode, body)
	}

	out, err := parseModelIDsFromBody(body)
	if err != nil {
		return nil, fmt.Errorf("解析模型列表失败：%w", err)
	}
	return out, nil
}

func parseModelIDsFromBody(body []byte) ([]string, error) {
	var payload struct {
		Data []struct {
			ID string `json:"id"`
		} `json:"data"`
		Models []struct {
			ID   string `json:"id"`
			Name string `json:"name"`
		} `json:"models"`
	}
	if err := json.Unmarshal(body, &payload); err != nil {
		return nil, err
	}
	seen := make(map[string]struct{}, len(payload.Data)+len(payload.Models))
	out := make([]string, 0, len(payload.Data)+len(payload.Models))
	add := func(raw string) {
		id := strings.TrimSpace(raw)
		if id == "" {
			return
		}
		if _, exists := seen[id]; !exists {
			seen[id] = struct{}{}
			out = append(out, id)
		}
	}
	for _, item := range payload.Data {
		add(item.ID)
	}
	for _, item := range payload.Models {
		if item.ID != "" {
			add(item.ID)
		} else {
			add(item.Name)
		}
	}
	sort.Strings(out)
	return out, nil
}

func completeHTTP(ctx context.Context, cfg AIProviderConfig, apiKey, systemPrompt, userPrompt, proxyURL string, maxTokens int) (string, error) {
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
		return completeAnthropic(ctx, cfg.BaseURL, apiKey, model, systemPrompt, userPrompt, proxyURL, maxTokens)
	}
	return completeOpenAI(ctx, cfg.BaseURL, apiKey, model, systemPrompt, userPrompt, proxyURL, maxTokens)
}

func completeOpenAI(ctx context.Context, baseURL, apiKey, model, systemPrompt, userPrompt, proxyURL string, maxTokens int) (string, error) {
	messages := make([]map[string]string, 0, 2)
	if strings.TrimSpace(systemPrompt) != "" {
		messages = append(messages, map[string]string{"role": "system", "content": systemPrompt})
	}
	messages = append(messages, map[string]string{"role": "user", "content": userPrompt})

	reqBody := map[string]any{
		"model":      model,
		"messages":   messages,
		"max_tokens": maxTokens,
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
	if apiKey != "" {
		req.Header.Set("Authorization", "Bearer "+apiKey)
	}
	if strings.Contains(baseURL, "openrouter.ai") {
		req.Header.Set("HTTP-Referer", "https://joka.qiaomu.ai")
		req.Header.Set("X-Title", "Joka")
	}

	client := newHTTPClient(proxyURL, 120*time.Second)
	resp, err := client.Do(req)
	if err != nil {
		return "", fmt.Errorf("请求模型服务失败：%w", err)
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if resp.StatusCode >= 400 {
		return "", formatHTTPError(resp.StatusCode, body)
	}

	var parsed struct {
		Choices []struct {
			Message struct {
				Content          any    `json:"content"`
				ReasoningContent string `json:"reasoning_content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if err := json.Unmarshal(body, &parsed); err != nil {
		return "", fmt.Errorf("解析模型返回失败：%w", err)
	}
	if len(parsed.Choices) == 0 {
		return "", errors.New("模型没有返回内容")
	}
	text := extractTextContent(parsed.Choices[0].Message.Content)
	if strings.TrimSpace(text) == "" {
		return "", errors.New("模型返回了空内容，请重试或换一个模型")
	}
	return strings.TrimSpace(text), nil
}

func completeAnthropic(ctx context.Context, baseURL, apiKey, model, systemPrompt, userPrompt, proxyURL string, maxTokens int) (string, error) {
	reqBody := map[string]any{
		"model":      model,
		"max_tokens": maxTokens,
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
	req.Header.Set("anthropic-version", "2023-06-01")
	if apiKey != "" {
		req.Header.Set("x-api-key", apiKey)
	}

	client := newHTTPClient(proxyURL, 120*time.Second)
	resp, err := client.Do(req)
	if err != nil {
		return "", fmt.Errorf("请求 Claude 服务失败：%w", err)
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if resp.StatusCode >= 400 {
		return "", formatHTTPError(resp.StatusCode, body)
	}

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

func extractTextContent(v any) string {
	switch c := v.(type) {
	case string:
		return c
	case []any:
		var out strings.Builder
		for _, item := range c {
			m, ok := item.(map[string]any)
			if !ok {
				continue
			}
			if t, ok := m["text"].(string); ok {
				out.WriteString(t)
			}
		}
		return out.String()
	default:
		return ""
	}
}
