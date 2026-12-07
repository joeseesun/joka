//go:build !darwin || ios

/**
 * [INPUT]: depends on context, errors
 * [OUTPUT]: provides CaptureAreaOCR stub on non-macOS platforms
 * [POS]: platform fallback for area screenshot Vision OCR inside internal/grab
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
package grab

import (
	"context"
	"errors"
)

// CaptureAreaOCR is currently implemented on macOS via screencapture + Apple Vision.
func CaptureAreaOCR(context.Context) (OCRStructuredResult, error) {
	return OCRStructuredResult{}, errors.New("当前系统暂不支持离线截屏 OCR")
}

// CaptureAreaScreenshotPNG is currently implemented on macOS via screencapture.
func CaptureAreaScreenshotPNG(context.Context) ([]byte, error) {
	return nil, errors.New("当前系统暂不支持原生区域截屏套卡")
}
