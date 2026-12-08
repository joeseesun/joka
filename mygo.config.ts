/**
 * [INPUT]: depends on defineConfig from mygo-cli
 * [OUTPUT]: exports the MyGo app config: name, identifier, dev/build commands, macOS Info.plist, Developer ID signing, and notarization profile
 * [POS]: the app's packaging contract. `mygo dev` and `mygo build` read it; main.go never does.
 * [PROTOCOL]: Update this header on change, then check CLAUDE.md
 */
import { defineConfig } from "mygo-cli";

export default defineConfig({
  name: "Joka",
  identifier: "ai.qiaomu.joka",
  version: "0.8.2",
  updates: {
    publicKey: "43Csuc8DqsWHsWd9W28+bDR49SRWXwG1Dt2+XteiMBQ=",
    github: "joeseesun/joka",
  },
  // `mygo dev` runs devCommand and loads devUrl; `mygo build` runs
  // buildCommand and embeds frontendDist into the app.
  devUrl: "http://localhost:5173",
  devCommand: "bun run dev:web",
  buildCommand: "bun run build:web",
  frontendDist: "dist",
  bindings: "src/mygo.ts",
  out: "build",
  macos: {
    icon: "resources/AppIcon.icon",
    signingIdentity: "Developer ID Application: xiangyang qiao (BRCU3DPFH4)",
    notarize: {
      keychainProfile: "notary",
    },
    infoPlist: {
      // Launch as a menu bar agent so background login startup and menu-bar-only mode never flash a Dock icon;
      // main.go promotes to Regular dynamically according to Settings.DockMode.
      LSUIElement: true,
    },
  },
  linux: {
    maintainer: "向阳乔木 <85378058@qq.com>",
    comment: "Joka · 选中文字一键生成精美文字海报与小红书多图组图的桌面工作室",
    categories: ["Graphics", "Utility"],
    command: "joka",
    formats: ["deb", "rpm", "pkgbuild"],
  },
});
