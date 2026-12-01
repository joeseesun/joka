# Security Policy

## Privacy & Local Execution

- **100% local processing**: Joka captures, formats, and exports text posters locally on your device. No text or clipboard contents are sent to remote servers.
- **Password manager protection**: On macOS, `internal/grab` detects secure text inputs and known password managers (such as 1Password and Bitwarden) and skips selection capture.
- **Clipboard restoration**: When Accessibility direct-read is unavailable and Joka falls back to `⌘C`, it snapshots and restores the previous pasteboard immediately after reading.

## Supported Releases

| Version | Status |
| --- | --- |
| `0.1.x` | Supported (macOS arm64/amd64 notarized, Windows x64 preview) |

## Reporting a Vulnerability

Please report security issues privately through GitHub Security Advisories (`https://github.com/joeseesun/joka/security/advisories/new`) or contact the maintainer via X (`@vista8`) before opening a public issue.
