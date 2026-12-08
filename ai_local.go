/**
 * [INPUT]: depends on context, encoding/json, errors, fmt, io, net/http, net/url, strconv, strings, sync, time, ai_llm.go
 * [OUTPUT]: provides FoundLocalServer, detectLocalServers (parallel loopback discovery across LM Studio / Ollama / oMLX / vLLM / llama.cpp / mlx_lm / Jan / Magpie / KoboldCpp / EXO), and probeLocalServer (arbitrary localhost port/URL probe)
 * [POS]: local OpenAI-compatible inference server auto-discovery backend inside package main
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"
)

// FoundLocalServer describes a running local OpenAI-compatible inference server discovered on loopback.
type FoundLocalServer struct {
	ID        string   `json:"id"`
	Name      string   `json:"name"`
	Framework string   `json:"framework"`
	BaseURL   string   `json:"baseUrl"`
	Port      int      `json:"port"`
	Models    []string `json:"models"`
	NeedsKey  bool     `json:"needsKey"`
}

type localPortSpec struct {
	ID        string
	Port      int
	Label     string
	Framework string
}

// Well-known documented default loopback ports for macOS/desktop OpenAI-compatible local LLM servers.
var knownLocalServerSpecs = []localPortSpec{
	{ID: "lmstudio", Port: 1234, Label: "LM Studio", Framework: "LM Studio"},
	{ID: "local-8000", Port: 8000, Label: "oMLX / vLLM", Framework: "oMLX / vLLM"},
	{ID: "local-8080", Port: 8080, Label: "llama.cpp / MLX", Framework: "llama.cpp / MLX"},
	{ID: "ollama", Port: 11434, Label: "Ollama", Framework: "Ollama"},
	{ID: "local-8081", Port: 8081, Label: "llama-server", Framework: "llama.cpp"},
	{ID: "local-8001", Port: 8001, Label: "oMLX / vLLM", Framework: "oMLX / vLLM"},
	{ID: "local-1337", Port: 1337, Label: "Jan", Framework: "Jan"},
	{ID: "magpie", Port: 3425, Label: "Magpie", Framework: "Magpie"},
	{ID: "local-5001", Port: 5001, Label: "KoboldCpp", Framework: "KoboldCpp"},
	{ID: "local-52415", Port: 52415, Label: "EXO", Framework: "EXO"},
}

func newLoopbackProbeClient(timeout time.Duration) *http.Client {
	return &http.Client{
		Timeout: timeout,
		Transport: &http.Transport{
			Proxy:               nil, // never route loopback probes through system/custom proxies
			DisableKeepAlives:   true,
			TLSHandshakeTimeout: timeout,
		},
	}
}

func detectLocalServers(ctx context.Context) []FoundLocalServer {
	results := make([]*FoundLocalServer, len(knownLocalServerSpecs))
	var wg sync.WaitGroup
	for i, spec := range knownLocalServerSpecs {
		wg.Add(1)
		go func(idx int, sp localPortSpec) {
			defer wg.Done()
			base := fmt.Sprintf("http://127.0.0.1:%d/v1", sp.Port)
			// Check saved key if any exists for this provider ID
			apiKey := getAPIKey(sp.ID)
			found, err := probeLocalEndpoint(ctx, sp.ID, sp.Label, sp.Framework, sp.Port, base, apiKey, 700*time.Millisecond)
			if err == nil && found != nil {
				results[idx] = found
			}
		}(i, spec)
	}
	wg.Wait()

	out := make([]FoundLocalServer, 0, len(knownLocalServerSpecs))
	for _, item := range results {
		if item != nil {
			out = append(out, *item)
		}
	}
	return out
}

func normalizeLocalTarget(raw string) (baseURL string, port int, err error) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return "", 0, errors.New("请输入端口号（如 8000）或本机接口地址")
	}
	// Pure port number, e.g. "8000" or ":8000"
	cleanPort := strings.TrimPrefix(trimmed, ":")
	if p, convErr := strconv.Atoi(cleanPort); convErr == nil && p > 0 && p <= 65535 {
		return fmt.Sprintf("http://127.0.0.1:%d/v1", p), p, nil
	}
	if !strings.Contains(trimmed, "://") {
		trimmed = "http://" + trimmed
	}
	u, parseErr := url.Parse(trimmed)
	if parseErr != nil || u.Host == "" {
		return "", 0, errors.New("无法解析该本机地址，请输入如 8000 或 http://127.0.0.1:8000/v1")
	}
	if u.Scheme != "http" && u.Scheme != "https" {
		return "", 0, errors.New("仅支持 http/https 本机推理服务地址")
	}
	if !isLoopbackHost(u.Hostname()) {
		return "", 0, errors.New("本机探测仅支持 localhost / 127.0.0.1 地址，远程服务请在右侧「自定义」中配置")
	}
	if pStr := u.Port(); pStr != "" {
		port, _ = strconv.Atoi(pStr)
	} else if u.Scheme == "https" {
		port = 443
	} else {
		port = 80
	}
	path := strings.TrimRight(u.Path, "/")
	path = strings.TrimSuffix(path, "/models")
	path = strings.TrimSuffix(path, "/chat/completions")
	if path == "" {
		path = "/v1"
	}
	u.Path = path
	u.RawQuery = ""
	u.Fragment = ""
	return u.String(), port, nil
}

func probeLocalServer(ctx context.Context, rawTarget, apiKey string) (FoundLocalServer, error) {
	baseURL, port, err := normalizeLocalTarget(rawTarget)
	if err != nil {
		return FoundLocalServer{}, err
	}
	id := fmt.Sprintf("local-%d", port)
	label := fmt.Sprintf("本机推理 (:%d)", port)
	framework := "OpenAI 兼容本机服务"
	for _, sp := range knownLocalServerSpecs {
		if sp.Port == port {
			id = sp.ID
			label = sp.Label
			framework = sp.Framework
			break
		}
	}
	key := strings.TrimSpace(apiKey)
	if key == "" {
		key = getAPIKey(id)
	}
	found, probeErr := probeLocalEndpoint(ctx, id, label, framework, port, baseURL, key, 2500*time.Millisecond)
	if probeErr != nil {
		return FoundLocalServer{}, probeErr
	}
	if found == nil {
		return FoundLocalServer{}, fmt.Errorf("未在 %s 检测到可用的 OpenAI 兼容推理服务", baseURL)
	}
	return *found, nil
}

func identifyFramework(resp *http.Response, body []byte, fallback string) string {
	serverHdr := strings.ToLower(resp.Header.Get("Server") + " " + resp.Header.Get("X-Powered-By"))
	switch {
	case strings.Contains(serverHdr, "llama"):
		return "llama.cpp"
	case strings.Contains(serverHdr, "omlx"):
		return "oMLX"
	case strings.Contains(serverHdr, "mlx"):
		return "MLX Server"
	case strings.Contains(serverHdr, "vllm"):
		return "vLLM"
	case strings.Contains(serverHdr, "ollama"):
		return "Ollama"
	case strings.Contains(serverHdr, "lmstudio") || strings.Contains(serverHdr, "lm-studio"):
		return "LM Studio"
	case strings.Contains(serverHdr, "kobold"):
		return "KoboldCpp"
	}
	var meta struct {
		Data []struct {
			OwnedBy string `json:"owned_by"`
		} `json:"data"`
	}
	if json.Unmarshal(body, &meta) == nil {
		for _, item := range meta.Data {
			ob := strings.ToLower(strings.TrimSpace(item.OwnedBy))
			switch {
			case strings.Contains(ob, "llamacpp") || strings.Contains(ob, "llama.cpp"):
				return "llama.cpp"
			case strings.Contains(ob, "omlx"):
				return "oMLX"
			case strings.Contains(ob, "vllm"):
				return "vLLM"
			case strings.Contains(ob, "mlx"):
				return "MLX Server"
			case strings.Contains(ob, "ollama") || ob == "library":
				return "Ollama"
			case strings.Contains(ob, "lmstudio") || ob == "organization-owner":
				if fallback == "LM Studio" {
					return "LM Studio"
				}
			}
		}
	}
	return fallback
}

func probeLocalEndpoint(
	ctx context.Context,
	id, fallbackLabel, fallbackFramework string,
	port int,
	baseURL, apiKey string,
	timeout time.Duration,
) (*FoundLocalServer, error) {
	pctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()

	endpoint := openaiModelsURL(baseURL)
	req, err := http.NewRequestWithContext(pctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, err
	}
	if apiKey != "" {
		req.Header.Set("Authorization", "Bearer "+apiKey)
	}

	client := newLoopbackProbeClient(timeout)
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("无法连接 %s：%w", endpoint, err)
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))

	// A 401/403 JSON response on /v1/models confirms an OpenAI-compatible local server is running with auth enabled (e.g. oMLX/vLLM --api-key).
	if resp.StatusCode == http.StatusUnauthorized || resp.StatusCode == http.StatusForbidden {
		ct := strings.ToLower(resp.Header.Get("Content-Type"))
		if strings.Contains(ct, "json") || bytesLookLikeJSON(body) {
			fw := identifyFramework(resp, body, fallbackFramework)
			name := fallbackLabel
			if fw != "" && fw != fallbackFramework {
				name = fw
			}
			return &FoundLocalServer{
				ID:        id,
				Name:      fmt.Sprintf("%s (:%d)", name, port),
				Framework: fw,
				BaseURL:   baseURL,
				Port:      port,
				Models:    []string{},
				NeedsKey:  true,
			}, nil
		}
		return nil, formatHTTPError(resp.StatusCode, body)
	}

	if resp.StatusCode >= 400 {
		return nil, formatHTTPError(resp.StatusCode, body)
	}

	models, parseErr := parseModelIDsFromBody(body)
	if parseErr != nil {
		return nil, fmt.Errorf("%s 未返回标准 OpenAI 模型列表", endpoint)
	}

	fw := identifyFramework(resp, body, fallbackFramework)
	displayName := fallbackLabel
	if fw != "" && fw != fallbackFramework {
		displayName = fw
	}
	if !strings.Contains(displayName, fmt.Sprintf(":%d", port)) && id != "ollama" && id != "lmstudio" && id != "magpie" {
		displayName = fmt.Sprintf("%s (:%d)", displayName, port)
	}

	return &FoundLocalServer{
		ID:        id,
		Name:      displayName,
		Framework: fw,
		BaseURL:   baseURL,
		Port:      port,
		Models:    models,
		NeedsKey:  false,
	}, nil
}

func bytesLookLikeJSON(b []byte) bool {
	s := strings.TrimSpace(string(b))
	return strings.HasPrefix(s, "{") || strings.HasPrefix(s, "[")
}
