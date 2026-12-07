//go:build darwin && !ios

/**
 * [INPUT]: depends on purego and purego/objc for CoreFoundation, HIServices (AX), CoreGraphics and AppKit
 * [OUTPUT]: provides Default, the macOS System of internal/grab
 * [POS]: the only platform code of internal/grab. grab.go owns the policy; this file only translates calls.
 *        No cgo: frameworks load once through dlopen, as mygo's permissionflow plugin loads them.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
package grab

import (
	"bytes"
	"encoding/base64"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
	"unsafe"

	"github.com/ebitengine/purego"
	"github.com/ebitengine/purego/objc"
)

// ============================================================
// 框架符号：首次使用时加载，进程内只加载一次
// ============================================================

const (
	cfPath  = "/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation"
	axPath  = "/System/Library/Frameworks/ApplicationServices.framework/ApplicationServices"
	cgPath  = "/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics"
	akPath  = "/System/Library/Frameworks/AppKit.framework/AppKit"
	objPath = "/usr/lib/libobjc.A.dylib"

	utf8Encoding = 0x08000100

	keyC            = 8       // kVK_ANSI_C
	flagCommand     = 1 << 20 // kCGEventFlagMaskCommand
	flagsHeld       = 0xF << 17
	sessionTap      = 2 // kCGAnnotatedSessionEventTap
	combinedSession = 0 // kCGEventSourceStateCombinedSessionState
	hidSystem       = 1 // kCGEventSourceStateHIDSystemState

	webAreaSearchLimit = 600 // AX nodes visited while looking for a page's URL

	nsBitmapImageFileTypePNG = 4                // NSBitmapImageFileTypePNG
	maxCapturedImageBytes    = 12 * 1024 * 1024 // 12 MiB cap per captured image
	maxCapturedImages        = 4                // cap multi-file Finder selections
)

var (
	loadOnce sync.Once
	loadErr  error

	cfRelease           func(uintptr)
	cfRetain            func(uintptr) uintptr
	cfGetTypeID         func(uintptr) uint
	cfStringGetTypeID   func() uint
	cfURLGetTypeID      func() uint
	cfArrayGetTypeID    func() uint
	cfStringCreate      func(alloc uintptr, s string, enc uint32) uintptr
	cfStringGetLength   func(uintptr) int
	cfStringMaxSize     func(length int, enc uint32) int
	cfStringGetCString  func(s uintptr, buf *byte, size int, enc uint32) bool
	cfURLGetString      func(uintptr) uintptr
	cfArrayGetCount     func(uintptr) int
	cfArrayGetValueAt   func(uintptr, int) uintptr
	axIsProcessTrusted  func() bool
	axSystemWide        func() uintptr
	axCreateApplication func(pid int32) uintptr
	axCopyAttribute     func(el, attr uintptr, out *uintptr) int32
	axSetAttribute      func(el, attr, value uintptr) int32
	axSetTimeout        func(el uintptr, seconds float32) int32
	cgSourceCreate      func(state int32) uintptr
	cgKeyboardEvent     func(src uintptr, key uint16, down bool) uintptr
	cgSetFlags          func(ev uintptr, flags uint64)
	cgPost              func(tap uint32, ev uintptr)
	cgSourceFlagsState  func(state int32) uint64
	poolPush            func() uintptr
	poolPop             func(uintptr)
	kCFBooleanTrue      uintptr
	attrCache           sync.Map // name → CFString, never released
)

func load() error {
	loadOnce.Do(func() {
		libs := map[string]uintptr{}
		for _, p := range []string{cfPath, axPath, cgPath, akPath, objPath} {
			h, err := purego.Dlopen(p, purego.RTLD_LAZY|purego.RTLD_GLOBAL)
			if err != nil {
				loadErr = err
				return
			}
			libs[p] = h
		}
		cf, ax, cg, oc := libs[cfPath], libs[axPath], libs[cgPath], libs[objPath]
		purego.RegisterLibFunc(&cfRelease, cf, "CFRelease")
		purego.RegisterLibFunc(&cfRetain, cf, "CFRetain")
		purego.RegisterLibFunc(&cfGetTypeID, cf, "CFGetTypeID")
		purego.RegisterLibFunc(&cfStringGetTypeID, cf, "CFStringGetTypeID")
		purego.RegisterLibFunc(&cfURLGetTypeID, cf, "CFURLGetTypeID")
		purego.RegisterLibFunc(&cfArrayGetTypeID, cf, "CFArrayGetTypeID")
		purego.RegisterLibFunc(&cfStringCreate, cf, "CFStringCreateWithCString")
		purego.RegisterLibFunc(&cfStringGetLength, cf, "CFStringGetLength")
		purego.RegisterLibFunc(&cfStringMaxSize, cf, "CFStringGetMaximumSizeForEncoding")
		purego.RegisterLibFunc(&cfStringGetCString, cf, "CFStringGetCString")
		purego.RegisterLibFunc(&cfURLGetString, cf, "CFURLGetString")
		purego.RegisterLibFunc(&cfArrayGetCount, cf, "CFArrayGetCount")
		purego.RegisterLibFunc(&cfArrayGetValueAt, cf, "CFArrayGetValueAtIndex")
		purego.RegisterLibFunc(&axIsProcessTrusted, ax, "AXIsProcessTrusted")
		purego.RegisterLibFunc(&axSystemWide, ax, "AXUIElementCreateSystemWide")
		purego.RegisterLibFunc(&axCreateApplication, ax, "AXUIElementCreateApplication")
		purego.RegisterLibFunc(&axCopyAttribute, ax, "AXUIElementCopyAttributeValue")
		purego.RegisterLibFunc(&axSetAttribute, ax, "AXUIElementSetAttributeValue")
		purego.RegisterLibFunc(&axSetTimeout, ax, "AXUIElementSetMessagingTimeout")
		purego.RegisterLibFunc(&cgSourceCreate, cg, "CGEventSourceCreate")
		purego.RegisterLibFunc(&cgKeyboardEvent, cg, "CGEventCreateKeyboardEvent")
		purego.RegisterLibFunc(&cgSetFlags, cg, "CGEventSetFlags")
		purego.RegisterLibFunc(&cgPost, cg, "CGEventPost")
		purego.RegisterLibFunc(&cgSourceFlagsState, cg, "CGEventSourceFlagsState")
		purego.RegisterLibFunc(&poolPush, oc, "objc_autoreleasePoolPush")
		purego.RegisterLibFunc(&poolPop, oc, "objc_autoreleasePoolPop")
		sym, err := purego.Dlsym(cf, "kCFBooleanTrue")
		if err != nil {
			loadErr = err
			return
		}
		kCFBooleanTrue = **(**uintptr)(unsafe.Pointer(&sym)) // sym is the address of the CFBooleanRef
	})
	return loadErr
}

// ============================================================
// CoreFoundation 小工具
// ============================================================

func cfstr(name string) uintptr {
	if v, ok := attrCache.Load(name); ok {
		return v.(uintptr)
	}
	s := cfStringCreate(0, name, utf8Encoding)
	attrCache.Store(name, s)
	return s
}

// goString copies a CFString (or a toll-free bridged NSString) into Go.
func goString(s uintptr) string {
	if s == 0 || cfGetTypeID(s) != cfStringGetTypeID() {
		return ""
	}
	size := cfStringMaxSize(cfStringGetLength(s), utf8Encoding) + 1
	buf := make([]byte, size)
	if !cfStringGetCString(s, &buf[0], size, utf8Encoding) {
		return ""
	}
	if i := bytes.IndexByte(buf, 0); i >= 0 {
		buf = buf[:i]
	}
	return string(buf)
}

// copyAttr returns an attribute of an AX element, owned by the caller (0 on failure).
func copyAttr(el uintptr, name string) uintptr {
	if el == 0 {
		return 0
	}
	var out uintptr
	if axCopyAttribute(el, cfstr(name), &out) != 0 {
		return 0
	}
	return out
}

func attrString(el uintptr, name string) (string, bool) {
	v := copyAttr(el, name)
	if v == 0 {
		return "", false
	}
	defer cfRelease(v)
	if cfGetTypeID(v) != cfStringGetTypeID() {
		return "", false
	}
	return goString(v), true
}

func attrURL(el uintptr) string {
	v := copyAttr(el, "AXURL")
	if v == 0 {
		return ""
	}
	defer cfRelease(v)
	switch cfGetTypeID(v) {
	case cfURLGetTypeID():
		return goString(cfURLGetString(v))
	case cfStringGetTypeID():
		return goString(v)
	}
	return ""
}

// ============================================================
// macOS System
// ============================================================

type darwinSystem struct{}

// Default is the System of the running platform.
func Default() System { return darwinSystem{} }

func sel(name string) objc.SEL { return objc.RegisterName(name) }

func (darwinSystem) Begin() (end func()) {
	if load() != nil {
		return func() {}
	}
	p := poolPush()
	return func() { poolPop(p) }
}

func (darwinSystem) Trusted() bool { return load() == nil && axIsProcessTrusted() }

func (darwinSystem) Frontmost() Source {
	if load() != nil {
		return Source{}
	}
	ws := objc.ID(objc.GetClass("NSWorkspace")).Send(sel("sharedWorkspace"))
	app := ws.Send(sel("frontmostApplication"))
	if app == 0 {
		return Source{}
	}
	src := Source{
		App:      goString(uintptr(app.Send(sel("localizedName")))),
		BundleID: goString(uintptr(app.Send(sel("bundleIdentifier")))),
	}
	own := goString(uintptr(objc.ID(objc.GetClass("NSBundle")).Send(sel("mainBundle")).Send(sel("bundleIdentifier"))))
	src.Own = src.BundleID != "" && src.BundleID == own
	if src.Own || !axIsProcessTrusted() {
		return src
	}
	pid := objc.Send[int32](app, sel("processIdentifier"))
	axApp := axCreateApplication(pid)
	if axApp == 0 {
		return src
	}
	defer cfRelease(axApp)
	axSetTimeout(axApp, 0.3)
	if IsBrowser(src.BundleID) {
		// Chromium hides its pages from AX until asked; harmless elsewhere.
		axSetAttribute(axApp, cfstr("AXManualAccessibility"), kCFBooleanTrue)
	}
	win := copyAttr(axApp, "AXFocusedWindow")
	if win != 0 {
		defer cfRelease(win)
		title, _ := attrString(win, "AXTitle")
		src.Title = CleanTitle(title, src.App)
	}
	if IsBrowser(src.BundleID) {
		src.URL = pageURL(axApp, win)
	}
	return src
}

// pageURL finds the AXWebArea of the page the user reads and returns its URL.
func pageURL(axApp, win uintptr) string {
	if el := copyAttr(axApp, "AXFocusedUIElement"); el != 0 {
		defer cfRelease(el)
		cur := cfRetain(el)
		for range 64 {
			if role, _ := attrString(cur, "AXRole"); role == "AXWebArea" {
				u := attrURL(cur)
				cfRelease(cur)
				return u
			}
			parent := copyAttr(cur, "AXParent")
			cfRelease(cur)
			if parent == 0 {
				break
			}
			cur = parent
		}
	}
	if win == 0 {
		return ""
	}
	// Breadth-first through the window, for pages that hold no focus.
	queue := []uintptr{cfRetain(win)}
	defer func() {
		for _, e := range queue {
			cfRelease(e)
		}
	}()
	for visited := 0; len(queue) > 0 && visited < webAreaSearchLimit; visited++ {
		el := queue[0]
		queue = queue[1:]
		if role, _ := attrString(el, "AXRole"); role == "AXWebArea" {
			u := attrURL(el)
			cfRelease(el)
			if u != "" {
				return u
			}
			continue
		}
		if kids := copyAttr(el, "AXChildren"); kids != 0 {
			if cfGetTypeID(kids) == cfArrayGetTypeID() {
				for i := range cfArrayGetCount(kids) {
					queue = append(queue, cfRetain(cfArrayGetValueAt(kids, i)))
				}
			}
			cfRelease(kids)
		}
		cfRelease(el)
	}
	return ""
}

func (darwinSystem) SelectedText() (string, bool) {
	if load() != nil {
		return "", false
	}
	sys := axSystemWide()
	if sys == 0 {
		return "", false
	}
	defer cfRelease(sys)
	axSetTimeout(sys, 0.3)
	el := copyAttr(sys, "AXFocusedUIElement")
	if el == 0 {
		return "", false
	}
	defer cfRelease(el)
	return attrString(el, "AXSelectedText")
}

func (darwinSystem) WaitModifiersUp(max time.Duration) {
	if load() != nil {
		return
	}
	deadline := time.Now().Add(max)
	for cgSourceFlagsState(hidSystem)&flagsHeld != 0 && time.Now().Before(deadline) {
		time.Sleep(10 * time.Millisecond)
	}
}

func pasteboard() objc.ID {
	return objc.ID(objc.GetClass("NSPasteboard")).Send(sel("generalPasteboard"))
}

func (darwinSystem) ChangeCount() int {
	if load() != nil {
		return 0
	}
	return objc.Send[int](pasteboard(), sel("changeCount"))
}

func (darwinSystem) SendCopy() {
	if load() != nil {
		return
	}
	src := cgSourceCreate(combinedSession)
	for _, down := range []bool{true, false} {
		ev := cgKeyboardEvent(src, keyC, down)
		cgSetFlags(ev, flagCommand)
		cgPost(sessionTap, ev)
		cfRelease(ev)
	}
	if src != 0 {
		cfRelease(src)
	}
}

func nsDataBytes(data objc.ID) []byte {
	if data == 0 {
		return nil
	}
	n := objc.Send[int](data, sel("length"))
	if n <= 0 || n > maxCapturedImageBytes {
		return nil
	}
	ptr := objc.Send[*byte](data, sel("bytes"))
	if ptr == nil {
		return nil
	}
	src := unsafe.Slice(ptr, n)
	out := make([]byte, n)
	copy(out, src)
	return out
}

func convertToPNGBytes(rawData objc.ID) []byte {
	if rawData == 0 {
		return nil
	}
	rep := objc.ID(objc.GetClass("NSBitmapImageRep")).Send(sel("imageRepWithData:"), rawData)
	if rep == 0 {
		img := objc.ID(objc.GetClass("NSImage")).Send(sel("alloc")).Send(sel("initWithData:"), rawData)
		if img == 0 {
			return nil
		}
		defer img.Send(sel("release"))
		tiff := img.Send(sel("TIFFRepresentation"))
		if tiff == 0 {
			return nil
		}
		rep = objc.ID(objc.GetClass("NSBitmapImageRep")).Send(sel("imageRepWithData:"), tiff)
		if rep == 0 {
			return nil
		}
	}
	pngData := rep.Send(sel("representationUsingType:properties:"), uintptr(nsBitmapImageFileTypePNG), objc.ID(0))
	return nsDataBytes(pngData)
}

func readImageFile(path string) (CapturedImage, bool) {
	ext := strings.ToLower(filepath.Ext(path))
	var mime string
	needsConvert := false
	switch ext {
	case ".png":
		mime = "image/png"
	case ".jpg", ".jpeg":
		mime = "image/jpeg"
	case ".webp":
		mime = "image/webp"
	case ".gif":
		mime = "image/gif"
	case ".heic", ".heif", ".tiff", ".tif", ".bmp":
		mime = "image/png"
		needsConvert = true
	default:
		return CapturedImage{}, false
	}

	info, err := os.Stat(path)
	if err != nil || info.IsDir() || info.Size() <= 0 || info.Size() > maxCapturedImageBytes {
		return CapturedImage{}, false
	}

	alt := strings.TrimSuffix(filepath.Base(path), filepath.Ext(path))
	if needsConvert {
		nsPath := objc.ID(cfstr(path))
		rawData := objc.ID(objc.GetClass("NSData")).Send(sel("dataWithContentsOfFile:"), nsPath)
		pngBytes := convertToPNGBytes(rawData)
		if len(pngBytes) == 0 {
			return CapturedImage{}, false
		}
		return CapturedImage{
			MimeType: "image/png",
			Data:     base64.StdEncoding.EncodeToString(pngBytes),
			Alt:      alt,
		}, true
	}

	raw, err := os.ReadFile(path)
	if err != nil || len(raw) == 0 {
		return CapturedImage{}, false
	}
	return CapturedImage{
		MimeType: mime,
		Data:     base64.StdEncoding.EncodeToString(raw),
		Alt:      alt,
	}, true
}

func readPasteboardImages(pb objc.ID) []CapturedImage {
	var images []CapturedImage

	// 1. Check Finder/file-URL image selections (supports 1..4 selected image files).
	items := pb.Send(sel("pasteboardItems"))
	if items != 0 {
		count := objc.Send[int](items, sel("count"))
		for i := range count {
			if len(images) >= maxCapturedImages {
				break
			}
			item := items.Send(sel("objectAtIndex:"), i)
			fileURLStr := goString(uintptr(item.Send(sel("stringForType:"), objc.ID(cfstr("public.file-url")))))
			if fileURLStr == "" {
				continue
			}
			u, err := url.Parse(fileURLStr)
			if err != nil || u.Scheme != "file" || u.Path == "" {
				continue
			}
			if img, ok := readImageFile(u.Path); ok {
				images = append(images, img)
			}
		}
	}
	if len(images) > 0 {
		return images
	}

	// 2. Direct clipboard bitmap payloads (PNG → JPEG → TIFF converted to PNG).
	if data := pb.Send(sel("dataForType:"), objc.ID(cfstr("public.png"))); data != 0 {
		if raw := nsDataBytes(data); len(raw) > 0 {
			return []CapturedImage{{MimeType: "image/png", Data: base64.StdEncoding.EncodeToString(raw)}}
		}
	}
	if data := pb.Send(sel("dataForType:"), objc.ID(cfstr("public.jpeg"))); data != 0 {
		if raw := nsDataBytes(data); len(raw) > 0 {
			return []CapturedImage{{MimeType: "image/jpeg", Data: base64.StdEncoding.EncodeToString(raw)}}
		}
	}
	if data := pb.Send(sel("dataForType:"), objc.ID(cfstr("public.tiff"))); data != 0 {
		if pngBytes := convertToPNGBytes(data); len(pngBytes) > 0 {
			return []CapturedImage{{MimeType: "image/png", Data: base64.StdEncoding.EncodeToString(pngBytes)}}
		}
	}
	return nil
}

func hasConcealedPasteboardMarker(pb objc.ID) bool {
	if pb.Send(sel("dataForType:"), objc.ID(cfstr("org.nspasteboard.ConcealedType"))) != 0 {
		return true
	}
	if pb.Send(sel("dataForType:"), objc.ID(cfstr("org.nspasteboard.AutoGeneratedType"))) != 0 {
		return true
	}
	return false
}

func (darwinSystem) ReadClipboard() (text, html string, images []CapturedImage) {
	if load() != nil {
		return "", "", nil
	}
	pb := pasteboard()
	if hasConcealedPasteboardMarker(pb) {
		return "", "", nil
	}
	text = goString(uintptr(pb.Send(sel("stringForType:"), objc.ID(cfstr("public.utf8-plain-text")))))
	html = goString(uintptr(pb.Send(sel("stringForType:"), objc.ID(cfstr("public.html")))))
	images = readPasteboardImages(pb)
	return text, html, images
}

// ============================================================
// 剪贴板快照：逐项逐类型保存原始数据，恢复时标记为临时写入
// ============================================================

type darwinClip struct {
	items [][][2]objc.ID // item → (type, data) pairs, retained
}

func (darwinSystem) Backup() Clip {
	c := &darwinClip{}
	if load() != nil {
		return c
	}
	items := pasteboard().Send(sel("pasteboardItems"))
	for i := range objc.Send[int](items, sel("count")) {
		item := items.Send(sel("objectAtIndex:"), i)
		types := item.Send(sel("types"))
		var pairs [][2]objc.ID
		for j := range objc.Send[int](types, sel("count")) {
			t := types.Send(sel("objectAtIndex:"), j)
			d := item.Send(sel("dataForType:"), t)
			if d == 0 {
				continue
			}
			pairs = append(pairs, [2]objc.ID{t.Send(sel("retain")), d.Send(sel("retain"))})
		}
		c.items = append(c.items, pairs)
	}
	return c
}

// Discard releases the snapshot without touching the clipboard.
func (c *darwinClip) Discard() {
	for _, pairs := range c.items {
		for _, p := range pairs {
			p[0].Send(sel("release"))
			p[1].Send(sel("release"))
		}
	}
	c.items = nil
}

func (c *darwinClip) Restore() {
	if load() != nil {
		return
	}
	pb := pasteboard()
	pb.Send(sel("clearContents"))
	arr := objc.ID(objc.GetClass("NSMutableArray")).Send(sel("array"))
	for i, pairs := range c.items {
		item := objc.ID(objc.GetClass("NSPasteboardItem")).Send(sel("alloc")).Send(sel("init"))
		for _, p := range pairs {
			item.Send(sel("setData:forType:"), p[1], p[0])
			p[0].Send(sel("release"))
			p[1].Send(sel("release"))
		}
		if i == 0 {
			// nspasteboard.org: clipboard managers skip a restore marked transient.
			empty := objc.ID(objc.GetClass("NSData")).Send(sel("data"))
			item.Send(sel("setData:forType:"), empty, objc.ID(cfstr("org.nspasteboard.TransientType")))
		}
		arr.Send(sel("addObject:"), item)
		item.Send(sel("release"))
	}
	if len(c.items) > 0 {
		pb.Send(sel("writeObjects:"), arr)
	}
	c.items = nil
}
