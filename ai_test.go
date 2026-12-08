/**
 * [INPUT]: depends on testing, net/http/httptest, ai_llm.go, ai_agents.go, settings.go
 * [OUTPUT]: verifies URL builders, OpenAI/Anthropic HTTP completion & model listing, error formatting, and CLI output parsers
 * [POS]: Go unit tests for Joka's AI and settings backend inside package main
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
package main

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestURLBuilders(t *testing.T) {
	if got := openaiChatURL("https://api.deepseek.com/v1/"); got != "https://api.deepseek.com/v1/chat/completions" {
		t.Fatalf("openaiChatURL = %q", got)
	}
	if got := openaiChatURL("https://example.com/v1/chat/completions"); got != "https://example.com/v1/chat/completions" {
		t.Fatalf("openaiChatURL idempotent = %q", got)
	}
	if got := openaiModelsURL("https://api.openai.com/v1/chat/completions"); got != "https://api.openai.com/v1/models" {
		t.Fatalf("openaiModelsURL = %q", got)
	}
	if got := anthropicMessagesURL("https://api.anthropic.com"); got != "https://api.anthropic.com/v1/messages" {
		t.Fatalf("anthropicMessagesURL = %q", got)
	}
	if got := anthropicMessagesURL("https://proxy.example.com/v1"); got != "https://proxy.example.com/v1/messages" {
		t.Fatalf("anthropicMessagesURL v1 = %q", got)
	}
}

func TestOpenAICompleteAndListModels(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer test-key" {
			http.Error(w, `{"error":{"message":"bad key"}}`, http.StatusUnauthorized)
			return
		}
		switch r.URL.Path {
		case "/v1/models":
			_ = json.NewEncoder(w).Encode(map[string]any{
				"data": []map[string]string{
					{"id": "deepseek-reasoner"},
					{"id": "deepseek-chat"},
					{"id": "deepseek-chat"},
				},
			})
		case "/v1/chat/completions":
			_ = json.NewEncoder(w).Encode(map[string]any{
				"choices": []map[string]any{
					{"message": map[string]any{"content": "# 封面标题\n\n==重点一句=="}},
				},
			})
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()

	cfg := AIProviderConfig{
		ID:       "deepseek",
		Name:     "DeepSeek",
		Protocol: "openai",
		BaseURL:  srv.URL + "/v1",
		Model:    "deepseek-chat",
		NeedsKey: true,
	}
	models, err := listProviderModels(context.Background(), cfg, "test-key", "")
	if err != nil {
		t.Fatalf("listProviderModels error: %v", err)
	}
	if len(models) != 2 || models[0] != "deepseek-chat" || models[1] != "deepseek-reasoner" {
		t.Fatalf("unexpected models: %#v", models)
	}

	reply, err := completeHTTP(context.Background(), cfg, "test-key", "system", "hello", "", 512)
	if err != nil {
		t.Fatalf("completeHTTP error: %v", err)
	}
	if !strings.Contains(reply, "# 封面标题") {
		t.Fatalf("unexpected reply: %q", reply)
	}

	if _, err := listProviderModels(context.Background(), cfg, "wrong", ""); err == nil || !strings.Contains(err.Error(), "API Key 无效") {
		t.Fatalf("expected friendly 401 error, got %v", err)
	}
}

func TestAnthropicComplete(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("x-api-key") != "ant-key" {
			http.Error(w, `{"error":{"message":"invalid key"}}`, http.StatusUnauthorized)
			return
		}
		if r.URL.Path != "/v1/messages" {
			http.NotFound(w, r)
			return
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"content": []map[string]string{
				{"type": "text", "text": "第一段"},
				{"type": "text", "text": "\n第二段"},
			},
		})
	}))
	defer srv.Close()

	cfg := AIProviderConfig{
		ID:       "anthropic",
		Name:     "Claude",
		Protocol: "anthropic",
		BaseURL:  srv.URL,
		Model:    "claude-sonnet-4-5",
		NeedsKey: true,
	}
	reply, err := completeHTTP(context.Background(), cfg, "ant-key", "sys", "usr", "", 256)
	if err != nil {
		t.Fatalf("completeHTTP anthropic error: %v", err)
	}
	if reply != "第一段\n第二段" {
		t.Fatalf("unexpected reply: %q", reply)
	}
}

func TestAgentOutputParsers(t *testing.T) {
	claudeOut, err := parseAgentOutput("claude", `{"type":"result","is_error":false,"result":"Claude 回答"}`)
	if err != nil || claudeOut != "Claude 回答" {
		t.Fatalf("parse claude = %q, %v", claudeOut, err)
	}

	codexRaw := `{"type":"thread.started"}
{"type":"item.completed","item":{"id":"1","type":"agent_message","text":"第一页"}}
{"type":"turn.completed"}`
	codexOut, err := parseAgentOutput("codex", codexRaw)
	if err != nil || codexOut != "第一页" {
		t.Fatalf("parse codex = %q, %v", codexOut, err)
	}

	agyOut, err := parseAgentOutput("antigravity", `{"status":"OK","response":"Agy 内容"}`)
	if err != nil || agyOut != "Agy 内容" {
		t.Fatalf("parse agy = %q, %v", agyOut, err)
	}
	if _, err := parseAgentOutput("antigravity", `{"status":"ERROR","error":"authentication failed"}`); err == nil {
		t.Fatalf("expected agy error")
	}

	gemOut, err := parseAgentOutput("gemini", `{"response":"Gemini 文本"}`)
	if err != nil || gemOut != "Gemini 文本" {
		t.Fatalf("parse gemini = %q, %v", gemOut, err)
	}

	ocRaw := "{\"type\":\"text\",\"part\":{\"text\":\"Open\"}}\n{\"type\":\"text\",\"part\":{\"text\":\"Code\"}}"
	ocOut, err := parseAgentOutput("opencode", ocRaw)
	if err != nil || ocOut != "OpenCode" {
		t.Fatalf("parse opencode = %q, %v", ocOut, err)
	}
}

func TestNormalizeSettings(t *testing.T) {
	n := normalizeSettings(Settings{Shortcut: ""})
	if n.Shortcut != DefaultShortcut {
		t.Fatalf("expected default shortcut, got %q", n.Shortcut)
	}
	if n.AutoCheckUpdate == nil || !*n.AutoCheckUpdate {
		t.Fatalf("expected AutoCheckUpdate default true")
	}
}

func TestOpenAIStreamSSEAndFallback(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/sse/chat/completions":
			w.Header().Set("Content-Type", "text/event-stream")
			flusher, _ := w.(http.Flusher)
			chunks := []string{
				`data: {"choices":[{"delta":{"content":"# 封面"}}]}`,
				`data: {"choices":[{"delta":{"content":"标题\n\n==="}}]}`,
				`data: {"choices":[{"delta":{"content":"\n\n## 第二张"}}]}`,
				`data: [DONE]`,
			}
			for _, c := range chunks {
				_, _ = w.Write([]byte(c + "\n\n"))
				if flusher != nil {
					flusher.Flush()
				}
			}
		case "/json/chat/completions":
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(map[string]any{
				"choices": []map[string]any{
					{"message": map[string]any{"content": "非流式兜底内容"}},
				},
			})
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()

	var deltas []string
	text, err := completeHTTPStream(
		context.Background(),
		AIProviderConfig{ID: "deepseek", Name: "DeepSeek", Protocol: "openai", BaseURL: srv.URL + "/sse", Model: "deepseek-chat", NeedsKey: true},
		"k", "sys", "usr", "", 512,
		func(d string) { deltas = append(deltas, d) },
	)
	if err != nil {
		t.Fatalf("SSE error: %v", err)
	}
	if len(deltas) != 3 || !strings.Contains(text, "# 封面标题") || !strings.Contains(text, "## 第二张") {
		t.Fatalf("unexpected SSE deltas=%#v text=%q", deltas, text)
	}

	var fallbackDeltas []string
	fbText, err := completeHTTPStream(
		context.Background(),
		AIProviderConfig{ID: "relay", Name: "Relay", Protocol: "openai", BaseURL: srv.URL + "/json", Model: "gpt-4o", NeedsKey: true},
		"k", "sys", "usr", "", 512,
		func(d string) { fallbackDeltas = append(fallbackDeltas, d) },
	)
	if err != nil {
		t.Fatalf("JSON fallback error: %v", err)
	}
	if fbText != "非流式兜底内容" || len(fallbackDeltas) != 1 {
		t.Fatalf("unexpected fallback deltas=%#v text=%q", fallbackDeltas, fbText)
	}
}

func TestAnthropicStreamSSEAndClaudeParser(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/event-stream")
		lines := []string{
			`event: content_block_delta`,
			`data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"第一句"}}`,
			``,
			`event: content_block_delta`,
			`data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"，第二句"}}`,
			``,
			`event: message_stop`,
			`data: {"type":"message_stop"}`,
			``,
		}
		_, _ = w.Write([]byte(strings.Join(lines, "\n")))
	}))
	defer srv.Close()

	var chunks []string
	got, err := completeHTTPStream(
		context.Background(),
		AIProviderConfig{ID: "anthropic", Name: "Claude", Protocol: "anthropic", BaseURL: srv.URL, Model: "claude-sonnet-4-5", NeedsKey: true},
		"ant-key", "sys", "usr", "", 512,
		func(d string) { chunks = append(chunks, d) },
	)
	if err != nil {
		t.Fatalf("anthropic SSE error: %v", err)
	}
	if got != "第一句，第二句" || len(chunks) != 2 {
		t.Fatalf("unexpected anthropic SSE got=%q chunks=%#v", got, chunks)
	}

	d, fin, isErr, _ := extractClaudeStreamDelta(`{"type":"stream_event","event":{"type":"content_block_delta","delta":{"type":"text_delta","text":"你好"}}}`)
	if d != "你好" || fin != "" || isErr {
		t.Fatalf("unexpected claude delta parse: d=%q fin=%q err=%v", d, fin, isErr)
	}
	d2, fin2, isErr2, _ := extractClaudeStreamDelta(`{"type":"result","is_error":false,"result":"完整结果"}`)
	if d2 != "" || fin2 != "完整结果" || isErr2 {
		t.Fatalf("unexpected claude result parse: d=%q fin=%q err=%v", d2, fin2, isErr2)
	}
}

func TestProbeLocalServerAndFrameworkDetection(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/v1/models":
			w.Header().Set("Content-Type", "application/json")
			w.Header().Set("Server", "llama.cpp")
			_ = json.NewEncoder(w).Encode(map[string]any{
				"data": []map[string]any{
					{"id": "qwen4-35b-a3b-q4_k_m", "owned_by": "llamacpp"},
				},
			})
		case "/auth/v1/models":
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusUnauthorized)
			_, _ = w.Write([]byte(`{"error":{"message":"invalid api key"}}`))
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()

	found, err := probeLocalServer(context.Background(), srv.URL+"/v1", "")
	if err != nil {
		t.Fatalf("probeLocalServer error: %v", err)
	}
	if found.Framework != "llama.cpp" || len(found.Models) != 1 || found.Models[0] != "qwen4-35b-a3b-q4_k_m" {
		t.Fatalf("unexpected found server: %#v", found)
	}

	authFound, err := probeLocalServer(context.Background(), srv.URL+"/auth/v1", "")
	if err != nil {
		t.Fatalf("probeLocalServer auth error: %v", err)
	}
	if !authFound.NeedsKey {
		t.Fatalf("expected NeedsKey=true for 401 local server, got %#v", authFound)
	}
}
