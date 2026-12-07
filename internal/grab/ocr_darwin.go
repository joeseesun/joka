//go:build darwin && !ios

/**
 * [INPUT]: depends on context, encoding/json, errors, os, os/exec, strings, time, and FormatOCRObservations from ocr_table.go
 * [OUTPUT]: exports ErrOCRCanceled, RecognizeTextFromFile, CaptureAreaOCR
 * [POS]: macOS native offline Vision OCR via system screencapture + short-lived osascript JXA Vision bridge (zero cgo, auto-frees ~135MB Espresso weights on exit) inside internal/grab
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
package grab

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
)

const jxaVisionOCRScript = `
function run(argv) {
  ObjC.import("Vision");
  ObjC.import("Foundation");
  var path = argv[0];
  var url = $.NSURL.fileURLWithPath(path);
  var req = $.VNRecognizeTextRequest.alloc.init;
  req.recognitionLevel = $.VNRequestTextRecognitionLevelAccurate;
  req.usesLanguageCorrection = true;
  req.recognitionLanguages = ObjC.wrap(["zh-Hans", "zh-Hant", "en-US"]);
  try {
    if (req.respondsToSelector("setAutomaticallyDetectsLanguage:")) {
      req.automaticallyDetectsLanguage = true;
    }
  } catch (e) {}
  var handler = $.VNImageRequestHandler.alloc.initWithURLOptions(url, $({}));
  var err = Ref();
  var ok = handler.performRequestsError(ObjC.wrap([req]), err);
  if (!ok && err[0]) {
    throw new Error(ObjC.unwrap(err[0].localizedDescription));
  }
  var results = req.results;
  var out = [];
  if (results) {
    for (var i = 0; i < results.count; i++) {
      var obs = results.objectAtIndex(i);
      var top = obs.topCandidates(1);
      if (top && top.count > 0) {
        var box = obs.boundingBox;
        out.push({
          text: ObjC.unwrap(top.objectAtIndex(0).string),
          x: Number(box.origin.x),
          y: Number(box.origin.y),
          w: Number(box.size.width),
          h: Number(box.size.height)
        });
      }
    }
  }
  return JSON.stringify(out);
}
`

// RecognizeTextFromFile runs Apple's native offline Vision OCR on an image file in a short-lived
// process so Vision's ~135MB Espresso neural weights are immediately reclaimed by macOS on exit.
func RecognizeTextFromFile(ctx context.Context, imagePath string) (OCRStructuredResult, error) {
	ocrCtx, cancel := context.WithTimeout(ctx, 35*time.Second)
	defer cancel()

	cmd := exec.CommandContext(ocrCtx, "/usr/bin/osascript", "-l", "JavaScript", "-e", jxaVisionOCRScript, imagePath)
	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		return OCRStructuredResult{}, fmt.Errorf("Vision OCR 执行失败: %v (%s)", err, strings.TrimSpace(stderr.String()))
	}

	raw := strings.TrimSpace(stdout.String())
	if raw == "" {
		return OCRStructuredResult{}, nil
	}
	var obs []OCRObservation
	if err := json.Unmarshal([]byte(raw), &obs); err != nil {
		return OCRStructuredResult{}, fmt.Errorf("Vision OCR 结果解析失败: %w", err)
	}
	return FormatOCRObservations(obs), nil
}

// CaptureAreaScreenshotPNG invokes macOS native interactive crosshair screenshot (`screencapture -i -x`)
// and returns the raw PNG bytes so Joka can frame the screenshot directly inside a silk mockup card (O21).
func CaptureAreaScreenshotPNG(ctx context.Context) ([]byte, error) {
	tmpFile := filepath.Join(os.TempDir(), fmt.Sprintf("joka-shot-%d.png", time.Now().UnixNano()))
	defer os.Remove(tmpFile)

	cmd := exec.CommandContext(ctx, "/usr/sbin/screencapture", "-i", "-x", tmpFile)
	if err := cmd.Run(); err != nil {
		if _, statErr := os.Stat(tmpFile); os.IsNotExist(statErr) {
			return nil, ErrOCRCanceled
		}
		return nil, err
	}
	info, err := os.Stat(tmpFile)
	if err != nil || info.Size() == 0 {
		return nil, ErrOCRCanceled
	}
	return os.ReadFile(tmpFile)
}

// CaptureAreaOCR invokes macOS native interactive crosshair screenshot (`screencapture -i -x`),
// then runs offline Vision OCR + structured table reconstruction.
func CaptureAreaOCR(ctx context.Context) (OCRStructuredResult, error) {
	tmpFile := filepath.Join(os.TempDir(), fmt.Sprintf("joka-ocr-%d.png", time.Now().UnixNano()))
	defer os.Remove(tmpFile)

	cmd := exec.CommandContext(ctx, "/usr/sbin/screencapture", "-i", "-x", tmpFile)
	if err := cmd.Run(); err != nil {
		if _, statErr := os.Stat(tmpFile); os.IsNotExist(statErr) {
			return OCRStructuredResult{}, ErrOCRCanceled
		}
		return OCRStructuredResult{}, err
	}
	info, err := os.Stat(tmpFile)
	if err != nil || info.Size() == 0 {
		return OCRStructuredResult{}, ErrOCRCanceled
	}
	return RecognizeTextFromFile(ctx, tmpFile)
}
